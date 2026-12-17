import { Chess, type Move, type Square, type PieceSymbol, type Color } from 'chess.js';

export type { Move, Square, PieceSymbol, Color };

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const FILES = 'abcdefgh';
export const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const NAME: Record<PieceSymbol, string> = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' };
// artigo + nome ("o cavalo", "a dama")
export const ART: Record<PieceSymbol, string> = { p: 'o', n: 'o', b: 'o', r: 'a', q: 'a', k: 'o' };
export const the = (t: PieceSymbol) => `${ART[t]} ${NAME[t]}`;
export const aPiece = (t: PieceSymbol) => `${ART[t] === 'a' ? 'uma' : 'um'} ${NAME[t]}`;
export const yourPiece = (t: PieceSymbol) => `${ART[t] === 'a' ? 'sua' : 'seu'} ${NAME[t]}`;
export const hisPiece = (t: PieceSymbol) => `${ART[t] === 'a' ? 'a' : 'o'} ${NAME[t]} dele`;
/** "pelo cavalo", "pela dama" */
export const byPiece = (t: PieceSymbol) => `${ART[t] === 'a' ? 'pela' : 'pelo'} ${NAME[t]}`;

export function sqToXY(sq: string): [number, number] {
  return [FILES.indexOf(sq[0]), parseInt(sq[1], 10) - 1];
}
export function xyToSq(x: number, y: number): Square {
  return (FILES[x] + (y + 1)) as Square;
}
export const isLight = (sq: string) => { const [x, y] = sqToXY(sq); return (x + y) % 2 === 1; };

export function uciToObj(uci: string) {
  return { from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: (uci[4] as PieceSymbol | undefined) || undefined };
}
export const moveToUci = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion || '');

/** Faz um lance UCI; devolve o Move ou null se ilegal (sem lançar exceção). */
export function playUci(c: Chess, uci: string): Move | null {
  try { return c.move(uciToObj(uci)); } catch { return null; }
}

/** SAN de um lance UCI na posição (sem alterar a posição original). */
export function uciToSan(fen: string, uci: string): string {
  const c = new Chess(fen);
  const m = playUci(c, uci);
  return m ? m.san : uci;
}

/** Converte uma sequência UCI em SAN a partir de uma FEN. */
export function pvToSan(fen: string, pv: string[], max = 99): string[] {
  const c = new Chess(fen); const out: string[] = [];
  for (const u of pv.slice(0, max)) { const m = playUci(c, u); if (!m) break; out.push(m.san); }
  return out;
}

export type Notation = 'pt' | 'en' | 'fig';
const PT: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'B', N: 'C' };
const FIG_W: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
let notation: Notation = 'pt';
export const setNotation = (n: Notation) => { notation = n; };
export const getNotation = () => notation;

/** Formata SAN (inglês) para a notação escolhida: Nf3 → Cf3, e8=Q → e8=D */
export function fmt(san: string, n: Notation = notation): string {
  if (n === 'en' || !san) return san;
  const map = n === 'pt' ? PT : FIG_W;
  let s = san;
  if (/^[KQRBN]/.test(s)) s = map[s[0]] + s.slice(1);
  s = s.replace(/=([QRBN])/, (_, p) => '=' + map[p]);
  return s;
}

// ---- lances por extenso (para as falas do Clawd) ----
let words = false;
export const setWords = (b: boolean) => { words = b; };
export const getWords = () => words;

/** "cavalo para f3", "dama captura o peão em h6", "peão de e4 captura o cavalo em d5", "roque pequeno, xeque" */
export function moveWords(m: Pick<Move, 'piece' | 'from' | 'to' | 'captured' | 'promotion' | 'flags' | 'san'>): string {
  let s: string;
  if (m.flags.includes('k')) s = 'roque pequeno';
  else if (m.flags.includes('q')) s = 'roque grande';
  else if (m.flags.includes('e')) s = `peão de ${m.from} captura en passant em ${m.to}`;
  else {
    // a origem só aparece quando ajuda: capturas de peão e quando duas peças iguais podiam ir para a casa
    const ambiguous = m.piece !== 'p' && /^[KQRBN][a-h1-8]x?[a-h][1-8]/.test(m.san);
    const who = m.piece === 'p' ? (m.captured ? `peão de ${m.from}` : 'peão') : `${NAME[m.piece as PieceSymbol]}${ambiguous ? ` de ${m.from}` : ''}`;
    s = m.captured ? `${who} captura ${the(m.captured as PieceSymbol)} em ${m.to}` : `${who} para ${m.to}`;
  }
  if (m.promotion) s += ` e vira ${NAME[m.promotion as PieceSymbol]}`;
  if (m.san.endsWith('#')) s += ', xeque-mate';
  else if (m.san.includes('+')) s += ', xeque';
  return s;
}

/** Um lance nas falas do Clawd: por extenso (padrão) ou na notação escolhida. */
export const moveText = (m: Move) => (words ? moveWords(m) : fmt(m.san));

/** "12. Cf3" ou "12... Cf6" */
export function moveLabel(ply: number, san: string) {
  const n = Math.floor(ply / 2) + 1;
  return ply % 2 === 0 ? `${n}. ${fmt(san)}` : `${n}... ${fmt(san)}`;
}

export function material(c: Chess, color: Color): number {
  let m = 0;
  for (const row of c.board()) for (const p of row) if (p && p.color === color) m += VALUE[p.type];
  return m;
}
export const materialDiff = (c: Chess, color: Color) => material(c, color) - material(c, color === 'w' ? 'b' : 'w');

/** Peças capturadas (para mostrar ao lado do jogador): o que falta de cada cor. */
/** base: posição de partida (Jornada e posições especiais); sem ela, conta a partir do jogo completo */
export function capturedPieces(fen: string, base?: string) {
  const start: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const count = { w: { ...start }, b: { ...start } } as Record<Color, Record<string, number>>;
  if (base) {
    for (const col of ['w', 'b'] as Color[]) for (const t of Object.keys(start)) count[col][t] = 0;
    for (const ch of base.split(' ')[0]) if (/[pnbrqPNBRQ]/.test(ch)) count[ch === ch.toUpperCase() ? 'w' : 'b'][ch.toLowerCase()]++;
  }
  const board = fen.split(' ')[0];
  for (const ch of board) {
    if (!/[pnbrqPNBRQ]/.test(ch)) continue;
    const col: Color = ch === ch.toUpperCase() ? 'w' : 'b';
    count[col][ch.toLowerCase()]--;
  }
  // capturadas: peças de cada cor que sumiram (promoção pode deixar negativo → 0)
  const lost = (col: Color) => (['q', 'r', 'b', 'n', 'p'] as PieceSymbol[]).flatMap((t) => Array(Math.max(0, count[col][t])).fill(t) as PieceSymbol[]);
  const c = new Chess(); try { c.load(fen, { skipValidation: true }); } catch { /* */ }
  return { byWhite: lost('b'), byBlack: lost('w'), diff: material(c, 'w') - material(c, 'b') };
}

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const colorName = (c: Color) => (c === 'w' ? 'brancas' : 'pretas');

/** Carrega FEN sem validação (para exercícios sem rei). */
export function looseChess(fen: string): Chess {
  const c = new Chess();
  c.load(fen, { skipValidation: true });
  return c;
}

/** Troca a vez na FEN (usado em exercícios em que o "adversário" não joga). */
export function withTurn(fen: string, turn: Color): string {
  const p = fen.split(' ');
  p[1] = turn; p[3] = '-';
  return p.join(' ');
}

/** Quadrados atacados por uma cor (inclui casas com peças). */
export function attackedBy(c: Chess, sq: Square, color: Color): Square[] {
  try { return c.attackers(sq, color); } catch { return []; }
}

export function pieceSquares(c: Chess, color?: Color) {
  const out: { sq: Square; type: PieceSymbol; color: Color }[] = [];
  for (const row of c.board()) for (const p of row) if (p && (!color || p.color === color)) out.push({ sq: p.square, type: p.type, color: p.color });
  return out;
}

export function kingSquare(c: Chess, color: Color): Square | null {
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}

export function gameResultText(c: Chess): { result: '1-0' | '0-1' | '1/2-1/2' | '*'; reason: string } {
  if (c.isCheckmate()) return { result: c.turn() === 'w' ? '0-1' : '1-0', reason: 'xeque-mate' };
  if (c.isStalemate()) return { result: '1/2-1/2', reason: 'afogamento' };
  if (c.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'material insuficiente' };
  if (c.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'repetição tripla' };
  if (c.isDrawByFiftyMoves()) return { result: '1/2-1/2', reason: 'regra dos 50 lances' };
  return { result: '*', reason: '' };
}

export { Chess };
