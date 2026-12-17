// Desenho do mundo da Jornada em pixel art (8 px por tile), num <canvas>.
// Tudo é desenhado aqui, pixel a pixel: água com ondinhas, praia, ilhas com barranco,
// estrada de terra, pontes, árvores, casinhas, o castelo e a torre; nuvens cobrem as ilhas trancadas.
import { WW, WH, ISLANDS, islandAt, ROUTE, roadTiles, STAGE_AT, START_AT } from '../data/world';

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
  4: ['#9DBE7A', '#7FA05E', '#C2DDA2'],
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

function tower(c: Ctx, ox: number, oy: number) {
  const st = '#B9B2A6', stL = '#CFC9BE', stD = '#8E877C', dark = '#3D3550', roof = '#7E5BB5', roofD = '#5E4190';
  for (let y = 0; y < 9; y++) px(c, ox + 6 - Math.floor(y * 0.7), oy + y, 2 + Math.floor(y * 1.4), 1, y % 3 === 2 ? roofD : roof);
  px(c, ox + 6, oy - 3, 1, 3, '#E7B33C');
  px(c, ox + 1, oy + 9, 12, 26, st); px(c, ox + 1, oy + 9, 2, 26, stL); px(c, ox + 11, oy + 9, 2, 26, stD);
  for (let y = 12; y < 34; y += 4) px(c, ox + 3 + ((y / 4) % 2) * 5, oy + y, 3, 1, stD);
  px(c, ox + 6, oy + 13, 2, 3, dark); px(c, ox + 6, oy + 21, 2, 3, '#E7B33C'); px(c, ox + 5, oy + 29, 4, 6, dark);
  px(c, ox + 0, oy + 35, 14, 1, 'rgba(0,0,0,.22)');
}

/** O que fica em cima de cada ilha (casas, castelo, torre), em tiles; também bloqueia árvores ali. */
const LANDMARKS: { kind: 'home' | 'house' | 'castle' | 'tower'; x: number; y: number; w: number; h: number }[] = [
  { kind: 'home', x: 7, y: 50, w: 2, h: 2 },
  { kind: 'house', x: 19, y: 50, w: 2, h: 2 },
  { kind: 'house', x: 27, y: 45, w: 2, h: 2 },
  { kind: 'castle', x: 24, y: 15, w: 3, h: 3 },
  { kind: 'tower', x: 22, y: 3, w: 2, h: 5 },
];

export interface WorldOpts { locked: Set<number>; frame: 0 | 1 }

export function renderWorld(canvas: HTMLCanvasElement, o: WorldOpts) {
  canvas.width = WW * TPX; canvas.height = WH * TPX;
  const c = canvas.getContext('2d')!;
  const road = roadTiles(ROUTE);
  const grassOf = (x: number, y: number) => (x < 0 || y < 0 || x >= WW || y >= WH ? null : islandAt(x, y));
  const beachOf = (x: number, y: number) => (x < 0 || y < 0 || x >= WW || y >= WH ? null : islandAt(x, y, true));
  const isRoad = (x: number, y: number) => road.has(`${x},${y}`);

  // ---- chão
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const X = x * TPX, Y = y * TPX;
    const g = grassOf(x, y), b = beachOf(x, y);
    if (g) {
      const [base, dk, lt] = GRASS[g.ch];
      px(c, X, Y, 8, 8, base);
      for (let i = 0; i < 3; i++) { const h = hash(x, y, i); if (h < 0.5) px(c, X + Math.floor(h * 14) % 7, Y + Math.floor(hash(y, x, i) * 7), 1, 1, i ? dk : lt); }
      if (hash(x, y, 9) < 0.25) { const tx = X + 2 + Math.floor(hash(x, y, 8) * 4), ty = Y + 3 + Math.floor(hash(x, y, 7) * 3); px(c, tx, ty, 1, 2, dk); px(c, tx + 2, ty, 1, 2, dk); px(c, tx + 1, ty - 1, 1, 2, dk); }
      // bordas laterais e de cima um pouco mais escuras (volume da ilha)
      if (!grassOf(x - 1, y)) px(c, X, Y, 1, 8, dk);
      if (!grassOf(x + 1, y)) px(c, X + 7, Y, 1, 8, dk);
      if (!grassOf(x, y - 1)) px(c, X, Y, 8, 1, lt);
    } else if (b) {
      px(c, X, Y, 8, 8, '#F2D98B');
      for (let i = 0; i < 4; i++) { const h = hash(x, y, 20 + i); px(c, X + Math.floor(h * 8), Y + Math.floor(hash(y, x, 20 + i) * 8), 1, 1, i % 2 ? '#DDBE6A' : '#FBEAB0'); }
      // espuma onde a areia encontra a água
      for (const [dx, dy, fx, fy, fw, fh] of [[0, 1, 0, 7, 8, 1], [0, -1, 0, 0, 8, 1], [1, 0, 7, 0, 1, 8], [-1, 0, 0, 0, 1, 8]] as const)
        if (!beachOf(x + dx, y + dy)) px(c, X + fx, Y + fy, fw, fh, '#FFF6DA');
    } else {
      const shallow = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([dx, dy]) => beachOf(x + dx, y + dy));
      px(c, X, Y, 8, 8, shallow ? '#4FB0EA' : '#2F78D6');
      if (!shallow && hash(x, y, 31) < 0.5) px(c, X + Math.floor(hash(x, y, 32) * 8), Y + Math.floor(hash(x, y, 33) * 8), 1, 1, '#2A6CC4');
      // ondinhas: mudam de lugar entre os dois quadros
      if (hash(x, y, 40 + o.frame) < (shallow ? 0.35 : 0.18)) {
        const wx = X + 1 + Math.floor(hash(x, y, 41 + o.frame) * 4), wy = Y + 2 + Math.floor(hash(x, y, 43 + o.frame) * 4);
        px(c, wx, wy, 3, 1, shallow ? '#A8E4FF' : '#7CC6FF'); px(c, wx + 1, wy - 1, 1, 1, shallow ? '#A8E4FF' : '#7CC6FF');
      }
    }
    // barranco: abaixo da grama aparece a terra (a ilha "flutua" um pouquinho)
    if (!g && grassOf(x, y - 1)) { px(c, X, Y, 8, 3, '#9A6334'); px(c, X, Y + 2, 8, 1, '#7A4A22'); px(c, X, Y + 3, 8, 1, 'rgba(0,0,0,.15)'); }
  }

  // ---- estrada e pontes
  for (const k of road) {
    const [x, y] = k.split(',').map(Number);
    const X = x * TPX, Y = y * TPX;
    if (grassOf(x, y)) {
      px(c, X, Y, 8, 8, '#D8A15E');
      if (!isRoad(x - 1, y)) px(c, X, Y, 1, 8, '#B7803F');
      if (!isRoad(x + 1, y)) px(c, X + 7, Y, 1, 8, '#B7803F');
      if (!isRoad(x, y - 1)) px(c, X, Y, 8, 1, '#B7803F');
      if (!isRoad(x, y + 1)) px(c, X, Y + 7, 8, 1, '#B7803F');
      if (hash(x, y, 50) < 0.5) px(c, X + 2 + Math.floor(hash(x, y, 51) * 4), Y + 2 + Math.floor(hash(x, y, 52) * 4), 1, 1, '#C08A4C');
    } else {
      const vertical = isRoad(x, y - 1) || isRoad(x, y + 1);
      px(c, X, Y, 8, 8, '#B57A43');
      for (let i = 1; i < 8; i += 3) vertical ? px(c, X, Y + i, 8, 1, '#8A5A2E') : px(c, X + i, Y, 1, 8, '#8A5A2E');
      if (vertical) { px(c, X - 1, Y, 1, 8, '#6E4520'); px(c, X + 8, Y, 1, 8, '#6E4520'); }
      else { px(c, X, Y - 1, 8, 1, '#6E4520'); px(c, X, Y + 8, 8, 1, '#6E4520'); }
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
      if (g.ch === 2 && !close && h < 0.42) draws.push({ y, f: () => sprite(c, PINE, PINE_P, X, Y - 3) });
      else if (g.ch === 4 && !close && h < 0.1) draws.push({ y, f: () => sprite(c, PINE, SNOWPINE_P, X, Y - 3) });
      else if (g.ch === 4 && h < 0.2) draws.push({ y, f: () => sprite(c, ROCK, ROCK_P, X + 1, Y + 3) });
      else if ((g.ch === 1 || g.ch === 3) && !close && h < 0.1) draws.push({ y, f: () => sprite(c, TREE, TREE_P, X, Y - 3) });
      else if (g.ch === 3 && h < 0.16) draws.push({ y, f: () => sprite(c, BUSH, TREE_P, X + 1, Y + 4) });
      else if (g.ch !== 4 && h < 0.26) draws.push({ y, f: () => sprite(c, FLOWER, { p: hash(x, y, 61) < 0.5 ? '#F28FB5' : '#FFFFFF', y: '#F5C542' }, X + 2, Y + 2) });
    } else if (beachOf(x, y) && !isRoad(x, y)) {
      const h = hash(x, y, 70);
      if (h < 0.04) draws.push({ y, f: () => sprite(c, STARFISH, { o: '#E8735A' }, X + 2, Y + 2) });
      else if (h < 0.08) draws.push({ y, f: () => sprite(c, SHELL, { c: '#F3C9B5', C: '#E0A890' }, X + 3, Y + 3) });
    } else if (!beachOf(x, y) && hash(x, y, 80) < 0.008) {
      draws.push({ y, f: () => sprite(c, ROCK, ROCK_P, X + 1, Y + 3) });
    }
  }
  for (const l of LANDMARKS) {
    const X = l.x * TPX, Y = l.y * TPX;
    draws.push({
      y: l.y + l.h, f: () => {
        if (l.kind === 'home') house(c, X + 2, Y + 4, '#D97757', '#B05A3C');
        else if (l.kind === 'house') house(c, X + 2, Y + 4, hash(l.x, l.y) < 0.5 ? '#6A9BCC' : '#C46BA8', '#4F7DA8');
        else if (l.kind === 'castle') castle(c, X, Y);
        else tower(c, X, Y);
      },
    });
  }
  draws.sort((a, b) => a.y - b.y).forEach((d) => d.f());

  // ---- nuvens sobre as ilhas trancadas
  for (const isl of ISLANDS) {
    if (!o.locked.has(isl.ch)) continue;
    const puffs: [number, number, number][] = [];
    for (let yy = isl.cy - isl.ry; yy <= isl.cy + isl.ry; yy += 2.6)
      for (let xx = isl.cx - isl.rx; xx <= isl.cx + isl.rx; xx += 3.2) {
        if (((xx - isl.cx) / (isl.rx + 1.5)) ** 2 + ((yy - isl.cy) / (isl.ry + 1.5)) ** 2 > 1) continue;
        puffs.push([xx + (hash(Math.round(xx * 3), Math.round(yy * 3), 90) - 0.5) * 1.6, yy + (hash(Math.round(yy * 3), Math.round(xx * 3), 91) - 0.5) * 1.2, 2.2 + hash(Math.round(xx), Math.round(yy), 92) * 1.3]);
      }
    // sombra embaixo, depois o branco por cima
    for (const pass of [0, 1]) for (const [cx, cy, r] of puffs) {
      const R = r * TPX, CX = cx * TPX, CY = cy * TPX + (pass ? 0 : 3);
      for (let yy = Math.floor(CY - R); yy <= CY + R; yy++) {
        const half = Math.floor(Math.sqrt(Math.max(0, R * R - (yy - CY) ** 2)));
        if (half > 0) px(c, Math.floor(CX - half), yy, half * 2, 1, pass ? (yy > CY + R * 0.45 ? '#E3EBF3' : '#FFFFFF') : 'rgba(40,60,90,.25)');
      }
    }
  }
}
