// Desenho do mundo da Jornada em pixel art (8 px por tile), num <canvas>.
// Tudo é desenhado aqui, pixel a pixel: água com ondinhas, praia, ilhas com barranco,
// estrada de terra, pontes, árvores, casinhas e o castelo. Quanto mais para cima, mais sombrio:
// o mar escurece até virar lava e a última ilha é o vulcão do Rei Bravo (chão queimado, árvores secas,
// ossos, poças de lava e a fortaleza dele). Nuvens cobrem as ilhas trancadas, cada vez mais escuras.
import { WW, WH, ISLANDS, islandAt, ROUTE, roadTiles, STAGE_AT, START_AT, LANDMARKS } from '../data/world';

export const TPX = 8; // pixels por tile

const hash = (x: number, y: number, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const GRASS: Record<number, [string, string, string]> = {
  1: ['#7DC24E', '#62A63A', '#A0DB6A'],
  2: ['#5FA548', '#478A36', '#7EC15E'],
  3: ['#86C25A', '#6AA544', '#A8D978'],
  4: ['#4A3438', '#35262A', '#634A4A'],
};

// ---- sombrio para cima: 0 lá embaixo, 1 no topo (vulcão)
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const hellAt = (y: number) => clamp01((27 - y) / 15);
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a: string, b: string, k: number) => {
  const A = hex(a), B = hex(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
};

type Ctx = CanvasRenderingContext2D;
const px = (c: Ctx, x: number, y: number, w: number, h: number, color: string) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

function sprite(c: Ctx, rows: string[], pal: Record<string, string>, ox: number, oy: number) {
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) { const col = pal[r[x]]; if (col) px(c, ox + x, oy + y, 1, 1, col); }
  });
}

const TREE = ['..gggg..', '.gGGGGg.', 'gGGLGGGg', 'gGLLGGGg', 'gGGGGGGg', 'gGGGGGgg', '.gGGGgg.', '..gggg..', '...tt...', '..stts..'];
const PINE = ['...gg...', '..gLGg..', '..gGGg..', '.gLGGGg.', '.gGGGGg.', 'gLGGGGGg', 'gGGGGGGg', '.gggggg.', '...tt...', '..stts..'];
const ROCK = ['.rrr..', 'rRRrr.', 'RRrrrr', 'ssssss'];
const FLOWER = ['.p.', 'pyp', '.p.'];
const BUSH = ['.gggg.', 'gGLGGg', 'gGGGGg', 'ssssss'];
const SHELL = ['.c.', 'cCc'];
const STARFISH = ['.o.', 'ooo', 'o.o'];
const TREE_P = { g: '#3F7F2A', G: '#58A33A', L: '#8BD45A', t: '#7A4E2D', s: 'rgba(0,0,0,.22)' };
const PINE_P = { g: '#24563A', G: '#337A4A', L: '#5DAE6A', t: '#6A4325', s: 'rgba(0,0,0,.22)' };
const SNOWPINE_P = { g: '#3D6B57', G: '#4F8A6C', L: '#E8F2F4', t: '#6A4325', s: 'rgba(0,0,0,.22)' };
const ROCK_P = { r: '#8E877C', R: '#B9B2A6', s: 'rgba(0,0,0,.2)' };
// vulcão
const DEAD = ['..k...k.', '.k.k.k..', '..kkk.k.', '...kkk..', '...kk...', '...kk...', '...kk...', '..skks..'];
const DEAD_P = { k: '#1C1316', s: 'rgba(0,0,0,.3)' };
const SPIKE = ['..o...', '..oO..', '.ooO.o', '.oooOo', 'ssssss'];
const SPIKE_P = { o: '#1E1519', O: '#4E3A40', s: 'rgba(0,0,0,.3)' };
const SKULL = ['.www.', 'wkwkw', '.www.', '.w.w.'];
const BONES = ['w...w', '.w.w.', '..w..', '.w.w.', 'w...w'];
const BONE_P = { w: '#E9DFC9', k: '#1C1316' };

function house(c: Ctx, ox: number, oy: number, roof: string, roofD: string) {
  const R = ['.....RR.....', '....RRRR....', '...RRRRRR...', '..RRRRRRRR..', '.RRRRRRRRRR.', 'rrrrrrrrrrrr', '.WWWWWWWWWW.', '.WBBWWWWDDW.', '.WBBWWWWDDW.', '.WWWWWWWDDW.', '.ssssssssss.'];
  sprite(c, R, { R: roof, r: roofD, W: '#F3E6CF', B: '#6AB0E8', D: '#7A4E2D', s: 'rgba(0,0,0,.2)' }, ox, oy);
}

function castle(c: Ctx, ox: number, oy: number) {
  const st = '#BDB6AA', stL = '#D3CDC2', stD = '#8E877C', dark = '#4A3A2E';
  px(c, ox + 4, oy + 8, 16, 12, st); px(c, ox + 18, oy + 8, 2, 12, stD);
  for (let x = 4; x < 20; x += 3) px(c, ox + x, oy + 6, 2, 2, st);
  for (const tx of [0, 18]) {
    px(c, ox + tx, oy + 3, 6, 17, stL); px(c, ox + tx + 5, oy + 3, 1, 17, stD);
    for (let x = 0; x < 6; x += 2) px(c, ox + tx + x, oy + 1, 1, 2, stL);
    px(c, ox + tx + 2, oy + 7, 2, 3, dark); px(c, ox + tx + 2, oy + 13, 2, 3, dark);
    px(c, ox + tx + 2, oy - 5, 1, 6, '#5A4A3E'); px(c, ox + tx + 3, oy - 5, 3, 2, '#6A9BCC');
  }
  px(c, ox + 10, oy + 13, 4, 7, dark); px(c, ox + 11, oy + 12, 2, 1, dark);
  px(c, ox + 9, oy + 10, 1, 1, dark); px(c, ox + 14, oy + 10, 1, 1, dark);
  px(c, ox + 1, oy + 20, 22, 1, 'rgba(0,0,0,.2)');
}

/** A fortaleza do Rei Bravo: pedra preta, chifres, janelas de lava e a bandeira dele. */
function fortress(c: Ctx, ox: number, oy: number, frame: 0 | 1, glow: (() => void)[]) {
  const st = '#2C2025', stL = '#4A383E', stD = '#1A1215', red = '#B3261E';
  px(c, ox + 3, oy + 12, 26, 20, st); px(c, ox + 3, oy + 12, 2, 20, stL); px(c, ox + 27, oy + 12, 2, 20, stD);
  for (let x = 3; x < 29; x += 4) px(c, ox + x, oy + 10, 2, 2, st);
  for (const tx of [0, 23]) {
    px(c, ox + tx, oy + 4, 9, 28, stL); px(c, ox + tx + 7, oy + 4, 2, 28, stD); px(c, ox + tx + 1, oy + 4, 1, 28, '#5A464C');
    // chifres
    px(c, ox + tx, oy, 1, 4, '#E9DFC9'); px(c, ox + tx + 1, oy + 2, 1, 2, '#E9DFC9');
    px(c, ox + tx + 8, oy, 1, 4, '#E9DFC9'); px(c, ox + tx + 7, oy + 2, 1, 2, '#E9DFC9');
    glow.push(() => { px(c, ox + tx + 3, oy + 9, 3, 4, frame ? '#FF8A3D' : '#E2472B'); px(c, ox + tx + 3, oy + 18, 3, 4, frame ? '#E2472B' : '#FF8A3D'); });
  }
  // bandeira com a cara brava
  px(c, ox + 15, oy - 6, 1, 18, '#5A464C');
  px(c, ox + 16, oy - 6, 8, 6, red);
  px(c, ox + 17, oy - 5, 2, 1, '#1A1215'); px(c, ox + 21, oy - 5, 2, 1, '#1A1215');
  px(c, ox + 18, oy - 4, 1, 1, '#1A1215'); px(c, ox + 21, oy - 4, 1, 1, '#1A1215');
  px(c, ox + 18, oy - 2, 4, 1, '#1A1215');
  // portão com lava atrás
  px(c, ox + 12, oy + 20, 8, 12, '#120C0E'); px(c, ox + 13, oy + 19, 6, 1, '#120C0E');
  glow.push(() => { px(c, ox + 13, oy + 28, 6, 4, frame ? '#FF6A2B' : '#E2472B'); px(c, ox + 14, oy + 26, 4, 2, '#B3261E'); });
  px(c, ox + 1, oy + 32, 30, 1, 'rgba(0,0,0,.35)');
}

export interface WorldOpts { locked: Set<number>; frame: 0 | 1 }

// água: do azul do começo até a lava lá em cima
const W_DEEP = ['#2F78D6', '#3A1012'], W_SHAL = ['#4FB0EA', '#7A2114'], W_SPECK = ['#2A6CC4', '#2A0B0D'];
const W_WAVE_D = ['#7CC6FF', '#E2472B'], W_WAVE_S = ['#A8E4FF', '#FF8A3D'];
const waterCol = (pair: string[], y: number) => mix(pair[0], pair[1], hellAt(y));

export function renderWorld(canvas: HTMLCanvasElement, o: WorldOpts) {
  canvas.width = WW * TPX; canvas.height = WH * TPX;
  const c = canvas.getContext('2d')!;
  const road = roadTiles(ROUTE);
  const grassOf = (x: number, y: number) => (x < 0 || y < 0 || x >= WW || y >= WH ? null : islandAt(x, y));
  const beachOf = (x: number, y: number) => (x < 0 || y < 0 || x >= WW || y >= WH ? null : islandAt(x, y, true));
  const isRoad = (x: number, y: number) => road.has(`${x},${y}`);
  const glow: (() => void)[] = []; // o que brilha (lava, janelas): desenhado depois da sombra
  const F = o.frame;

  // ---- chão
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const X = x * TPX, Y = y * TPX;
    const g = grassOf(x, y), b = beachOf(x, y);
    const volc = (g ?? b)?.ch === 4;
    if (g) {
      const [base, dk, lt] = GRASS[g.ch];
      px(c, X, Y, 8, 8, base);
      for (let i = 0; i < 3; i++) { const h = hash(x, y, i); if (h < 0.5) px(c, X + Math.floor(h * 14) % 7, Y + Math.floor(hash(y, x, i) * 7), 1, 1, i ? dk : lt); }
      if (volc) {
        // rachaduras com lava
        if (hash(x, y, 9) < 0.22) {
          const tx = X + 1 + Math.floor(hash(x, y, 8) * 4), ty = Y + 2 + Math.floor(hash(x, y, 7) * 4);
          const hot = hash(x, y, 6) < 0.5 === !!F;
          glow.push(() => { px(c, tx, ty, 2, 1, hot ? '#FF8A3D' : '#E2472B'); px(c, tx + 2, ty + 1, 2, 1, '#B3261E'); px(c, tx + 1, ty - 1, 1, 1, '#B3261E'); });
        }
      } else if (hash(x, y, 9) < 0.25) { const tx = X + 2 + Math.floor(hash(x, y, 8) * 4), ty = Y + 3 + Math.floor(hash(x, y, 7) * 3); px(c, tx, ty, 1, 2, dk); px(c, tx + 2, ty, 1, 2, dk); px(c, tx + 1, ty - 1, 1, 2, dk); }
      if (!grassOf(x - 1, y)) px(c, X, Y, 1, 8, dk);
      if (!grassOf(x + 1, y)) px(c, X + 7, Y, 1, 8, dk);
      if (!grassOf(x, y - 1)) px(c, X, Y, 8, 1, lt);
    } else if (b) {
      px(c, X, Y, 8, 8, volc ? '#5A4744' : '#F2D98B');
      for (let i = 0; i < 4; i++) { const h = hash(x, y, 20 + i); px(c, X + Math.floor(h * 8), Y + Math.floor(hash(y, x, 20 + i) * 8), 1, 1, volc ? (i % 2 ? '#463634' : '#6E5A56') : i % 2 ? '#DDBE6A' : '#FBEAB0'); }
      // espuma (ou brasa, no vulcão) onde a areia encontra a água
      for (const [dx, dy, fx, fy, fw, fh] of [[0, 1, 0, 7, 8, 1], [0, -1, 0, 0, 8, 1], [1, 0, 7, 0, 1, 8], [-1, 0, 0, 0, 1, 8]] as const)
        if (!beachOf(x + dx, y + dy)) { if (volc) glow.push(() => px(c, X + fx, Y + fy, fw, fh, F ? '#FF8A3D' : '#FF6A2B')); else px(c, X + fx, Y + fy, fw, fh, mix('#FFF6DA', '#FFB08A', hellAt(y))); }
    } else {
      const shallow = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([dx, dy]) => beachOf(x + dx, y + dy));
      px(c, X, Y, 8, 8, waterCol(shallow ? W_SHAL : W_DEEP, y));
      if (!shallow && hash(x, y, 31) < 0.5) px(c, X + Math.floor(hash(x, y, 32) * 8), Y + Math.floor(hash(x, y, 33) * 8), 1, 1, waterCol(W_SPECK, y));
      // ondinhas (ou bolhas de lava): mudam de lugar entre os dois quadros
      if (hash(x, y, 40 + F) < (shallow ? 0.35 : 0.18)) {
        const wx = X + 1 + Math.floor(hash(x, y, 41 + F) * 4), wy = Y + 2 + Math.floor(hash(x, y, 43 + F) * 4);
        const col = waterCol(shallow ? W_WAVE_S : W_WAVE_D, y);
        const draw = () => { px(c, wx, wy, 3, 1, col); px(c, wx + 1, wy - 1, 1, 1, col); };
        if (hash(x, y, 44) < hellAt(y)) glow.push(draw); else draw(); // brilha mais quanto mais perto do vulcão
      }
    }
    // barranco: abaixo da grama aparece a terra (a ilha "flutua" um pouquinho)
    if (!g && grassOf(x, y - 1)) {
      const v = grassOf(x, y - 1)!.ch === 4;
      px(c, X, Y, 8, 3, v ? '#2A1E22' : '#9A6334'); px(c, X, Y + 2, 8, 1, v ? '#1A1215' : '#7A4A22'); px(c, X, Y + 3, 8, 1, 'rgba(0,0,0,.15)');
    }
  }

  // ---- estrada e pontes
  for (const k of road.keys()) {
    const [x, y] = k.split(',').map(Number);
    const X = x * TPX, Y = y * TPX;
    const g = grassOf(x, y);
    if (g) {
      const v = g.ch === 4;
      const [base, edge, dot] = v ? ['#6E5246', '#4E3830', '#5E443A'] : ['#D8A15E', '#B7803F', '#C08A4C'];
      px(c, X, Y, 8, 8, base);
      if (!isRoad(x - 1, y)) px(c, X, Y, 1, 8, edge);
      if (!isRoad(x + 1, y)) px(c, X + 7, Y, 1, 8, edge);
      if (!isRoad(x, y - 1)) px(c, X, Y, 8, 1, edge);
      if (!isRoad(x, y + 1)) px(c, X, Y + 7, 8, 1, edge);
      if (hash(x, y, 50) < 0.5) px(c, X + 2 + Math.floor(hash(x, y, 51) * 4), Y + 2 + Math.floor(hash(x, y, 52) * 4), 1, 1, dot);
    } else {
      const vertical = isRoad(x, y - 1) || isRoad(x, y + 1);
      const dark = hellAt(y);
      px(c, X, Y, 8, 8, mix('#B57A43', '#6A4A3A', dark));
      for (let i = 1; i < 8; i += 3) vertical ? px(c, X, Y + i, 8, 1, mix('#8A5A2E', '#4A3028', dark)) : px(c, X + i, Y, 1, 8, mix('#8A5A2E', '#4A3028', dark));
      const rail = mix('#6E4520', '#2A1A16', dark);
      if (vertical) { px(c, X - 1, Y, 1, 8, rail); px(c, X + 8, Y, 1, 8, rail); }
      else { px(c, X, Y - 1, 8, 1, rail); px(c, X, Y + 8, 8, 1, rail); }
    }
  }

  // ---- coisas em cima do chão (ordenadas de cima para baixo, para uma ficar na frente da outra)
  const near = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (isRoad(x + dx, y + dy)) return true;
    return false;
  };
  const stageNear = (x: number, y: number) => [...Object.values(STAGE_AT), START_AT].some(([sx, sy]) => Math.abs(sx - x) <= 1 && Math.abs(sy - y) <= 1);
  const inLandmark = (x: number, y: number) => LANDMARKS.some((l) => x >= l.x - 1 && x <= l.x + l.w && y >= l.y - 1 && y <= l.y + l.h);
  const draws: { y: number; f: () => void }[] = [];
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const g = grassOf(x, y);
    const X = x * TPX, Y = y * TPX;
    if (g) {
      if (isRoad(x, y) || stageNear(x, y) || inLandmark(x, y)) continue;
      const h = hash(x, y, 60);
      const close = near(x, y, 1);
      if (g.ch === 4) {
        if (!close && h < 0.09) draws.push({ y, f: () => sprite(c, DEAD, DEAD_P, X, Y - 2) });
        else if (h < 0.17) draws.push({ y, f: () => sprite(c, SPIKE, SPIKE_P, X + 1, Y + 3) });
        else if (h < 0.21) draws.push({ y, f: () => sprite(c, hash(x, y, 62) < 0.5 ? SKULL : BONES, BONE_P, X + 2, Y + 2) });
        else if (!close && h < 0.26) {
          // poça de lava
          glow.push(() => { px(c, X + 1, Y + 3, 6, 3, '#E2472B'); px(c, X + 2, Y + 2, 4, 5, '#E2472B'); px(c, X + 2 + F * 2, Y + 3, 2, 1, '#FFB03B'); px(c, X + 3, Y + 5 - F, 1, 1, '#FF8A3D'); });
        }
      }
      else if (g.ch === 2 && !close && h < 0.42) draws.push({ y, f: () => sprite(c, PINE, PINE_P, X, Y - 3) });
      else if ((g.ch === 1 || g.ch === 3) && !close && h < 0.1) draws.push({ y, f: () => sprite(c, TREE, TREE_P, X, Y - 3) });
      else if (g.ch === 3 && h < 0.16) draws.push({ y, f: () => sprite(c, BUSH, TREE_P, X + 1, Y + 4) });
      else if (h < 0.26) draws.push({ y, f: () => sprite(c, FLOWER, { p: hash(x, y, 61) < 0.5 ? (g.ch === 3 ? '#C46BA8' : '#F28FB5') : '#FFFFFF', y: '#F5C542' }, X + 2, Y + 2) });
    } else if (beachOf(x, y) && !isRoad(x, y)) {
      const h = hash(x, y, 70);
      if (beachOf(x, y)!.ch === 4) { if (h < 0.06) draws.push({ y, f: () => sprite(c, SPIKE, SPIKE_P, X + 1, Y + 3) }); }
      else if (h < 0.04) draws.push({ y, f: () => sprite(c, STARFISH, { o: '#E8735A' }, X + 2, Y + 2) });
      else if (h < 0.08) draws.push({ y, f: () => sprite(c, SHELL, { c: '#F3C9B5', C: '#E0A890' }, X + 3, Y + 3) });
    } else if (!beachOf(x, y) && hash(x, y, 80) < 0.008) {
      draws.push({ y, f: () => sprite(c, ROCK, hellAt(y) > 0.4 ? SPIKE_P as any : ROCK_P, X + 1, Y + 3) });
    }
  }
  for (const l of LANDMARKS) {
    const X = l.x * TPX, Y = l.y * TPX;
    draws.push({
      y: l.y + l.h, f: () => {
        if (l.kind === 'home') house(c, X + 2, Y + 4, '#D97757', '#B05A3C');
        else if (l.kind === 'house') house(c, X + 2, Y + 4, hash(l.x, l.y) < 0.5 ? '#6A9BCC' : '#C46BA8', '#4F7DA8');
        else if (l.kind === 'castle') castle(c, X, Y);
        else fortress(c, X, Y - 2, F, glow);
      },
    });
  }
  draws.sort((a, b) => a.y - b.y).forEach((d) => d.f());

  // ---- fica mais sombrio para cima (vermelho escuro por cima de tudo), e depois o que brilha
  for (let Y = 0; Y < WH * TPX; Y++) {
    const k = hellAt(Y / TPX);
    if (k > 0) px(c, 0, Y, WW * TPX, 1, `rgba(40,4,12,${(0.38 * k ** 1.2).toFixed(3)})`);
  }
  glow.forEach((f) => f());

  // ---- nuvens sobre as ilhas trancadas (mais escuras quanto mais alto; no vulcão, nuvem de tempestade)
  const CLOUD: Record<number, [string, string, string]> = {
    2: ['#FFFFFF', '#E3EBF3', 'rgba(40,60,90,.25)'],
    3: ['#C9CCD6', '#A9AEBB', 'rgba(20,20,40,.32)'],
    4: ['#4A3E46', '#33282F', 'rgba(0,0,0,.45)'],
  };
  for (const isl of ISLANDS) {
    if (!o.locked.has(isl.ch)) continue;
    const [top, low, shade] = CLOUD[isl.ch] ?? CLOUD[2];
    const puffs: [number, number, number][] = [];
    for (let yy = isl.cy - isl.ry; yy <= isl.cy + isl.ry; yy += 2.6)
      for (let xx = isl.cx - isl.rx; xx <= isl.cx + isl.rx; xx += 3.2) {
        if (((xx - isl.cx) / (isl.rx + 1.5)) ** 2 + ((yy - isl.cy) / (isl.ry + 1.5)) ** 2 > 1) continue;
        puffs.push([xx + (hash(Math.round(xx * 3), Math.round(yy * 3), 90) - 0.5) * 1.6, yy + (hash(Math.round(yy * 3), Math.round(xx * 3), 91) - 0.5) * 1.2, 2.2 + hash(Math.round(xx), Math.round(yy), 92) * 1.3]);
      }
    for (const pass of [0, 1]) for (const [cx, cy, r] of puffs) {
      const R = r * TPX, CX = cx * TPX, CY = cy * TPX + (pass ? 0 : 3);
      for (let yy = Math.floor(CY - R); yy <= CY + R; yy++) {
        const half = Math.floor(Math.sqrt(Math.max(0, R * R - (yy - CY) ** 2)));
        if (half > 0) px(c, Math.floor(CX - half), yy, half * 2, 1, pass ? (yy > CY + R * 0.45 ? low : top) : shade);
      }
    }
    if (isl.ch === 4) {
      // raios vermelhos piscando na tempestade
      for (let i = 0; i < 3; i++) {
        const p = puffs[Math.floor(hash(i, F, 95) * puffs.length)];
        if (!p) continue;
        const X = Math.round(p[0] * TPX), Y = Math.round(p[1] * TPX);
        const bolt = ['.X', 'X.', 'XX', '.X', 'X.'];
        sprite(c, bolt, { X: '#FF5A3A' }, X, Y);
      }
    }
  }
}
