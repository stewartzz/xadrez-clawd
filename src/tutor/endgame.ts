// Análise simples de finais para o tutor comentar os treinos (mate com torre/dama, oposição...).
// Tudo aqui é "visível" para o aluno: a caixa do rei, a oposição, peça solta.

import { Chess, type Color, type Square } from 'chess.js';
import { looseChess, kingSquare, sqToXY, xyToSq, other, attackedBy, pieceSquares, playUci, NAME } from '../chess/util';

/** Casas que o rei de `side` alcança andando só por casas que o adversário não ataca (a "caixa"). */
export function kingBox(fen: string, side: Color): Set<string> {
  const c = looseChess(fen);
  const k = kingSquare(c, side);
  const box = new Set<string>();
  if (!k) return box;
  // tira o rei para que as linhas da torre/dama "atravessem" a casa dele
  c.remove(k);
  const foe = other(side);
  const free = (sq: Square) => {
    // peça no caminho bloqueia (peça solta perto do rei é outro alerta: loosePiece)
    if (c.get(sq)) return false;
    return attackedBy(c, sq, foe).length === 0;
  };
  const todo = [k];
  box.add(k);
  while (todo.length) {
    const [x, y] = sqToXY(todo.pop()!);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const nx = x + dx, ny = y + dy;
      if ((!dx && !dy) || nx < 0 || nx > 7 || ny < 0 || ny > 7) continue;
      const sq = xyToSq(nx, ny);
      if (box.has(sq) || !free(sq)) continue;
      box.add(sq); todo.push(sq);
    }
  }
  return box;
}

/** Distância de rei (em lances) entre duas casas. */
export function kingDist(a: string, b: string): number {
  const [ax, ay] = sqToXY(a); const [bx, by] = sqToXY(b);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/** Reis frente a frente com uma casa entre eles (na coluna ou fileira) e o outro lado tem que jogar. */
export function hasOpposition(fen: string, me: Color): boolean {
  const c = looseChess(fen);
  const a = kingSquare(c, me), b = kingSquare(c, other(me));
  if (!a || !b || c.turn() === me) return false;
  const [ax, ay] = sqToXY(a); const [bx, by] = sqToXY(b);
  return (ax === bx && Math.abs(ay - by) === 2) || (ay === by && Math.abs(ax - bx) === 2);
}

/** Uma peça minha (não o rei) atacada e sem defesa. */
export function loosePiece(fen: string, me: Color): { sq: string; name: string } | null {
  const c = looseChess(fen);
  for (const p of pieceSquares(c, me)) {
    if (p.type === 'k') continue;
    if (attackedBy(c, p.sq, other(me)).length && !attackedBy(c, p.sq, me).length) return { sq: p.sq, name: NAME[p.type] };
  }
  return null;
}

export interface MoveNote { kind: 'good' | 'ok' | 'bad'; lines: string[] }

/** O que mudou com o lance (para o tutor dizer, sem motor). Plano de mate: a caixa do rei. */
export function mateNote(fen: string, uci: string, me: Color): MoveNote | null {
  const c = new Chess(fen);
  const mv = playUci(c, uci);
  if (!mv) return null;
  const after = c.fen();
  const foe = other(me);
  const loose = loosePiece(after, me);
  if (loose) return { kind: 'bad', lines: [`! sua *${loose.name}* em ${loose.sq} ficou sem proteção`, '// e o rei dele pode pegar ela!'] };
  const b0 = kingBox(fen, foe).size, b1 = kingBox(after, foe).size;
  const k0 = kingSquare(new Chess(fen), me)!, k1 = kingSquare(c, me)!, ek = kingSquare(c, foe)!;
  if (b1 < b0) return { kind: 'good', lines: [`+ a caixa do rei encolheu: *${b0}* → *${b1}* casas.`] };
  if (b1 > b0) return { kind: 'bad', lines: [`! a caixa do rei *aumentou*: ${b0} → ${b1} casas.`, '// a torre/dama precisa cortar mais perto dele.'] };
  if (mv.piece === 'k') {
    const d0 = kingDist(k0, ek), d1 = kingDist(k1, ek);
    if (d1 < d0) return { kind: 'good', lines: [`+ seu rei chegou mais perto (caixa: ${b1} casas).`, '// ele precisa ajudar a empurrar.'] };
    if (d1 > d0) return { kind: 'ok', lines: ['// seu rei se afastou do rei dele.', '// lembre: o rei tem que ir *até* o rei dele.'] };
  }
  if (mv.san.includes('+')) return { kind: 'ok', lines: [`// xeque, mas a caixa continua com ${b1} casas.`, '// xeque só ajuda se encolher a caixa.'] };
  return { kind: 'ok', lines: [`// a caixa continua com ${b1} casas.`] };
}

/** Por que o lance sugerido é bom (para a dica). */
export function hintReason(fen: string, uci: string, me: Color, goal: 'mate' | 'promote' | 'draw'): string[] {
  const c = new Chess(fen);
  const mv = playUci(c, uci);
  if (!mv) return [];
  if (c.isCheckmate()) return ['// é xeque-mate!'];
  const after = c.fen();
  const foe = other(me);
  if (goal === 'mate') {
    const b0 = kingBox(fen, foe).size, b1 = kingBox(after, foe).size;
    if (b1 < b0) return [`// a caixa do rei encolhe de ${b0} para ${b1} casas.`];
    if (mv.piece === 'k') return [`// seu rei se aproxima do dele (caixa: ${b1} casas).`, '// a torre sozinha não consegue: o rei ajuda.'];
    if (mv.san.includes('+')) return ['// xeque: empurra o rei dele para a borda.'];
    return ['// *lance de espera*: a caixa não muda, mas o', '// rei dele é obrigado a se mexer e ceder espaço.'];
  }
  if (hasOpposition(after, me)) return ['// você fica com a *oposição*: o rei dele tem', '// que ceder caminho.'];
  if (mv.piece === 'p') return [mv.promotion ? '// promove!' : '// o peão avança com o caminho seguro.'];
  if (mv.piece === 'k') return ['// o rei vai para a frente / para o lado certo.'];
  if (mv.piece === 'r' && mv.san.includes('+')) return ['// xeque: tira o rei dele do lugar.'];
  if (mv.piece === 'r') return ['// a torre vai para a fileira/coluna certa.'];
  return [];
}
