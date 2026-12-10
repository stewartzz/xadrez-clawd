// Copia o Stockfish (WASM, versão "lite single-thread": roda sem cabeçalhos especiais,
// inclusive no GitHub Pages e na WebView do Android) para public/engine/
import { mkdirSync, copyFileSync, existsSync, statSync } from 'node:fs';
const src = 'node_modules/stockfish/bin/';
const dst = 'public/engine/';
mkdirSync(dst, { recursive: true });
for (const f of ['stockfish-18-lite-single.js', 'stockfish-18-lite-single.wasm']) {
  if (!existsSync(dst + f) || statSync(dst + f).size !== statSync(src + f).size) copyFileSync(src + f, dst + f);
}
console.log('motor copiado para public/engine/');
