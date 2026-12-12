// Cartão "Conta": entrar / criar conta com nome de usuário + senha, e o estado da sincronização.
import { useEffect, useState } from 'preact/hooks';
import { cloudInfo, onCloud, signIn, signUp, signOut, syncNow, usernameError, adoptName } from '../sync/cloud';
import { timeAgo, toast } from './common';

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
  const [mode, setMode] = useState<'in' | 'up'>(start);
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (c.session) {
    return (
      <div class="account">
        <div class="settings-row">
          <div class="lbl">
            <b>@{c.session.username}</b>
            <small class={`sync-${c.status}`}>☁ {STATUS[c.status] ?? c.status}{c.status === 'ok' && c.lastSync ? ` · ${timeAgo(c.lastSync)}` : ''}{c.status === 'error' && c.lastError ? ` · ${c.lastError}` : ''}</small>
          </div>
          <div class="row" style={{ gap: 6 }}>
            <button class="btn sm" disabled={c.status === 'syncing'} onClick={() => void syncNow()}>Sincronizar</button>
            <button class="btn sm ghost" onClick={async () => { await signOut(); toast('Você saiu da conta. O progresso continua neste aparelho.'); }}>Sair</button>
          </div>
        </div>
        {!compact && <p class="small muted" style={{ margin: '4px 0 0' }}>Seu progresso (Elo, partidas, aulas, puzzles e ajustes) fica salvo na conta e aparece em qualquer aparelho em que você entrar.</p>}
      </div>
    );
  }

  async function submit(e: Event) {
    e.preventDefault();
    setErr('');
    if (mode === 'up') {
      const ue = usernameError(user);
      if (ue) { setErr(ue); return; }
      if (pass.length < 6) { setErr('A senha precisa de pelo menos 6 caracteres.'); return; }
      if (pass !== pass2) { setErr('As senhas não são iguais.'); return; }
    }
    setBusy(true);
    try {
      if (mode === 'up') await signUp(user, pass); else await signIn(user, pass);
      adoptName();
      toast(mode === 'up' ? 'Conta criada! Seu progresso agora fica salvo na nuvem.' : 'Bem-vindo de volta! Progresso sincronizado.');
      setPass(''); setPass2('');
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
      <label class="field"><span>Senha</span>
        <input type="password" value={pass} autocomplete={mode === 'up' ? 'new-password' : 'current-password'} onInput={(e) => setPass((e.target as HTMLInputElement).value)} /></label>
      {mode === 'up' && (
        <label class="field"><span>Repita a senha</span>
          <input type="password" value={pass2} autocomplete="new-password" onInput={(e) => setPass2((e.target as HTMLInputElement).value)} /></label>
      )}
      {err && <div class="field-err">{err}</div>}
      <button class="btn primary" type="submit" disabled={busy || !user.trim() || !pass}>{busy ? 'Aguarde…' : mode === 'up' ? 'Criar conta' : 'Entrar'}</button>
      {!compact && (
        <p class="small muted" style={{ margin: '8px 0 0' }}>
          {mode === 'up'
            ? 'Sem e-mail: só usuário e senha. Guarde bem a senha, porque não tem como recuperar se esquecer.'
            : 'Ao entrar, o progresso deste aparelho é juntado com o da conta: nada se perde.'}
        </p>
      )}
    </form>
  );
}
