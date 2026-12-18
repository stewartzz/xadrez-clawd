// Mundo da Jornada: quatro ilhas (uma por capítulo) ligadas por estradas e pontes, num grid de tiles.
// Aqui fica só a geometria (ilhas, estrada, posições das fases, onde dá para andar e o caminho até o
// ponto tocado); o desenho em pixel art está em ui/worldmap.ts.
import { STAGES } from './journey';

export const WW = 40, WH = 60; // tamanho do mundo em tiles

export interface Island { ch: number; cx: number; cy: number; rx: number; ry: number; seed: number }
export const ISLANDS: Island[] = [
  { ch: 1, cx: 21, cy: 51, rx: 15, ry: 6.5, seed: 1.3 },
  { ch: 2, cx: 12, cy: 35, rx: 9.5, ry: 6, seed: 4.1 },
  { ch: 3, cx: 25, cy: 21, rx: 11, ry: 6, seed: 2.2 },
  { ch: 4, cx: 16, cy: 6.8, rx: 12.5, ry: 5.6, seed: 5.7 },
];

/** Onde fica cada fase (tile). */
export const STAGE_AT: Record<string, [number, number]> = {
  '1-1': [13, 53], '1-2': [18, 55], '1-3': [24, 55], '1-4': [30, 54], '1-5': [33, 50], '1-6': [25, 48],
  '2-1': [14, 39], '2-2': [8, 38], '2-3': [5, 34], '2-4': [9, 31], '2-5': [15, 33], '2-6': [18, 32],
  '3-1': [19, 23], '3-2': [24, 24], '3-3': [30, 23], '3-4': [33, 19], '3-5': [27, 18], '3-6': [20, 18],
  '4-1': [17, 10], '4-2': [11, 10], '4-3': [6, 8], '4-4': [9, 5], '4-5': [15, 4], '4-6': [22, 8],
};
export const START_AT: [number, number] = [9, 52];
/** Pontos extras da estrada (pontes entre as ilhas), depois da fase indicada. */
/** Construções em cima das ilhas (em tiles); o Clawd não passa por dentro delas. */
export const LANDMARKS: { kind: 'home' | 'house' | 'castle' | 'fortress'; x: number; y: number; w: number; h: number }[] = [
  { kind: 'home', x: 7, y: 50, w: 2, h: 2 },
  { kind: 'house', x: 19, y: 50, w: 2, h: 2 },
  { kind: 'house', x: 27, y: 45, w: 2, h: 2 },
  { kind: 'castle', x: 24, y: 15, w: 3, h: 3 },
  { kind: 'fortress', x: 20, y: 2, w: 4, h: 4 },
];
const VIA: Record<string, [number, number][]> = {
  '1-6': [[14, 48], [14, 44]],
  '2-6': [[17, 32]],
  '3-6': [[17, 18]],
};

const shapeR = (isl: Island, x: number, y: number) => {
  const a = Math.atan2((y - isl.cy) / isl.ry, (x - isl.cx) / isl.rx);
  const wob = 1 + 0.07 * Math.sin(3 * a + isl.seed) + 0.05 * Math.sin(7 * a + isl.seed * 2.3) + 0.03 * Math.sin(11 * a + isl.seed * 4.1);
  return { d: Math.hypot((x - isl.cx) / isl.rx, (y - isl.cy) / isl.ry), wob };
};
/** Ilha (capítulo) do tile: grama; `beach`: inclui a faixa de areia em volta. */
export function islandAt(x: number, y: number, beach = false): Island | null {
  for (const isl of ISLANDS) {
    const { d, wob } = shapeR(isl, x + 0.5, y + 0.5);
    if (d <= wob * (beach ? 1 + 1.1 / Math.min(isl.rx, isl.ry) : 1)) return isl;
  }
  return null;
}

// ---------------- estrada
export interface Route { pts: [number, number][]; cum: number[]; stageT: Record<string, number>; len: number; /** capítulo para onde leva o trecho que termina no ponto i */ segCh: number[] }

function lPath(a: [number, number], b: [number, number]): [number, number][] {
  if (a[0] === b[0] || a[1] === b[1]) return [b];
  const onLand = (p: [number, number], q: [number, number]) => {
    const n = Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(p[0] + ((q[0] - p[0]) * i) / n), y = Math.round(p[1] + ((q[1] - p[1]) * i) / n);
      if (!islandAt(x, y) || LANDMARKS.some((l) => x >= l.x && x < l.x + l.w && y >= l.y && y < l.y + l.h)) return false;
    }
    return true;
  };
  const c1: [number, number] = [b[0], a[1]], c2: [number, number] = [a[0], b[1]];
  return onLand(a, c1) && onLand(c1, b) ? [c1, b] : onLand(a, c2) && onLand(c2, b) ? [c2, b] : [c1, b];
}

export function buildRoute(): Route {
  const pts: [number, number][] = [START_AT];
  const segCh = [1];
  const stageIdx: Record<string, number> = {};
  const add = (q: [number, number][], ch: number) => { for (const p of q) { pts.push(p); segCh.push(ch); } };
  for (const st of STAGES) {
    const p = STAGE_AT[st.id];
    add(lPath(pts[pts.length - 1], p), st.ch);
    stageIdx[st.id] = pts.length - 1;
    for (const v of VIA[st.id] ?? []) add(lPath(pts[pts.length - 1], v), st.ch + 1);
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const stageT = Object.fromEntries(Object.entries(stageIdx).map(([id, i]) => [id, cum[i]]));
  return { pts, cum, stageT, len: cum[cum.length - 1], segCh };
}
export const ROUTE = buildRoute();

/** Ponto da estrada a uma distância t do começo (em tiles). */
export function pointAt(r: Route, t: number): [number, number] {
  t = Math.max(0, Math.min(r.len, t));
  let i = 1;
  while (i < r.cum.length - 1 && r.cum[i] < t) i++;
  const a = r.pts[i - 1], b = r.pts[i];
  const seg = r.cum[i] - r.cum[i - 1] || 1;
  const k = (t - r.cum[i - 1]) / seg;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

/** Tiles por onde passa a estrada (para desenhar a terra batida e as pontes), com o capítulo para onde levam. */
export function roadTiles(r: Route): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 1; i < r.pts.length; i++) {
    const [ax, ay] = r.pts[i - 1], [bx, by] = r.pts[i];
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let k = 0; k <= n; k++) {
      const key = `${Math.round(ax + ((bx - ax) * k) / (n || 1))},${Math.round(ay + ((by - ay) * k) / (n || 1))}`;
      if (!out.has(key)) out.set(key, r.segCh[i]);
    }
  }
  return out;
}

// ---------------- andar livre pelo mapa
/** Grade de onde dá para pisar: grama e areia das ilhas liberadas, e as pontes que levam até elas. */
export interface Walk { ok: Uint8Array; at: (x: number, y: number) => boolean }
export function walkGrid(unlocked: Set<number>): Walk {
  const ok = new Uint8Array(WW * WH);
  const road = roadTiles(ROUTE);
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const isl = islandAt(x, y, true);
    const r = road.get(`${x},${y}`);
    if ((isl && unlocked.has(isl.ch)) || (r !== undefined && !isl && unlocked.has(r))) ok[y * WW + x] = 1;
  }
  for (const l of LANDMARKS) for (let y = l.y; y < l.y + l.h; y++) for (let x = l.x; x < l.x + l.w; x++) if (x >= 0 && y >= 0 && x < WW && y < WH) ok[y * WW + x] = 0;
  const at = (x: number, y: number) => {
    const tx = Math.round(x), ty = Math.round(y);
    return tx >= 0 && ty >= 0 && tx < WW && ty < WH && ok[ty * WW + tx] === 1;
  };
  return { ok, at };
}

/** Dá para ir de a até b em linha reta sem sair do chão? */
export function clearLine(w: Walk, a: [number, number], b: [number, number]) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4);
  for (let i = 0; i <= n; i++) if (!w.at(a[0] + ((b[0] - a[0]) * i) / (n || 1), a[1] + ((b[1] - a[1]) * i) / (n || 1))) return false;
  return true;
}

/**
 * Caminho do ponto `from` até perto de `to` (em tiles), andando só por onde pode.
 * Se `to` cair na água ou numa ilha trancada, vai até o ponto alcançável mais perto dele.
 * Devolve os pontos de passagem (sem o de partida), já com as curvas desnecessárias cortadas.
 */
export function findPath(w: Walk, from: [number, number], to: [number, number]): [number, number][] {
  const idx = (x: number, y: number) => y * WW + x;
  const sx = Math.round(from[0]), sy = Math.round(from[1]);
  const start = idx(sx, sy);
  // busca em largura (com diagonais) a partir de onde o Clawd está
  const prev = new Int32Array(WW * WH).fill(-2);
  const dist = new Float32Array(WW * WH).fill(Infinity);
  const queue: number[] = [start];
  prev[start] = -1; dist[start] = 0;
  // Dijkstra simples com fila ordenada por custo (grade pequena: 2400 casas)
  const open = new Set<number>([start]);
  let best = start, bestD = Math.hypot(sx - to[0], sy - to[1]);
  while (open.size) {
    let cur = -1, cd = Infinity;
    for (const c of open) if (dist[c] < cd) { cd = dist[c]; cur = c; }
    open.delete(cur);
    const cx = cur % WW, cy = (cur - cx) / WW;
    const d = Math.hypot(cx - to[0], cy - to[1]);
    if (d < bestD) { bestD = d; best = cur; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= WW || ny >= WH || !w.ok[idx(nx, ny)]) continue;
      if (dx && dy && (!w.ok[idx(cx + dx, cy)] || !w.ok[idx(cx, cy + dy)])) continue; // não corta quina
      const nd = cd + (dx && dy ? Math.SQRT2 : 1);
      const n = idx(nx, ny);
      if (nd < dist[n]) { dist[n] = nd; prev[n] = cur; open.add(n); }
    }
  }
  void queue;
  const tiles: [number, number][] = [];
  for (let c = best; c !== -1 && c !== start; c = prev[c]) tiles.unshift([c % WW, Math.floor(c / WW)]);
  // ponto final: o lugar exato do toque, se der para pisar e for na mesma casa
  const goal: [number, number] = w.at(to[0], to[1]) && Math.round(to[0]) === best % WW && Math.round(to[1]) === Math.floor(best / WW) ? [to[0], to[1]] : [best % WW, Math.floor(best / WW)];
  if (tiles.length) tiles[tiles.length - 1] = goal; else if (Math.hypot(goal[0] - from[0], goal[1] - from[1]) > 0.01) tiles.push(goal);
  // corta caminho: pula pontos quando dá para ir reto
  const out: [number, number][] = [];
  let a: [number, number] = from, i = 0;
  while (i < tiles.length) {
    let j = tiles.length - 1;
    while (j > i && !clearLine(w, a, tiles[j])) j--;
    out.push(tiles[j]); a = tiles[j]; i = j + 1;
  }
  return out;
}
