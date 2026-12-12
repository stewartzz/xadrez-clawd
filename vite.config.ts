import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';

/** Gera dist/sw.js com a lista de arquivos do build: o app funciona offline depois da 1ª visita. */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'xadrez-sw',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of readdirSync(d)) {
          const p = join(d, f);
          if (statSync(p).isDirectory()) walk(p);
          else files.push(relative(outDir, p).split('\\').join('/'));
        }
      };
      walk(outDir);
      // .woff (formato antigo) não precisa: todo navegador moderno usa .woff2
      const pre = files.filter((f) => f !== 'sw.js' && !f.endsWith('.woff') && !f.startsWith('icons/maskable'));
      const version = Date.now().toString(36);
      writeFileSync(join(outDir, 'sw.js'), SW.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(['./', ...pre.map((f) => './' + f)])));
      // version.json: a lista de arquivos com o hash de cada um. O APK compara com a do site e baixa
      // só o que mudou (atualização do jogo sem reinstalar). Os mesmos arquivos que vão para o APK.
      const apkFiles: Record<string, string> = {};
      for (const f of files.filter((f) => f !== 'sw.js' && f !== 'version.json' && !f.endsWith('.woff')).sort()) {
        apkFiles[f] = createHash('sha256').update(readFileSync(join(outDir, f))).digest('hex');
      }
      writeFileSync(join(outDir, 'version.json'), JSON.stringify({ build: BUILD, native: NATIVE, files: apkFiles }));
    },
  };
}

/** Número do build (no GitHub Actions) e a versão da parte Android que este jogo precisa. */
const BUILD = Number(process.env.GITHUB_RUN_NUMBER || 0);
const NATIVE = Number(readFileSync(new URL('./android/native-version', import.meta.url), 'utf8').trim());

const SW = `// Service worker do Xadrez com o Clawd (gerado no build)
const VERSION = '__VERSION__';
const CACHE = 'xadrez-' + VERSION;
const FILES = __FILES__;
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('xadrez-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // páginas: rede primeiro (pega versões novas), cache se estiver offline
    e.respondWith(fetch(req).then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put('./', cp)); return r; }).catch(() => caches.match('./')));
    return;
  }
  // arquivos: cache primeiro (os do build têm hash no nome), rede como reserva
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); }
    return r;
  })));
});
`;

// base relativa: funciona no GitHub Pages (/xadrez-clawd/), no APK e abrindo local
export default defineConfig({
  base: './',
  plugins: [preact(), serviceWorker()],
  define: { __BUILD__: JSON.stringify(BUILD), __NATIVE__: JSON.stringify(NATIVE) },
  build: { target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  server: { host: true },
});
