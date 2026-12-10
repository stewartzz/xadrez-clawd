import { Chess } from 'chess.js';
import { tutorEngine, lineScore } from '../engine/engine';
import { classify, moveAccuracy, type Cls, type PosEval } from './explain';
import { playUci, START_FEN } from '../chess/util';
import { bookDepth, openingName } from '../data/openings';
import type { ReviewCache } from '../store';

export interface MoveReview {
  ply: number; uci: string; san: string; color: 'w' | 'b';
  fenBefore: string; fenAfter: string;
  cls: Cls; drop: number; acc: number;
  before: PosEval; after: PosEval;
}
export interface GameReview {
  moves: MoveReview[];
  accuracy: { w: number; b: number };
  counts: { w: Record<Cls, number>; b: Record<Cls, number> };
  /** avaliação (centipeões, ponto de vista das brancas) de cada posição — para o gráfico */
  curve: number[];
  opening: string | null;
  cache: ReviewCache;
}

const EMPTY_COUNTS = (): Record<Cls, number> => ({ brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, book: 0, inaccuracy: 0, mistake: 0, blunder: 0, miss: 0, forced: 0 });

function terminalEval(c: Chess): PosEval | null {
  if (c.isCheckmate()) return { cp: null, mate: 0, best: null, pv: [] };
  if (c.isDraw() || c.isStalemate()) return { cp: 0, mate: null, best: null, pv: [] };
  return null;
}

/** Converte avaliação do ponto de vista de quem joga para as brancas (e vice-versa). */
const flip = (e: { cp: number | null; mate: number | null }, turn: 'w' | 'b') => ({ cp: e.cp == null ? null : turn === 'w' ? e.cp : -e.cp, mate: e.mate == null ? null : turn === 'w' ? e.mate : -e.mate });

export async function reviewGame(startFen: string, moves: string[], opts: { depth?: number; onProgress?: (done: number, total: number) => void; cache?: ReviewCache; tag?: string } = {}): Promise<GameReview | null> {
  const depth = opts.depth ?? 12;
  const fens: string[] = [startFen || START_FEN];
  const sans: string[] = [];
  const c = new Chess(startFen || START_FEN);
  for (const u of moves) { const m = playUci(c, u); if (!m) break; sans.push(m.san); fens.push(c.fen()); }
  const eng = tutorEngine();
  const evals: PosEval[] = [];
  const cacheOk = opts.cache && opts.cache.evals.length === fens.length && opts.cache.depth >= depth;
  for (let i = 0; i < fens.length; i++) {
    const turn = fens[i].split(' ')[1] as 'w' | 'b';
    if (cacheOk) {
      const e = opts.cache!.evals[i];
      const s = flip(e, turn);
      evals.push({ cp: s.cp, mate: s.mate, best: e.best, pv: e.pv, second: (e as any).second ?? null });
      continue;
    }
    const pos = new Chess(fens[i]);
    const t = terminalEval(pos);
    if (t) { evals.push(t); opts.onProgress?.(i + 1, fens.length); continue; }
    const r = await eng.search(fens[i], { depth, multipv: 2 }, opts.tag ?? 'review');
    if (r.cancelled) return null;
    const l1 = r.lines[0]; const l2 = r.lines[1];
    evals.push({ cp: l1?.cp ?? 0, mate: l1?.mate ?? null, best: r.best, pv: l1?.pv ?? [], second: l2 ? { cp: l2.cp, mate: l2.mate, pv: l2.pv } : null });
    opts.onProgress?.(i + 1, fens.length);
  }

  const book = bookDepth(sans);
  const out: MoveReview[] = [];
  const counts = { w: EMPTY_COUNTS(), b: EMPTY_COUNTS() };
  const accs = { w: [] as number[], b: [] as number[] };
  for (let i = 0; i < sans.length; i++) {
    const before = evals[i]; const after = evals[i + 1];
    const color = fens[i].split(' ')[1] as 'w' | 'b';
    const legal = new Chess(fens[i]).moves().length;
    const r = classify(fens[i], moves[i], before, after, { book: i < book && i < 24, legal });
    let cls = r.cls;
    const prev = out[i - 1];
    if (prev && (prev.cls === 'mistake' || prev.cls === 'blunder') && (cls === 'inaccuracy' || cls === 'mistake') && r.wpBefore > 60) cls = 'miss';
    const acc = cls === 'book' || cls === 'forced' ? 100 : moveAccuracy(r.drop);
    out.push({ ply: i, uci: moves[i], san: sans[i], color, fenBefore: fens[i], fenAfter: fens[i + 1], cls, drop: r.drop, acc, before, after });
    counts[color][cls]++;
    accs[color].push(acc);
  }
  const mean = (a: number[]) => {
    if (!a.length) return 0;
    const arith = a.reduce((x, y) => x + y, 0) / a.length;
    const harm = a.length / a.reduce((x, y) => x + 1 / Math.max(1, y), 0);
    return Math.round(((arith + harm) / 2) * 10) / 10;
  };
  const curve = evals.map((e, i) => {
    const turn = fens[i].split(' ')[1] as 'w' | 'b';
    const s = lineScore(e);
    return turn === 'w' ? s : -s;
  });
  const cache: ReviewCache = {
    depth,
    evals: evals.map((e, i) => {
      const turn = fens[i].split(' ')[1] as 'w' | 'b';
      const s = flip(e, turn);
      return { cp: s.cp, mate: s.mate, best: e.best, pv: e.pv.slice(0, 8), second: e.second ? { cp: e.second.cp, mate: e.second.mate, pv: e.second.pv.slice(0, 4) } : null } as any;
    }),
  };
  return { moves: out, accuracy: { w: mean(accs.w), b: mean(accs.b) }, counts, curve, opening: openingName(sans), cache };
}
