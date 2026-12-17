// Mundo da Jornada: quatro ilhas (uma por capítulo) ligadas por estradas e pontes, num grid de tiles.
// Aqui fica só a geometria (ilhas, estrada, posições das fases e projeção do clique na estrada);
// o desenho em pixel art está em ui/worldmap.ts.
import { STAGES } from './journey';

export const WW = 40, WH = 60; // tamanho do mundo em tiles

export interface Island { ch: number; cx: number; cy: number; rx: number; ry: number; seed: number }
export const ISLANDS: Island[] = [
  { ch: 1, cx: 21, cy: 51, rx: 15, ry: 6.5, seed: 1.3 },
  { ch: 2, cx: 12, cy: 35, rx: 9.5, ry: 6, seed: 4.1 },
  { ch: 3, cx: 25, cy: 21, rx: 11, ry: 6, seed: 2.2 },
  { ch: 4, cx: 14, cy: 8, rx: 10, ry: 4.5, seed: 5.7 },
];

/** Onde fica cada fase (tile). */
export const STAGE_AT: Record<string, [number, number]> = {
  '1-1': [13, 53], '1-2': [18, 55], '1-3': [24, 55], '1-4': [30, 54], '1-5': [33, 50], '1-6': [25, 48],
  '2-1': [14, 39], '2-2': [8, 38], '2-3': [5, 34], '2-4': [9, 31], '2-5': [15, 33], '2-6': [18, 32],
  '3-1': [19, 23], '3-2': [24, 24], '3-3': [30, 23], '3-4': [33, 19], '3-5': [27, 18], '3-6': [20, 18],
  '4-1': [17, 10], '4-2': [11, 10], '4-3': [6, 8], '4-4': [9, 6], '4-5': [15, 5], '4-6': [21, 7],
};
export const START_AT: [number, number] = [9, 52];
/** Pontos extras da estrada (pontes entre as ilhas), depois da fase indicada. */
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
export interface Route { pts: [number, number][]; cum: number[]; stageT: Record<string, number>; len: number }

function lPath(a: [number, number], b: [number, number]): [number, number][] {
  if (a[0] === b[0] || a[1] === b[1]) return [b];
  const onLand = (p: [number, number], q: [number, number]) => {
    const n = Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(p[0] + ((q[0] - p[0]) * i) / n), y = Math.round(p[1] + ((q[1] - p[1]) * i) / n);
      if (!islandAt(x, y)) return false;
    }
    return true;
  };
  const c1: [number, number] = [b[0], a[1]], c2: [number, number] = [a[0], b[1]];
  return onLand(a, c1) && onLand(c1, b) ? [c1, b] : onLand(a, c2) && onLand(c2, b) ? [c2, b] : [c1, b];
}

export function buildRoute(): Route {
  const pts: [number, number][] = [START_AT];
  const stageIdx: Record<string, number> = {};
  for (const st of STAGES) {
    const p = STAGE_AT[st.id];
    pts.push(...lPath(pts[pts.length - 1], p));
    stageIdx[st.id] = pts.length - 1;
    for (const v of VIA[st.id] ?? []) pts.push(...lPath(pts[pts.length - 1], v));
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const stageT = Object.fromEntries(Object.entries(stageIdx).map(([id, i]) => [id, cum[i]]));
  return { pts, cum, stageT, len: cum[cum.length - 1] };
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

/** Projeta um ponto (tile) no trecho [0, maxT] da estrada: devolve a distância t mais próxima. */
export function projectOnRoute(r: Route, x: number, y: number, maxT = r.len): number {
  let best = 0, bestD = Infinity;
  for (let i = 1; i < r.pts.length; i++) {
    if (r.cum[i - 1] > maxT) break;
    const a = r.pts[i - 1], b = r.pts[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
    let k = ((x - a[0]) * dx + (y - a[1]) * dy) / L2;
    k = Math.max(0, Math.min(1, k));
    const t = Math.min(maxT, r.cum[i - 1] + k * Math.sqrt(L2));
    const [px, py] = pointAt(r, t);
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bestD) { bestD = d; best = t; }
  }
  return best;
}

/** Tiles por onde passa a estrada (para desenhar a terra batida e as pontes). */
export function roadTiles(r: Route): Set<string> {
  const out = new Set<string>();
  for (let i = 1; i < r.pts.length; i++) {
    const [ax, ay] = r.pts[i - 1], [bx, by] = r.pts[i];
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let k = 0; k <= n; k++) out.add(`${Math.round(ax + ((bx - ax) * k) / (n || 1))},${Math.round(ay + ((by - ay) * k) / (n || 1))}`);
  }
  return out;
}
