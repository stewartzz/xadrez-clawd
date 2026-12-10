// Detecção de motivos táticos sem motor: SEE, peças penduradas, garfos, cravadas, espetos...
import { Chess, type Square, type PieceSymbol, type Color, type Move } from 'chess.js';
import { VALUE, other, playUci, materialDiff, sqToXY, xyToSq, FILES } from '../chess/util';

const PV = (t: PieceSymbol) => (t === 'k' ? 100 : VALUE[t]);

/** Troca estática na casa `sq`, começando por quem tem a vez. Retorna o ganho (≥0 se vale capturar). */
export function see(fen: string, sq: Square): number {
  let c: Chess;
  try { c = new Chess(fen); } catch { return 0; }
  const target = c.get(sq);
  if (!target) return 0;
  const vals: number[] = [];
  let onSquare = target.type;
  for (let i = 0; i < 12; i++) {
    let caps: Move[];
    try { caps = c.moves({ verbose: true }).filter((m) => m.to === sq && m.captured); } catch { break; }
    if (!caps.length) break;
    caps.sort((a, b) => PV(a.piece) - PV(b.piece));
    const m = caps[0];
    vals.push(PV(onSquare));
    c.move(m);
    onSquare = m.promotion ?? m.piece;
  }
  if (!vals.length) return 0;
  const gain: number[] = [vals[0]];
  for (let i = 1; i < vals.length; i++) gain[i] = vals[i] - gain[i - 1];
  for (let i = gain.length - 1; i > 0; i--) gain[i - 1] = -Math.max(-gain[i - 1], gain[i]);
  return gain[0];
}

/** FEN com a vez passada para o outro lado (lance nulo). null se o lado da vez está em xeque. */
export function nullMoveFen(fen: string): string | null {
  try {
    const c = new Chess(fen);
    if (c.inCheck()) return null;
    const p = fen.split(' ');
    p[1] = p[1] === 'w' ? 'b' : 'w';
    p[3] = '-';
    const f = p.join(' ');
    new Chess(f); // valida (o rei do outro lado não pode estar em xeque)
    return f;
  } catch { return null; }
}

export interface Hanging { sq: Square; type: PieceSymbol; color: Color; loss: number }

/** Peças de `color` que o adversário ganharia capturando agora (considerando trocas). */
export function hangingPieces(fen: string, color: Color): Hanging[] {
  let f = fen;
  if (fen.split(' ')[1] === color) { const n = nullMoveFen(fen); if (!n) return []; f = n; }
  let c: Chess;
  try { c = new Chess(f); } catch { return []; }
  const out: Hanging[] = [];
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== color || p.type === 'k') continue;
    const s = see(f, p.square);
    if (s > 0) out.push({ sq: p.square, type: p.type, color, loss: s });
  }
  return out.sort((a, b) => b.loss - a.loss);
}

/** Casas atacadas pela peça em `sq` (pseudo-legal; ignora cravadas). */
export function attacksFrom(c: Chess, sq: Square): Square[] {
  const p = c.get(sq);
  if (!p) return [];
  const out: Square[] = [];
  const [x, y] = sqToXY(sq);
  const add = (nx: number, ny: number) => { if (nx >= 0 && nx < 8 && ny >= 0 && ny < 8) out.push(xyToSq(nx, ny)); };
  const ray = (dx: number, dy: number) => {
    let nx = x + dx, ny = y + dy;
    while (nx >= 0 && nx < 8 && ny >= 0 && ny < 8) { const s = xyToSq(nx, ny); out.push(s); if (c.get(s)) break; nx += dx; ny += dy; }
  };
  switch (p.type) {
    case 'p': { const d = p.color === 'w' ? 1 : -1; add(x - 1, y + d); add(x + 1, y + d); break; }
    case 'n': for (const [dx, dy] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) add(x + dx, y + dy); break;
    case 'k': for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) add(x + dx, y + dy); break;
    case 'b': ray(1, 1); ray(1, -1); ray(-1, 1); ray(-1, -1); break;
    case 'r': ray(1, 0); ray(-1, 0); ray(0, 1); ray(0, -1); break;
    case 'q': ray(1, 1); ray(1, -1); ray(-1, 1); ray(-1, -1); ray(1, 0); ray(-1, 0); ray(0, 1); ray(0, -1); break;
  }
  return out;
}

export interface Target { sq: Square; type: PieceSymbol }

/** Alvos "de verdade" atacados pela peça em sq: rei, peça mais valiosa ou peça sem defesa suficiente. */
export function realTargets(fen: string, sq: Square): Target[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const me = c.get(sq);
  if (!me) return [];
  const out: Target[] = [];
  for (const t of attacksFrom(c, sq)) {
    const p = c.get(t);
    if (!p || p.color === me.color) continue;
    if (p.type === 'k') { out.push({ sq: t, type: 'k' }); continue; }
    const defended = c.attackers(t, p.color).length > 0;
    if (VALUE[p.type] > VALUE[me.type] || !defended) out.push({ sq: t, type: p.type });
  }
  return out;
}

export interface LineHit { kind: 'pin' | 'skewer'; front: Target; back: Target; absolute: boolean }

/** Cravadas e espetos criados pela peça de longo alcance em sq. */
export function lineTactics(fen: string, sq: Square): LineHit[] {
  let c: Chess;
  try { c = new Chess(fen); } catch { return []; }
  const me = c.get(sq);
  if (!me || !'brq'.includes(me.type)) return [];
  const dirs: [number, number][] = [];
  if (me.type !== 'r') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  if (me.type !== 'b') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  const [x, y] = sqToXY(sq);
  const out: LineHit[] = [];
  for (const [dx, dy] of dirs) {
    const found: { sq: Square; type: PieceSymbol; color: Color }[] = [];
    let nx = x + dx, ny = y + dy;
    while (nx >= 0 && nx < 8 && ny >= 0 && ny < 8 && found.length < 2) {
      const s = xyToSq(nx, ny); const p = c.get(s);
      if (p) found.push({ sq: s, type: p.type, color: p.color });
      nx += dx; ny += dy;
    }
    if (found.length < 2 || found[0].color === me.color || found[1].color === me.color) continue;
    const [a, b] = found;
    const va = PV(a.type), vb = PV(b.type);
    if (vb > va && vb > VALUE[me.type] - 0.5 && a.type !== 'p' || b.type === 'k') {
      out.push({ kind: 'pin', front: { sq: a.sq, type: a.type }, back: { sq: b.sq, type: b.type }, absolute: b.type === 'k' });
    } else if (va > vb && (a.type === 'k' || va > VALUE[me.type])) {
      const defended = c.attackers(b.sq, b.color).length > 0;
      if (!defended || VALUE[b.type] >= VALUE[me.type]) out.push({ kind: 'skewer', front: { sq: a.sq, type: a.type }, back: { sq: b.sq, type: b.type }, absolute: a.type === 'k' });
    }
  }
  return out;
}

/** Material (ponto de vista de `color`) ao fim de uma linha, parando num momento "calmo". */
export function lineMaterial(fen: string, line: string[], color: Color, maxPlies = 10): { delta: number; lost: PieceSymbol[]; won: PieceSymbol[] } {
  let c: Chess;
  try { c = new Chess(fen); } catch { return { delta: 0, lost: [], won: [] }; }
  const base = materialDiff(c, color);
  const diffs: number[] = [base];
  const caps: boolean[] = [];
  const lost: PieceSymbol[][] = [[]]; const won: PieceSymbol[][] = [[]];
  for (const u of line.slice(0, maxPlies)) {
    const m = playUci(c, u);
    if (!m) break;
    caps.push(!!m.captured || !!m.promotion);
    diffs.push(materialDiff(c, color));
    const l = [...lost[lost.length - 1]]; const w = [...won[won.length - 1]];
    if (m.captured) (m.color === color ? w : l).push(m.captured);
    lost.push(l); won.push(w);
  }
  // índice calmo: depois de pelo menos 2 lances, quando o próximo lance não é captura
  let idx = diffs.length - 1;
  for (let i = Math.min(2, diffs.length - 1); i < diffs.length; i++) {
    if (i >= caps.length || !caps[i]) { idx = i; break; }
  }
  return { delta: diffs[idx] - base, lost: lost[idx], won: won[idx] };
}

export interface MoveFacts {
  san: string;
  piece: PieceSymbol;
  color: Color;
  from: Square;
  to: Square;
  captured?: PieceSymbol;
  capturedFree?: boolean; // capturou peça sem defesa / ganho na troca
  check: boolean;
  mate: boolean;
  castle?: 'k' | 'q';
  promotion?: PieceSymbol;
  fork: Target[]; // alvos atacados ao mesmo tempo (≥2)
  threats: Target[]; // alvos atacados
  lines: LineHit[];
  discovered: Target[]; // ataques descobertos (por outra peça)
  hangsSelf: number; // quanto a peça movida fica pendurada (SEE do adversário)
  newlyHanging: Hanging[]; // outras peças que ficaram penduradas
  develops: boolean;
  center: boolean;
}

/** Fatos sobre um lance (sem motor). */
export function moveFacts(fen: string, uci: string): MoveFacts | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const before = hangingPieces(fen, c.turn());
  const m = playUci(c, uci);
  if (!m) return null;
  const after = c.fen();
  const facts: MoveFacts = {
    san: m.san, piece: m.piece, color: m.color, from: m.from, to: m.to, captured: m.captured,
    check: c.inCheck(), mate: c.isCheckmate(), promotion: m.promotion,
    castle: m.isKingsideCastle() ? 'k' : m.isQueensideCastle() ? 'q' : undefined,
    fork: [], threats: [], lines: [], discovered: [], hangsSelf: 0, newlyHanging: [], develops: false, center: false,
  };
  if (m.captured) facts.capturedFree = see(fen, m.to) > 0;
  // o que a peça movida ataca agora (na posição depois do lance, com a vez do adversário)
  const nf = nullMoveFen(after) ?? after;
  const targets = realTargets(nf, m.to);
  facts.threats = targets;
  if (targets.length >= 2 && m.piece !== 'k') facts.fork = targets;
  facts.lines = lineTactics(nf, m.to);
  // ataques descobertos: outras peças nossas que agora atacam alvos que antes não atacavam
  const cb = new Chess(fen);
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== m.color || p.square === m.to || !'brq'.includes(p.type)) continue;
    const beforeAtt = new Set(attacksFrom(cb, p.square));
    for (const t of realTargets(nf, p.square)) if (!beforeAtt.has(t.sq)) facts.discovered.push(t);
  }
  // a peça movida fica pendurada?
  facts.hangsSelf = Math.max(0, see(after, m.to));
  // outras peças que ficaram penduradas por causa do lance
  const nowHanging = hangingPieces(after, m.color);
  facts.newlyHanging = nowHanging.filter((h) => h.sq !== m.to && !before.some((b) => b.sq === h.sq));
  const home = m.color === 'w' ? '1' : '8';
  facts.develops = (m.piece === 'n' || m.piece === 'b') && m.from[1] === home;
  facts.center = ['d4', 'e4', 'd5', 'e5'].includes(m.to) && m.piece === 'p';
  return facts;
}

export const squareName = (sq: string) => sq;
export const fileOf = (sq: string) => FILES.indexOf(sq[0]);
export { other };
