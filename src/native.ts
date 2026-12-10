/**
 * Pontes com o aparelho. No APK, a WebView não tem o menu de compartilhar do navegador
 * nem baixa arquivos: o app Android expõe window.XadrezApp com share/copy/saveFile.
 */
const app = (): any => (window as any).XadrezApp;
export const isApk = () => !!app();

/** Endereço público do jogo (os links de convite apontam para cá). */
export const SITE = 'https://stewartzz.github.io/xadrez-clawd/';

/** Link que abre o jogo numa rota: no navegador usa o próprio endereço; no APK, o site público. */
export function siteLink(route: string) {
  const local = location.protocol.startsWith('http') && !isApk() && location.hostname !== 'appassets.androidplatform.net';
  const base = local ? location.origin + location.pathname : SITE;
  return base + '#/' + route.replace(/^\//, '');
}

export async function copyText(text: string): Promise<boolean> {
  if (app()?.copy) { try { app().copy(text); return true; } catch { /* */ } }
  try { await navigator.clipboard.writeText(text); return true; } catch { /* */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

/** Abre o menu de compartilhar do celular; no PC (sem menu), copia. */
export async function shareText(title: string, text: string, url?: string): Promise<'shared' | 'copied' | 'failed'> {
  const full = url ? `${text}\n${url}` : text;
  if (app()?.share) { try { app().share(title, full); return 'shared'; } catch { /* */ } }
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, text, url }); return 'shared'; } catch (e) { if ((e as Error)?.name === 'AbortError') return 'shared'; }
  }
  return (await copyText(full)) ? 'copied' : 'failed';
}

/** Salva um arquivo: no APK abre o "Salvar como" do Android; no navegador, baixa. */
export function saveFile(name: string, mime: string, content: string) {
  if (app()?.saveFile) { app().saveFile(name, mime, content); return; }
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
