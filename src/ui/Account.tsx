import { disableDmNotify } from './DmNotify';
import { liveOff } from '../social/live';
// Cartão "Conta": entrar / criar conta com nome de usuário + senha, e o estado da sincronização.
import { useEffect, useState } from 'preact/hooks';
import { Px } from './px';
import { cloudInfo, onCloud, signIn, signUp, signOut, syncNow, usernameError, adoptName, newRecoveryCode, setRecovery, hasRecovery, recoverPassword, changePassword, showRecovery } from '../sync/cloud';
import { timeAgo, toast, Modal } from './common';
import { copyText, saveFile } from '../native';

/** Mostra o código de recuperação para a pessoa guardar (só aparece agora, depois não dá para ver de novo). */
export function RecoveryModal({ code, user, onClose }: { code: string; user: string; onClose: () => void }) {
  const [ok, setOk] = useState(false);
  const txt = showRecovery(code);
  return (
    <Modal onClose={() => { if (ok) onClose(); }}>
      <div class="recovery">
        <div class="kicker">guarde bem</div>
        <h3>Seu código de recuperação</h3>
        <p class="small muted">Se você esquecer a senha, é com este código que cria uma nova (em <b>Entrar → Esqueci a senha</b>). Ele <b>só aparece agora</b>: tire um print, copie ou salve o arquivo.</p>
        <div class="rec-code" aria-label={`código ${txt}`}>{txt}</div>
        <div class="row" style={{ gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button class="btn sm" onClick={async () => toast((await copyText(txt)) ? 'Código copiado.' : 'Não deu para copiar: anote à mão.')}>Copiar</button>
          <button class="btn sm" onClick={() => saveFile(`xadrez-clawd-recuperacao-${user}.txt`, 'text/plain', `Xadrez com o Clawd\nUsuário: @${user}\nCódigo de recuperação: ${txt}\n\nUse em Entrar → Esqueci a senha. Quem tem este código consegue trocar a sua senha: guarde em lugar seguro.\n`)}>Salvar arquivo</button>
        </div>
        <label class="rec-ok"><input type="checkbox" checked={ok} onChange={(e) => setOk((e.target as HTMLInputElement).checked)} /> Guardei o código</label>
        <button class="btn primary" disabled={!ok} onClick={onClose}>Pronto</button>
      </div>
    </Modal>
  );
}

/** Conta logada: código de recuperação e troca de senha. */
function Security({ user }: { user: string }) {
  const [has, setHas] = useState<string | null | undefined>(undefined);
  const [code, setCode] = useState<string | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { hasRecovery().then(setHas).catch(() => setHas(undefined)); }, []);
  async function gen() {
    setBusy(true);
    try { const c = newRecoveryCode(); await setRecovery(c); setCode(c); setHas(new Date().toISOString()); }
    catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  }
  async function savePw(e: Event) {
    e.preventDefault(); setErr('');
    if (p1.length < 6) { setErr('A senha precisa de pelo menos 6 caracteres.'); return; }
    if (p1 !== p2) { setErr('As senhas não são iguais.'); return; }
    setBusy(true);
    try { await changePassword(p1); toast('Senha trocada!'); setPwOpen(false); setP1(''); setP2(''); }
    catch (e2) { setErr((e2 as Error).message); } finally { setBusy(false); }
  }
  return (
    <>
      <div class={`settings-row${has === null ? ' rec-warn' : ''}`}>
        <div class="lbl"><b>Código de recuperação</b>
          <small>{has === undefined ? 'conferindo…' : has === null ? <><Px n="warn" /> você ainda não tem: sem ele, esqueceu a senha, perdeu a conta</> : `criado em ${new Date(has).toLocaleDateString('pt-BR')} · gerar um novo invalida o antigo`}</small></div>
        <button class={`btn sm${has === null ? ' primary' : ''}`} disabled={busy} onClick={gen}>{has ? 'Gerar novo' : 'Gerar código'}</button>
      </div>
      <div class="settings-row">
        <div class="lbl"><b>Senha</b><small>troque quando quiser</small></div>
        <button class="btn sm" onClick={() => setPwOpen(!pwOpen)}>{pwOpen ? 'Cancelar' : 'Trocar senha'}</button>
      </div>
      {pwOpen && (
        <form class="account" onSubmit={savePw} style={{ marginBottom: 8 }}>
          <label class="field"><span>Senha nova</span><input type="password" value={p1} autocomplete="new-password" onInput={(e) => setP1((e.target as HTMLInputElement).value)} /></label>
          <label class="field"><span>Repita a senha nova</span><input type="password" value={p2} autocomplete="new-password" onInput={(e) => setP2((e.target as HTMLInputElement).value)} /></label>
          {err && <div class="field-err">{err}</div>}
          <button class="btn primary" type="submit" disabled={busy || !p1}>{busy ? 'Aguarde…' : 'Salvar senha nova'}</button>
        </form>
      )}
      {code && <RecoveryModal code={code} user={user} onClose={() => setCode(null)} />}
    </>
  );
}

export function useCloud() {
  const [, set] = useState(0);
  useEffect(() => onCloud(() => set((x) => x + 1)), []);
  return cloudInfo();
}

const STATUS: Record<string, string> = {
  syncing: 'sincronizando…', ok: 'sincronizado', offline: 'sem internet: sincroniza quando voltar', error: 'erro ao sincronizar', off: 'desconectado',
};

export function AccountCard({ compact = false, onDone, start = 'in' }: { compact?: boolean; onDone?: () => void; start?: 'in' | 'up' }) {
  const c = useCloud();
  const [mode, setMode] = useState<'in' | 'up' | 'rec'>(start);
  const [code, setCode] = useState('');
  const [shown, setShown] = useState<{ code: string; user: string } | null>(null);
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (c.session) {
    return (
      <div class="account">
        {shown && <RecoveryModal code={shown.code} user={shown.user} onClose={() => { setShown(null); onDone?.(); }} />}
        <div class="settings-row">
          <div class="lbl">
            <b>@{c.session.username}</b>
            <small class={`sync-${c.status}`}><Px n="cloud" /> {STATUS[c.status] ?? c.status}{c.status === 'ok' && c.lastSync ? ` · ${timeAgo(c.lastSync)}` : ''}{c.status === 'error' && c.lastError ? ` · ${c.lastError}` : ''}</small>
          </div>
          <div class="row" style={{ gap: 6 }}>
            <button class="btn sm" disabled={c.status === 'syncing'} onClick={() => void syncNow()}>Sincronizar</button>
            <button class="btn sm ghost" onClick={async () => { liveOff(); await disableDmNotify(); await signOut(); toast('Você saiu da conta. O progresso continua neste aparelho.'); }}>Sair</button>
          </div>
        </div>
        {!compact && <Security user={c.session.username} />}
        {!compact && <p class="small muted" style={{ margin: '4px 0 0' }}>Seu progresso (Elo, partidas, aulas, puzzles e ajustes) fica salvo na conta e aparece em qualquer aparelho em que você entrar.</p>}
      </div>
    );
  }

  async function submit(e: Event) {
    e.preventDefault();
    setErr('');
    if (mode !== 'in') {
      const ue = usernameError(user);
      if (ue) { setErr(ue); return; }
      if (pass.length < 6) { setErr('A senha precisa de pelo menos 6 caracteres.'); return; }
      if (pass !== pass2) { setErr('As senhas não são iguais.'); return; }
    }
    setBusy(true);
    try {
      const u = user.trim().toLowerCase();
      if (mode === 'rec') {
        const fresh = await recoverPassword(user, code, pass);
        adoptName();
        toast('Senha nova salva! Você já entrou na conta.');
        setPass(''); setPass2(''); setCode('');
        setShown({ code: fresh, user: u }); // o código usado deixa de valer: mostra o novo
        return;
      }
      if (mode === 'up') await signUp(user, pass); else await signIn(user, pass);
      adoptName();
      toast(mode === 'up' ? 'Conta criada! Seu progresso agora fica salvo na nuvem.' : 'Bem-vindo de volta! Progresso sincronizado.');
      setPass(''); setPass2('');
      if (mode === 'up') {
        // conta nova: já cria o código de recuperação e mostra para guardar
        try { const rc = newRecoveryCode(); await setRecovery(rc); setShown({ code: rc, user: u }); return; } catch { /* dá para gerar depois em Ajustes */ }
      }
      onDone?.();
    } catch (e2) { setErr((e2 as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <form class="account" onSubmit={submit}>
      <div class="seg" style={{ marginBottom: 10 }}>
        <button type="button" class={mode === 'in' ? 'on' : ''} onClick={() => { setMode('in'); setErr(''); }}>Entrar</button>
        <button type="button" class={mode === 'up' ? 'on' : ''} onClick={() => { setMode('up'); setErr(''); }}>Criar conta</button>
      </div>
      <label class="field"><span>Nome de usuário</span>
        <input type="text" value={user} autocomplete="username" autocapitalize="none" spellcheck={false} maxLength={20} placeholder="ex.: vitor_xadrez"
          onInput={(e) => setUser((e.target as HTMLInputElement).value)} /></label>
      {mode === 'rec' && (
        <label class="field"><span>Código de recuperação</span>
          <input type="text" value={code} autocapitalize="characters" spellcheck={false} maxLength={24} placeholder="CLAWD-XXXX-XXXX-XXXX" class="mono"
            onInput={(e) => setCode((e.target as HTMLInputElement).value)} /></label>
      )}
      <label class="field"><span>{mode === 'rec' ? 'Senha nova' : 'Senha'}</span>
        <input type="password" value={pass} autocomplete={mode === 'in' ? 'current-password' : 'new-password'} onInput={(e) => setPass((e.target as HTMLInputElement).value)} /></label>
      {mode !== 'in' && (
        <label class="field"><span>Repita a senha</span>
          <input type="password" value={pass2} autocomplete="new-password" onInput={(e) => setPass2((e.target as HTMLInputElement).value)} /></label>
      )}
      {err && <div class="field-err">{err}</div>}
      <button class="btn primary" type="submit" disabled={busy || !user.trim() || !pass || (mode === 'rec' && !code.trim())}>{busy ? 'Aguarde…' : mode === 'up' ? 'Criar conta' : mode === 'rec' ? 'Trocar a senha e entrar' : 'Entrar'}</button>
      {mode === 'in' && <button type="button" class="link-btn" onClick={() => { setMode('rec'); setErr(''); setPass(''); }}>Esqueci a senha</button>}
      {mode === 'rec' && <button type="button" class="link-btn" onClick={() => { setMode('in'); setErr(''); }}>← voltar para entrar</button>}
      {!compact && (
        <p class="small muted" style={{ margin: '8px 0 0' }}>
          {mode === 'up'
            ? 'Sem e-mail: só usuário e senha. Logo depois você recebe um código de recuperação para guardar: é ele que salva a conta se esquecer a senha.'
            : mode === 'rec' ? 'Use o código que apareceu quando você criou a conta (ou que gerou em Ajustes → Conta). Sem o código, peça para quem cuida do jogo.'
            : 'Ao entrar, o progresso deste aparelho é juntado com o da conta: nada se perde.'}
        </p>
      )}
    </form>
  );
}

/** Contas antigas, sem código de recuperação: um aviso por sessão, levando para Ajustes → Conta. */
export function RecoveryNudge() {
  const c = useCloud();
  const [show, setShow] = useState(false);
  const user = c.session?.username;
  useEffect(() => {
    if (!user || sessionStorage.getItem('rec-nudge') === user) return;
    const t = setTimeout(() => { hasRecovery().then((h) => { if (!h) setShow(true); }).catch(() => {}); }, 4000);
    return () => clearTimeout(t);
  }, [user]);
  if (!show || !user) return null;
  const close = () => { sessionStorage.setItem('rec-nudge', user); setShow(false); };
  return (
    <div class="update-banner" role="status">
      <span><Px n="key" /> <b>Crie seu código de recuperação.</b> se esquecer a senha, é ele que salva a conta</span>
      <a class="btn sm primary" href="#/ajustes/conta" onClick={close}>Criar</a>
      <button class="update-x" aria-label="fechar" onClick={close}>×</button>
    </div>
  );
}
