// Gera os ícones (SVG + PNGs do PWA + ícones do Android) a partir do Clawd em pixel art.
// Uso: node scripts/make-icons.cjs   (usa o Chromium do Playwright para rasterizar)
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CLAY = '#D97757', INK = '#141413', BG = '#262624', LIGHT = '#F3E9DC', DARK = '#CF8468';

// Clawd 14x12 (corpo, olhos felizes, braços, pernas) — mesmo desenho do app
const ROWS = [
  '..XXXXXXXXXX..',
  '..XXEXXXXEXX..',
  '..XXEXXXXEXX..',
  'XXXXXXXXXXXXXX',
  'XXXXXXXXXXXXXX',
  '..XXXXXXXXXX..',
  '..SSSSSSSSSS..',
  '..X.X....X.X..',
  '..X.X....X.X..',
];
function clawd(x0, y0, px) {
  let out = '';
  ROWS.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const fill = ch === 'E' ? INK : ch === 'S' ? '#B9603F' : CLAY;
      out += `<rect x="${x0 + x * px}" y="${y0 + y * px}" width="${px}" height="${px}" fill="${fill}"/>`;
    }
  });
  return out;
}
function board(x0, y0, sq, cols, rows) {
  let out = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out += `<rect x="${x0 + c * sq}" y="${y0 + r * sq}" width="${sq}" height="${sq}" fill="${(r + c) % 2 ? DARK : LIGHT}"/>`;
  return out;
}

/** size: lado; pad: margem (fração) para ícones "maskable"; round: cantos arredondados */
function svg({ size = 512, safe = 1, round = true, bg = true } = {}) {
  const S = size;
  const inner = S * safe;
  const off = (S - inner) / 2;
  const px = Math.max(1, Math.floor(inner / 21.5));
  const cw = 14 * px, ch = ROWS.length * px;
  const sq = Math.round(px * 2.4);
  const bw = sq * 6, bh = sq * 2;
  const top = Math.round(off + (inner - (ch + bh)) / 2);
  const cx = Math.round(off + (inner - cw) / 2);
  const bx = Math.round(off + (inner - bw) / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" shape-rendering="crispEdges">` +
    (bg ? `<rect width="${S}" height="${S}" ${round ? `rx="${Math.round(S * 0.22)}"` : ''} fill="${BG}"/>` : '') +
    clawd(cx, top, px) +
    board(bx, top + ch, sq, 6, 2) +
    `</svg>`;
}

fs.mkdirSync(path.join(ROOT, 'public/icons'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'public/icons/icon.svg'), svg({ size: 512 }));

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  async function png(markup, size, out) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`);
    const el = await page.$('svg');
    await el.screenshot({ path: out, omitBackground: true });
  }
  const P = (f) => path.join(ROOT, f);
  await png(svg({ size: 192 }), 192, P('public/icons/icon-192.png'));
  await png(svg({ size: 512 }), 512, P('public/icons/icon-512.png'));
  await png(svg({ size: 512, safe: 0.72, round: false }), 512, P('public/icons/maskable-512.png'));
  await png(svg({ size: 180, round: false }), 180, P('public/icons/apple-touch-icon.png'));
  // Android: ícone legado + primeiro plano do ícone adaptativo (fundo é uma cor)
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    const dir = P(`android/app/src/main/res/mipmap-${d}`);
    fs.mkdirSync(dir, { recursive: true });
    await png(svg({ size: Math.round(48 * k) }), Math.round(48 * k), path.join(dir, 'ic_launcher.png'));
    await png(svg({ size: Math.round(108 * k), safe: 0.62, bg: false }), Math.round(108 * k), path.join(dir, 'ic_launcher_foreground.png'));
  }
  await browser.close();
  console.log('ícones gerados');
})();
