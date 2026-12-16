// Conta na nuvem (Supabase): login por nome de usuário + senha e progresso sincronizado.
// O nome de usuário vira um e-mail "de mentira" (dominio .invalid, que nunca recebe e-mail),
// porque o login do Supabase precisa de um e-mail. Nada de e-mail real é pedido ou enviado.
//
// Sincronização: o save inteiro (JSON) fica numa linha da tabela `saves`, com um número de
// revisão. Ao gravar, só vale se a revisão ainda for a mesma; senão, baixa, junta e tenta de novo.

import { getState, replaceState, onChange, update, type State } from '../store';
import { mergeSaves, forCloud } from './merge';

export const SUPABASE_URL = 'https://zgflmbtjekqzojewfvfm.supabase.co';
/** chave pública (publishable): pode ficar no app; quem protege os dados são as regras do banco */
export const SUPABASE_KEY = 'sb_publishable_IQSsENFDaxSCT2IWoKs1vg_sRuP07fG';
const EMAIL_DOMAIN = 'xadrez-clawd.invalid';
const AUTH_KEY = 'xadrez-clawd:auth';
const REV_KEY = 'xadrez-clawd:rev';

export interface Session { access: string; refresh: string; exp: number; userId: string; username: string }
export type SyncStatus = 'off' | 'syncing' | 'ok' | 'offline' | 'error';

let session: Session | null = readSession();
let status: SyncStatus = session ? 'ok' : 'off';
let lastSync = 0;
let lastError = '';
let rev: number | null = readRev();
const subs = new Set<() => void>();

function readSession(): Session | null {
  try { const s = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); return s && s.access && s.refresh ? s : null; } catch { return null; }
}
function writeSession(s: Session | null) {
  session = s;
  if (s) localStorage.setItem(AUTH_KEY, JSON.stringify(s)); else localStorage.removeItem(AUTH_KEY);
}
function readRev(): number | null { const n = Number(localStorage.getItem(REV_KEY)); return Number.isFinite(n) && n > 0 ? n : null; }
function writeRev(n: number | null) { rev = n; if (n) localStorage.setItem(REV_KEY, String(n)); else localStorage.removeItem(REV_KEY); }

function setStatus(s: SyncStatus, err = '') { status = s; lastError = err; if (s === 'ok') lastSync = Date.now(); subs.forEach((f) => f()); }
export const cloudInfo = () => ({ session, status, lastSync, lastError });
export function onCloud(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }

// ------------------------------------------------------------ nomes de usuário

/** 3 a 20 letras minúsculas, números, ponto ou _. */
export function cleanUsername(u: string): string { return u.trim().toLowerCase(); }
export function usernameError(u: string): string | null {
  const v = cleanUsername(u);
  if (v.length < 3) return 'O nome de usuário precisa de pelo menos 3 letras.';
  if (v.length > 20) return 'O nome de usuário pode ter no máximo 20 letras.';
  if (!/^[a-z0-9._]+$/.test(v)) return 'Use só letras sem acento, números, ponto ou _.';
  if (/^[._]|[._]$|\.\./.test(v)) return 'O nome não pode começar/terminar com ponto ou _.';
  return null;
}
const emailOf = (u: string) => `${cleanUsername(u)}@${EMAIL_DOMAIN}`;

// ------------------------------------------------------------ HTTP

class CloudError extends Error { constructor(msg: string, public code = 0) { super(msg); } }

export async function call(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<any> {
  const headers: Record<string, string> = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(init.headers as Record<string, string> || {}) };
  if (init.auth) {
    const s = await fresh();
    headers.Authorization = `Bearer ${s.access}`;
  }
  let r: Response;
  try { r = await fetch(SUPABASE_URL + path, { ...init, headers }); }
  catch { throw new CloudError('Sem internet (ou o servidor não respondeu).', -1); }
  const text = await r.text();
  const body = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
  if (!r.ok) throw new CloudError(friendly(body, r.status), r.status);
  return body;
}

function friendly(body: any, code: number): string {
  const m = String(body?.msg || body?.message || body?.error_description || body?.error || '');
  if (/same_password/.test(String(body?.error_code || '')) || /different from the old/i.test(m)) return 'A senha nova precisa ser diferente da atual.';
  const c = String(body?.error_code || body?.code || '');
  if (c === 'user_already_exists' || /already registered/i.test(m)) return 'Esse nome de usuário já existe. Escolha outro ou entre com ele.';
  if (c === 'invalid_credentials' || /invalid login/i.test(m)) return 'Usuário ou senha errados.';
  if (c === 'weak_password' || /password should be/i.test(m)) return 'Senha fraca: use pelo menos 6 caracteres.';
  if (c === 'over_request_rate_limit' || code === 429) return 'Muitas tentativas. Espere um pouco e tente de novo.';
  if (code === 401 || code === 403) return 'Sua sessão expirou. Entre de novo.';
  return m || `Erro ${code}`;
}

function toSession(b: any, username?: string): Session {
  return {
    access: b.access_token, refresh: b.refresh_token,
    exp: Date.now() + (Number(b.expires_in) || 3600) * 1000,
    userId: b.user?.id, username: b.user?.user_metadata?.username || username || '',
  };
}

let refreshing: Promise<Session> | null = null;
/** Sessão válida (renova o token quando falta menos de 1 min). */
async function fresh(): Promise<Session> {
  if (!session) throw new CloudError('Você não está conectado.', 401);
  if (session.exp - Date.now() > 60000) return session;
  refreshing ??= (async () => {
    try {
      const b = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session!.refresh }) });
      const s = toSession(b, session!.username);
      writeSession(s);
      return s;
    } catch (e) {
      // token de renovação inválido: sai da conta (o progresso local fica)
      if (e instanceof CloudError && e.code > 0 && e.code < 500) { writeSession(null); writeRev(null); setStatus('off', 'Sua sessão expirou. Entre de novo.'); }
      throw e;
    } finally { refreshing = null; }
  })();
  return refreshing;
}

// ------------------------------------------------------------ conta

export async function signUp(username: string, password: string) {
  const err = usernameError(username);
  if (err) throw new CloudError(err);
  const b = await call('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email: emailOf(username), password, data: { username: cleanUsername(username) } }) });
  if (!b?.access_token) throw new CloudError('Não deu para criar a conta agora. Tente de novo.');
  writeSession(toSession(b, cleanUsername(username)));
  writeRev(null);
  await syncNow();
}

export async function signIn(username: string, password: string) {
  const b = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: emailOf(username), password }) });
  writeSession(toSession(b, cleanUsername(username)));
  writeRev(null);
  await syncNow();
}

// ------------------------------------------------------------ recuperação de senha

const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // sem 0/O, 1/I/L: fácil de copiar à mão
/** Código de recuperação novo (12 caracteres, ~59 bits). */
export function newRecoveryCode(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return [...b].map((x) => ALPHA[x % ALPHA.length]).join('');
}
/** CLAWD-XXXX-XXXX-XXXX */
export const showRecovery = (c: string) => `CLAWD-${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`;

/** Grava (ou troca) o código de recuperação da conta. Só o hash fica no servidor. */
export async function setRecovery(code: string) {
  await call('/rest/v1/rpc/set_recovery', { method: 'POST', auth: true, body: JSON.stringify({ code }) });
}
/** Quando a conta gravou o código (null = ainda não tem). */
export async function hasRecovery(): Promise<string | null> {
  return (await call('/rest/v1/rpc/has_recovery', { method: 'POST', auth: true, body: '{}' })) || null;
}

/** "Esqueci a senha": troca a senha com o código, entra na conta e devolve o código NOVO. */
export async function recoverPassword(username: string, code: string, password: string): Promise<string> {
  const b = await call('/functions/v1/recover', { method: 'POST', body: JSON.stringify({ username: cleanUsername(username), code, password }) });
  if (!b?.ok || !b.code) throw new CloudError(b?.error || 'Não deu para recuperar agora.');
  await signIn(username, password);
  return b.code;
}

/** Troca a senha de quem está logado. */
export async function changePassword(password: string) {
  if (password.length < 6) throw new CloudError('A senha precisa de pelo menos 6 caracteres.');
  await call('/auth/v1/user', { method: 'PUT', auth: true, body: JSON.stringify({ password }) });
}

/** Sai da conta. O progresso continua neste aparelho. */
export async function signOut() {
  try { if (session) await call('/auth/v1/logout', { method: 'POST', auth: true }); } catch { /* sai mesmo assim */ }
  writeSession(null); writeRev(null);
  setStatus('off');
}

/** Token para chamar as funções do servidor (tutor com IA). */
export async function accessToken(): Promise<string> { return (await fresh()).access; }

// ------------------------------------------------------------ sincronização

let running: Promise<void> | null = null;
let again = false;

/** Baixa o save da conta, junta com o deste aparelho e grava a junção nos dois lugares. */
export function syncNow(): Promise<void> {
  if (!session) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    setStatus('syncing');
    try {
      for (let tries = 0; tries < 4; tries++) {
        const s = await fresh();
        const rows = await call(`/rest/v1/saves?select=data,rev&user_id=eq.${s.userId}`, { auth: true });
        const remote = rows?.[0] as { data: State; rev: number } | undefined;
        const merged = remote ? mergeSaves(getState(), remote.data) : getState();
        if (remote) replaceState(merged);
        const body = JSON.stringify({ data: forCloud(merged), rev: (remote?.rev ?? 0) + 1 });
        if (!remote) {
          try { await call('/rest/v1/saves', { method: 'POST', auth: true, headers: { Prefer: 'return=minimal' }, body }); }
          catch (e) { if (e instanceof CloudError && e.code === 409) continue; throw e; } // outro aparelho criou antes
          writeRev(1);
        } else {
          if (remote.rev === rev && sameData(remote.data, merged)) { setStatus('ok'); return; }
          const out = await call(`/rest/v1/saves?user_id=eq.${s.userId}&rev=eq.${remote.rev}`, { method: 'PATCH', auth: true, headers: { Prefer: 'return=representation' }, body });
          if (!out?.length) continue; // alguém gravou no meio: baixa de novo
          writeRev(remote.rev + 1);
        }
        setStatus('ok');
        return;
      }
      setStatus('error', 'Não deu para sincronizar agora.');
    } catch (e) {
      const ce = e as CloudError;
      setStatus(ce.code === -1 ? 'offline' : session ? 'error' : 'off', ce.message);
    } finally {
      running = null;
      if (again && session) { again = false; void syncNow(); }
    }
  })();
  return running;
}

/** Substitui o save da conta pelo deste aparelho, sem juntar (depois de "Apagar tudo" ou importar). */
export async function overwriteCloud(): Promise<void> {
  if (!session) return;
  if (running) await running;
  setStatus('syncing');
  try {
    const s = await fresh();
    const rows = await call(`/rest/v1/saves?select=rev&user_id=eq.${s.userId}`, { auth: true });
    const cur = rows?.[0]?.rev as number | undefined;
    const body = JSON.stringify({ data: forCloud(getState()), rev: (cur ?? 0) + 1 });
    if (cur == null) await call('/rest/v1/saves', { method: 'POST', auth: true, headers: { Prefer: 'return=minimal' }, body });
    else await call(`/rest/v1/saves?user_id=eq.${s.userId}`, { method: 'PATCH', auth: true, headers: { Prefer: 'return=minimal' }, body });
    writeRev((cur ?? 0) + 1);
    setStatus('ok');
  } catch (e) { const ce = e as CloudError; setStatus(ce.code === -1 ? 'offline' : 'error', ce.message); }
}

function sameData(a: Partial<State>, b: State): boolean {
  return a.savedAt === b.savedAt && (a.games?.length ?? 0) === b.games.length && (a.puzzleHistory?.length ?? 0) === b.puzzleHistory.length;
}

let timer = 0;
let started = false;
/** Liga a sincronização automática (chamado uma vez ao abrir o app). */
export function startCloudSync() {
  if (started) return;
  started = true;
  // grava na nuvem alguns segundos depois de cada mudança
  onChange(() => { if (!session) return; clearTimeout(timer); timer = window.setTimeout(() => void syncNow(), 8000); });
  // ao voltar para o app, pega o que foi jogado no outro aparelho; ao sair, grava
  document.addEventListener('visibilitychange', () => { if (session) { clearTimeout(timer); void syncNow(); } });
  addEventListener('online', () => { if (session) void syncNow(); });
  if (session) void syncNow();
}

/** Nome da conta como nome do jogador, se o jogador ainda não tem nome. */
export function adoptName() {
  if (session?.username && !getState().name) update((s) => { s.name = session!.username; });
}

/** Marca da conta para o modo online: igual em todos os aparelhos da mesma conta,
 *  sem expor o id da conta nos servidores públicos (é um resumo do id). */
export function acctTag(): string | undefined {
  const id = cloudInfo().session?.userId;
  if (!id) return undefined;
  const h = (seed: number) => {
    let x = seed >>> 0;
    for (const ch of 'xadrez-clawd:' + id) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619) >>> 0; }
    return x.toString(16).padStart(8, '0');
  };
  return h(2166136261) + h(0x9e3779b9);
}
