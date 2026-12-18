// Atualizações dentro do jogo (só no APK): o app baixa sozinho os arquivos novos do jogo e,
// quando a parte Android muda, oferece baixar e instalar o APK novo sem sair do jogo.
import { useEffect, useState } from 'preact/hooks';
import { Px } from './px';

export interface UpdateInfo {
  native: number; web: number; apk: string;
  state: 'idle' | 'checking' | 'downloading' | 'ready' | 'latest' | 'needApk' | 'error';
  apkState: 'idle' | 'permission' | 'downloading' | 'installing' | 'error';
  remote: number; remoteNative: number; done: number; total: number;
}

const app = (): any => (window as any).XadrezApp;
/** O APK atual sabe se atualizar sozinho? (os APKs antigos não têm essa parte) */
export const canSelfUpdate = () => typeof app()?.updateInfo === 'function';

function read(): UpdateInfo | null {
  try { return canSelfUpdate() ? JSON.parse(app().updateInfo()) : null; } catch { return null; }
}

export function useUpdate(): UpdateInfo | null {
  const [u, set] = useState(read);
  useEffect(() => {
    const f = () => set(read());
    addEventListener('xadrez-update', f);
    const t = setInterval(f, 1500); // enquanto baixa, o andamento vem também por aqui
    return () => { removeEventListener('xadrez-update', f); clearInterval(t); };
  }, []);
  return u;
}

export const checkUpdate = () => app()?.checkUpdate?.();
export const applyUpdate = () => app()?.applyUpdate?.();
export const installApk = () => app()?.installApk?.();

/** O jogo baixado precisa de um APK mais novo do que o instalado. */
export const needsApk = (u: UpdateInfo | null) => !!u && (u.state === 'needApk' || u.remoteNative > u.native || __NATIVE__ > u.native);

/** Aviso pequeno no topo: atualização pronta, ou APK novo disponível. */
export function UpdateBanner() {
  const u = useUpdate();
  const [hide, setHide] = useState('');
  if (!u) return null;
  const key = needsApk(u) ? `apk-${u.remoteNative}` : u.state === 'ready' ? `web-${u.remote}` : '';
  if (!key || hide === key || sessionStorage.getItem('upd-hide') === key) return null;
  const close = () => { sessionStorage.setItem('upd-hide', key); setHide(key); };
  if (needsApk(u)) {
    const busy = u.apkState === 'downloading' || u.apkState === 'installing';
    return (
      <div class="update-banner" role="status">
        <span><Px n="phone" /> <b>App novo disponível.</b> {u.apkState === 'downloading' ? `baixando… ${u.total ? Math.round((u.done / u.total) * 100) + '%' : ''}` : u.apkState === 'permission' ? 'libere "instalar apps desta fonte" e toque de novo' : 'instala por cima, sem perder nada'}</span>
        <button class="btn sm primary" disabled={busy} onClick={installApk}>{busy ? '…' : 'Atualizar'}</button>
        <button class="update-x" aria-label="fechar" onClick={close}>×</button>
      </div>
    );
  }
  return (
    <div class="update-banner" role="status">
      <span><Px n="sparkle" /> <b>Versão nova do jogo baixada.</b> entra quando o app reabrir</span>
      <button class="btn sm primary" onClick={applyUpdate}>Usar agora</button>
      <button class="update-x" aria-label="fechar" onClick={close}>×</button>
    </div>
  );
}

const STATE_TXT: Record<UpdateInfo['state'], string> = {
  idle: 'confere sozinho ao abrir o app', checking: 'procurando…', downloading: 'baixando a versão nova…',
  ready: 'versão nova baixada: entra quando o app reabrir', latest: 'você está na versão mais nova', needApk: 'esta versão precisa do app novo (abaixo)', error: 'não deu para conferir agora (sem internet?)',
};
const APK_TXT: Record<UpdateInfo['apkState'], string> = {
  idle: 'baixa e abre o instalador do Android', permission: 'libere "instalar apps desta fonte" nas configurações e toque de novo',
  downloading: 'baixando o APK…', installing: 'confirme no instalador do Android', error: 'não deu para baixar agora; tente de novo',
};

/** Cartão de Ajustes → Conta: versão, procurar atualização e atualizar o app. */
export function UpdateCard() {
  const u = useUpdate();
  if (!u) {
    const apk = typeof (window as any).XadrezApp === 'object';
    return (
      <div class="settings-row">
        <div class="lbl"><b>Versão</b><small>{apk ? 'este APK é de antes da atualização automática: baixe o novo uma vez e as próximas chegam sozinhas' : `build ${__BUILD__} · o site se atualiza sozinho`}</small></div>
        {apk && <a class="btn sm" href="https://github.com/stewartzz/xadrez-clawd/releases/latest">Baixar APK</a>}
      </div>
    );
  }
  const pct = u.total ? Math.round((u.done / u.total) * 100) : 0;
  const apkBusy = u.apkState === 'downloading' || u.apkState === 'installing';
  return (
    <>
      <div class="settings-row">
        <div class="lbl"><b>Atualização do jogo</b><small>build {u.web}{u.remote > u.web ? ` → ${u.remote}` : ''} · {u.state === 'downloading' ? `${STATE_TXT.downloading} ${u.done}/${u.total}` : STATE_TXT[u.state]}</small></div>
        {u.state === 'ready'
          ? <button class="btn sm primary" onClick={applyUpdate}>Usar agora</button>
          : <button class="btn sm" disabled={u.state === 'checking' || u.state === 'downloading'} onClick={checkUpdate}>Procurar</button>}
      </div>
      <div class="settings-row">
        <div class="lbl"><b>Atualizar o app</b><small>app {u.apk} · {needsApk(u) ? 'tem app novo! ' : ''}{u.apkState === 'downloading' && u.total ? `baixando… ${Math.round((u.done / u.total) * 100)}%` : APK_TXT[u.apkState]}</small></div>
        <button class={`btn sm${needsApk(u) ? ' primary' : ''}`} disabled={apkBusy} onClick={installApk}>{apkBusy ? '…' : 'Baixar e instalar'}</button>
      </div>
      {u.state === 'downloading' && <div class="upd-bar"><i style={{ width: `${pct}%` }} /></div>}
    </>
  );
}
