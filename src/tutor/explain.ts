// O Clawd explica lances em português, no estilo "código".
import { Chess, type PieceSymbol, type Color } from 'chess.js';
import { fmt, playUci, the, yourPiece, hisPiece, byPiece, NAME, VALUE, uciToObj, moveText, getWords } from '../chess/util';
import { lineScore, winPct } from '../engine/engine';
import { moveFacts, lineMaterial, hangingPieces, see, type MoveFacts, type Target } from './tactics';
import type { Arrow } from '../ui/Board';

export interface PosEval { cp: number | null; mate: number | null; best: string | null; pv: string[]; second?: { cp: number | null; mate: number | null; pv: string[] } | null }

export type Cls = 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book' | 'inaccuracy' | 'mistake' | 'blunder' | 'miss' | 'forced';

export const CLS_INFO: Record<Cls, { name: string; sym: string; mood: 'cheer' | 'happy' | 'idle' | 'think' | 'shock' | 'sad' }> = {
  brilliant: { name: 'Brilhante', sym: '!!', mood: 'cheer' },
  great: { name: 'Ótimo', sym: '!', mood: 'cheer' },
  best: { name: 'Melhor', sym: '★', mood: 'happy' },
  excellent: { name: 'Excelente', sym: '✓', mood: 'happy' },
  good: { name: 'Bom', sym: '·', mood: 'idle' },
  book: { name: 'Teoria', sym: 'T', mood: 'idle' },
  inaccuracy: { name: 'Imprecisão', sym: '?!', mood: 'think' },
  mistake: { name: 'Erro', sym: '?', mood: 'sad' },
  blunder: { name: 'Capivarada', sym: '??', mood: 'shock' },
  miss: { name: 'Chance perdida', sym: '✗', mood: 'sad' },
  forced: { name: 'Forçado', sym: '□', mood: 'idle' },
};

/** "{Cf3}" — lance formatado para o balão. */
export function mv(fen: string, uci: string | null | undefined): string {
  if (!uci) return '{?}';
  try { const c = new Chess(fen); const m = playUci(c, uci); return m ? `{${moveText(m)}}` : `{${uci}}`; } catch { return `{${uci}}`; }
}
/** Sequência de lances. Por extenso, mostra no máximo 3 (fica comprido) separados por setas. */
export function pvText(fen: string, pv: string[], n = 5): string {
  const c = new Chess(fen); const out: string[] = [];
  const w = getWords();
  for (const u of pv.slice(0, w ? Math.min(n, 3) : n)) { const m = playUci(c, u); if (!m) break; out.push(moveText(m)); }
  if (!out.length) return '';
  return w ? out.map((x) => `{${x}}`).join(' → ') : `{${out.join(' ')}}`;
}

export const scoreOf = (e: Pick<PosEval, 'cp' | 'mate'> | null | undefined) => lineScore(e as any);

/** Texto curto da avaliação do ponto de vista de quem joga. */
export function evalWords(score: number): string {
  if (score > 50000) return 'mate forçado a seu favor';
  if (score < -50000) return 'mate forçado contra você';
  const a = Math.abs(score);
  const side = score > 0 ? 'você' : 'o adversário';
  if (a < 40) return 'posição equilibrada';
  if (a < 110) return `${side} ${score > 0 ? 'está' : 'está'} um pouco melhor`;
  if (a < 250) return `${side} está melhor`;
  if (a < 600) return `${side} tem grande vantagem`;
  return score > 0 ? 'vitória praticamente garantida' : 'posição perdida';
}
export const evalNum = (score: number) => (score > 50000 ? 'M+' : score < -50000 ? 'M-' : (score > 0 ? '+' : '') + (score / 100).toFixed(1));

function namesList(types: PieceSymbol[], mine: boolean): string {
  if (!types.length) return 'material';
  const counts = new Map<PieceSymbol, number>();
  for (const t of types) counts.set(t, (counts.get(t) ?? 0) + 1);
  const parts = [...counts.entries()].sort((a, b) => VALUE[b[0]] - VALUE[a[0]]).map(([t, n]) => {
    if (n === 1) return mine ? yourPiece(t) : the(t);
    const pl: Record<string, string> = { p: 'peões', n: 'cavalos', b: 'bispos', r: 'torres', q: 'damas', k: 'reis' };
    return `${n} ${pl[t]}`;
  });
  return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' e ' + parts[parts.length - 1] : parts[0];
}

const pts = (n: number) => `${Math.round(Math.abs(n))} ${Math.round(Math.abs(n)) === 1 ? 'ponto' : 'pontos'}`;
const targetsText = (ts: Target[], mine: boolean) => {
  const names = ts.map((t) => (t.type === 'k' ? (mine ? 'seu rei' : 'o rei') : (mine ? yourPiece(t.type) : the(t.type)) + ` em ${t.sq}`));
  return names.length > 1 ? names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1] : names[0];
};

/**
 * Quanto material o lance entrega DE VERDADE (em pontos): a peça movida pode ser capturada
 * e perde mais do que ela mesma capturou, ou o lance deixa outra peça pendurada.
 * Trocas (BxC, recaptura) e capturas de peça mais valiosa dão 0: não são sacrifício.
 */
export function sacrificeValue(fen: string, uci: string, f: MoveFacts | null = moveFacts(fen, uci)): number {
  if (!f || f.piece === 'k') return 0;
  const gained = (f.captured ? VALUE[f.captured] : 0) + (f.promotion ? VALUE[f.promotion] - 1 : 0);
  // a peça já estava perdida onde estava? então levá-la para outro lugar não é sacrifício
  const pre = hangingPieces(fen, f.color).find((h) => h.sq === f.from)?.loss ?? 0;
  const moved = f.hangsSelf - gained - pre;
  const other = Math.max(0, ...f.newlyHanging.map((h) => h.loss));
  return Math.max(0, moved, other);
}

/** O que o sacrifício entrega e quem pode capturar (para explicar o "!!"). */
export function sacrificeInfo(fen: string, uci: string): { value: number; piece: PieceSymbol; sq: string; by: { type: PieceSymbol; sq: string }[] } | null {
  const f = moveFacts(fen, uci);
  if (!f) return null;
  const value = sacrificeValue(fen, uci, f);
  if (value < 2) return null;
  const c = new Chess(fen); playUci(c, uci);
  const gained = (f.captured ? VALUE[f.captured] : 0) + (f.promotion ? VALUE[f.promotion] - 1 : 0);
  const movedLoss = f.hangsSelf - gained;
  const other = f.newlyHanging[0];
  const sq = movedLoss >= 2 || !other ? f.to : other.sq;
  const piece = (c.get(sq as any)?.type ?? f.piece) as PieceSymbol;
  const by = c.attackers(sq as any, f.color === 'w' ? 'b' : 'w').map((a) => ({ type: c.get(a)!.type, sq: a }))
    .sort((a, b) => (a.type === 'k' ? 99 : VALUE[a.type]) - (b.type === 'k' ? 99 : VALUE[b.type]));
  return { value, piece, sq, by };
}

/** Classificação de um lance pelo quanto a chance de vitória caiu. */
export function classify(fen: string, uci: string, before: PosEval, after: PosEval, opts: { book?: boolean; legal?: number } = {}): { cls: Cls; drop: number; wpBefore: number; wpAfter: number; sac: number } {
  const sB = scoreOf(before);
  const sA = -scoreOf(after);
  const wpBefore = winPct(sB), wpAfter = winPct(sA);
  let drop = Math.max(0, wpBefore - wpAfter);
  if (uci === before.best) drop = Math.min(drop, 1);
  let cls: Cls;
  let sac = 0;
  if (opts.legal === 1) cls = 'forced';
  else if (drop >= 30) cls = 'blunder';
  else if (drop >= 18) cls = 'mistake';
  else if (drop >= 9) cls = 'inaccuracy';
  else if (opts.book) cls = 'book';
  else if (uci === before.best) cls = 'best';
  else if (drop < 2.5) cls = 'excellent';
  else cls = 'good';
  // mate perdido conta como erro
  if (before.mate != null && before.mate > 0 && !(after.mate != null && after.mate < 0) && cls !== 'forced' && wpAfter < 90) cls = drop >= 30 ? 'blunder' : 'mistake';
  if (cls === 'best') {
    const f = moveFacts(fen, uci);
    sac = sacrificeValue(fen, uci, f);
    // a 2ª melhor opção: se ela também ganha fácil, achar o lance não fazia diferença
    const alt = before.second ? winPct(scoreOf(before.second)) : wpBefore;
    // brilhante: o melhor lance E um sacrifício de verdade (entrega pelo menos uma peça menor
    // ou a qualidade), sem já estar ganhando de qualquer jeito e sem ficar pior depois
    if (f && !f.mate && sac >= 2 && alt < 90 && wpAfter >= 45) cls = 'brilliant';
    // ótimo: o único lance que mantém a posição (e não uma recaptura ou peça de graça, que são óbvias)
    else if (f && before.second && wpBefore > 20 && wpBefore < 96 && !(f.captured && f.capturedFree) && wpBefore - alt >= 18) cls = 'great';
  }
  return { cls, drop, wpBefore, wpAfter, sac };
}

/** Precisão de um lance (0..100) a partir da queda na chance de vitória (fórmula do Lichess). */
export const moveAccuracy = (drop: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669));

export interface Explanation { lines: string[]; arrows: Arrow[]; marks: Record<string, string> }

const arrow = (uci: string | null | undefined, color: Arrow['color']): Arrow[] => (uci ? [{ from: uci.slice(0, 2), to: uci.slice(2, 4), color }] : []);

/** Por que um lance foi ruim (para quem jogou). */
export function explainMistake(fen: string, uci: string, before: PosEval, after: PosEval): Explanation {
  const c = new Chess(fen);
  const me: Color = c.turn();
  const m = playUci(c, uci);
  const fenAfter = c.fen();
  const lines: string[] = [];
  const marks: Record<string, string> = {};
  let arrows: Arrow[] = [];
  const reply = after.pv ?? [];
  const best = before.best;
  if (!m) return { lines: ['// lance inválido'], arrows, marks };

  // A) permite mate
  if (after.mate != null && after.mate > 0) {
    lines.push(`! ${mv(fen, uci)} permite *mate em ${after.mate}*:`);
    lines.push(`  ${pvText(fenAfter, reply, after.mate * 2 - 1)}`);
    arrows = [...arrow(reply[0], 'red')];
    if (best) { lines.push(`// era preciso defender: ${mv(fen, best)}`); arrows.push(...arrow(best, 'olive')); }
    return { lines, arrows, marks };
  }
  // B) mate perdido
  if (before.mate != null && before.mate > 0 && best && best !== uci) {
    lines.push(`! Você tinha *mate em ${before.mate}*!`);
    lines.push(`  ${pvText(fen, before.pv, before.mate * 2 - 1)}`);
    lines.push('// procure sempre xeques primeiro: eles podem levar a mate');
    return { lines, arrows: arrow(best, 'olive'), marks };
  }

  const played = lineMaterial(fen, [uci, ...reply], me);
  const bestLine = best ? lineMaterial(fen, before.pv, me) : { delta: 0, lost: [], won: [] };
  const facts = moveFacts(fen, uci);

  // C) perde material
  if (played.delta <= -1 && bestLine.delta - played.delta >= 1.5 && reply.length) {
    const r = reply[0];
    const rf = moveFacts(fenAfter, r);
    const lostTxt = namesList(played.lost.length ? played.lost : [], true);
    if (facts && facts.hangsSelf > 0 && r.slice(2, 4) === m.to) {
      const attackers = new Chess(fenAfter).attackers(m.to, me === 'w' ? 'b' : 'w');
      const low = attackers.map((s) => new Chess(fenAfter).get(s)).filter(Boolean).sort((a, b) => (a!.type === 'k' ? 99 : VALUE[a!.type]) - (b!.type === 'k' ? 99 : VALUE[b!.type]))[0]; // o rei por último
      const cap = `${capital(yourPiece(m.piece))} em ${m.to} pode ser capturad${m.piece === 'r' || m.piece === 'q' ? 'a' : 'o'}`;
      if (low && low.type === 'k') lines.push(`! ${cap} ${byPiece('k')}: *ninguém defende*.`);
      else if (low && VALUE[low.type] < VALUE[m.piece]) lines.push(`! ${cap} ${byPiece(low.type)}, que *vale menos*.`);
      else lines.push(`! ${capital(yourPiece(m.piece))} em ${m.to} fica *sem defesa suficiente*.`);
      marks[m.to] = 'mark-bad';
    } else if (facts && facts.newlyHanging.length && facts.newlyHanging.some((h) => h.sq === r.slice(2, 4))) {
      const h = facts.newlyHanging.find((x) => x.sq === r.slice(2, 4))!;
      lines.push(`! Ao mover ${the(m.piece)}, ${yourPiece(h.type)} em ${h.sq} ficou *desprotegid${h.type === 'r' || h.type === 'q' ? 'a' : 'o'}*.`);
      marks[h.sq] = 'mark-bad';
    } else if (rf && rf.fork.length >= 2) {
      lines.push(`! O adversário tem um *garfo*: ${mv(fenAfter, r)} ataca ${targetsText(rf.fork, true)}.`);
      rf.fork.forEach((t) => (marks[t.sq] = 'mark-bad'));
    } else if (rf && rf.lines.length) {
      const L = rf.lines[0];
      lines.push(L.kind === 'pin'
        ? `! ${mv(fenAfter, r)} crava ${yourPiece(L.front.type)}: atrás dele está ${L.back.type === 'k' ? 'seu rei' : yourPiece(L.back.type)}.`
        : `! ${mv(fenAfter, r)} é um *espeto*: ataca ${L.front.type === 'k' ? 'seu rei' : yourPiece(L.front.type)} e, atrás, ${yourPiece(L.back.type)}.`);
    } else if (rf && rf.discovered.length) {
      lines.push(`! ${mv(fenAfter, r)} faz um *ataque descoberto*.`);
    } else {
      lines.push(`! Depois de ${mv(fenAfter, r)}, você perde ${lostTxt}.`);
    }
    lines.push(`// linha: ${pvText(fenAfter, reply, 4)}  ~(-${pts(played.delta)})~`);
    arrows = [...arrow(r, 'red')];
    if (best) {
      lines.push(`> melhor: ${mv(fen, best)}${bestHint(fen, best)}`);
      arrows.push(...arrow(best, 'olive'));
    }
    return { lines, arrows, marks };
  }

  // D) deixou de ganhar material
  if (best && bestLine.delta >= 2 && bestLine.delta - played.delta >= 2) {
    const bf = moveFacts(fen, best);
    if (bf?.captured && bf.capturedFree) lines.push(`! Você podia capturar ${hisPiece(bf.captured)} em ${bf.to}: ${mv(fen, best)}.`);
    else if (bf && bf.fork.length >= 2) lines.push(`! Havia um *garfo*: ${mv(fen, best)} atacava ${targetsText(bf.fork, false)}.`);
    else if (bf && bf.lines.length) lines.push(bf.lines[0].kind === 'pin' ? `! ${mv(fen, best)} cravava ${the(bf.lines[0].front.type)} dele.` : `! ${mv(fen, best)} era um *espeto*.`);
    else if (bf && bf.discovered.length) lines.push(`! ${mv(fen, best)} fazia um *ataque descoberto*.`);
    else lines.push(`! Você podia ganhar ${namesList(bestLine.won, false)} com ${mv(fen, best)}.`);
    lines.push(`// linha: ${pvText(fen, before.pv, 5)}  ~(+${pts(bestLine.delta)})~`);
    return { lines, arrows: arrow(best, 'olive'), marks };
  }

  // E) erro posicional / outros
  const sB = scoreOf(before), sA = -scoreOf(after);
  if (best && best !== uci) {
    lines.push(`> melhor era ${mv(fen, best)}${bestHint(fen, best)}`);
    arrows = arrow(best, 'olive');
  }
  lines.push(`// avaliação: ${evalNum(sB)} → ${evalNum(sA)} (${evalWords(sA)})`);
  if (reply[0]) { lines.push(`// ameaça do adversário agora: ${pvText(fenAfter, reply, 3)}`); arrows.push(...arrow(reply[0], 'red')); }
  return { lines, arrows, marks };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Pequena explicação da ideia do melhor lance. */
export function bestHint(fen: string, uci: string): string {
  const f = moveFacts(fen, uci);
  if (!f) return '';
  if (f.mate) return ' — xeque-mate!';
  if (f.captured && f.capturedFree) return ` — ganha ${the(f.captured)}`;
  if (f.fork.length >= 2) return ` — garfo em ${f.fork.map((t) => t.type === 'k' ? 'rei' : NAME[t.type]).join(' e ')}`;
  if (f.lines.length) return f.lines[0].kind === 'pin' ? ` — crava ${the(f.lines[0].front.type)}` : ' — espeto';
  if (f.discovered.length) return ' — ataque descoberto';
  if (f.castle) return ' — roca e protege o rei';
  if (f.promotion) return ` — promove a ${NAME[f.promotion]}`;
  if (f.check) return ' — xeque';
  if (f.captured) return ` — captura ${the(f.captured)}`;
  if (f.develops) return ` — desenvolve ${the(f.piece)}`;
  if (f.center) return ' — ocupa o centro';
  if (f.threats.length) return ` — ataca ${f.threats[0].type === 'k' ? 'o rei' : the(f.threats[0].type)}`;
  return '';
}

/** Elogio / comentário para um lance bom. */
export function praise(fen: string, uci: string, cls: Cls): string[] {
  const f = moveFacts(fen, uci);
  const m = mv(fen, uci);
  if (!f) return [];
  if (f.mate) return [`+ ${m} Xeque-mate!`];
  if (cls === 'brilliant') {
    const si = sacrificeInfo(fen, uci);
    const what = si ? `${si.sq === f.to ? 'Entregou ' + yourPiece(si.piece) : 'Deixou ' + yourPiece(si.piece) + ' em ' + si.sq} ${si.by[0] ? '(' + byPiece(si.by[0].type).replace(/^pel/, 'pode ser capturad' + (si.piece === 'r' || si.piece === 'q' ? 'a' : 'o') + ' pel') + ' ' + si.by[0].sq + ')' : ''}`.trim() : 'Sacrifício que funciona';
    return [`+ ${m}!! *Brilhante*! ${what}.`, '// e mesmo assim é o melhor lance: aceitar o sacrifício custa caro.'];
  }
  if (cls === 'great') return [`+ ${m}! Ótimo: era o *único* lance bom aqui.`];
  if (f.fork.length >= 2) return [`+ ${m} *Garfo*! Ataca ${targetsText(f.fork, false)}.`];
  if (f.captured && f.capturedFree) return [`+ ${m} Ganhou ${the(f.captured)} (${VALUE[f.captured]} ${VALUE[f.captured] === 1 ? 'ponto' : 'pontos'}).`];
  if (f.lines.length && f.lines[0].kind === 'pin') return [`+ ${m} Cravou ${the(f.lines[0].front.type)}!`];
  if (f.lines.length && f.lines[0].kind === 'skewer') return [`+ ${m} Espeto!`];
  if (f.discovered.length) return [`+ ${m} Ataque descoberto!`];
  if (f.castle) return [`+ ${m} Roque: rei em segurança e torre ativa.`];
  if (f.develops) return [`+ ${m} Desenvolveu ${the(f.piece)}.`];
  if (f.center) return [`+ ${m} Peão no centro. Boa.`];
  if (cls === 'best') return [`+ ${m} Exatamente o lance do motor.`];
  return [`+ ${m} Bom lance.`];
}

/** Narração do lance do adversário + perigos para você. */
export function narrateOpponent(fenBefore: string, uci: string, botName: string): Explanation & { danger: boolean } {
  const c = new Chess(fenBefore);
  const them: Color = c.turn();
  const you: Color = them === 'w' ? 'b' : 'w';
  const m = playUci(c, uci);
  const fenAfter = c.fen();
  const lines: string[] = []; const marks: Record<string, string> = {}; const arrows: Arrow[] = [];
  if (!m) return { lines, arrows, marks, danger: false };
  const f = moveFacts(fenBefore, uci)!;
  let danger = false;
  let desc = `${botName}: ${mv(fenBefore, uci)}`;
  if (f.castle) desc += ' — rocou';
  else if (m.captured) desc += ` — capturou ${yourPiece(m.captured)}`;
  if (c.isCheckmate()) return { lines: [`! ${desc}. Xeque-mate.`], arrows, marks, danger: true };
  if (f.check) { desc += ', *xeque*!'; danger = true; }
  lines.push(`> ${desc}`);
  if (f.fork.length >= 2) {
    lines.push(`! *Garfo*: ataca ${targetsText(f.fork, true)}.`);
    f.fork.forEach((t) => (marks[t.sq] = 'mark-bad'));
    danger = true;
  } else if (f.lines.length) {
    const L = f.lines[0];
    lines.push(L.kind === 'pin' ? `! Cravou ${yourPiece(L.front.type)} (atrás: ${L.back.type === 'k' ? 'seu rei' : yourPiece(L.back.type)}).` : `! Espeto em ${yourPiece(L.front.type)}!`);
    marks[L.front.sq] = 'mark-bad';
    danger = true;
  } else {
    const t = f.threats.filter((x) => x.type !== 'k');
    if (t.length) { lines.push(`! Ataca ${targetsText(t, true)}.`); t.forEach((x) => (marks[x.sq] = 'mark-bad')); danger = true; }
  }
  const hang = hangingPieces(fenAfter, you).filter((h) => !marks[h.sq] && h.loss >= 1);
  if (hang.length) {
    const h = hang[0];
    lines.push(`! Cuidado: ${yourPiece(h.type)} em ${h.sq} está sem defesa suficiente.`);
    marks[h.sq] = 'mark-bad';
    danger = true;
  }
  return { lines, arrows, marks, danger };
}

/** O adversário deixou algo de graça? (para treinar o olho do jogador, sem entregar a resposta) */
export function freebieAvailable(fen: string): { sq: string; type: PieceSymbol } | null {
  const c = new Chess(fen);
  const them: Color = c.turn() === 'w' ? 'b' : 'w';
  const h = hangingPieces(fen, them).filter((x) => x.loss >= 2);
  return h.length ? { sq: h[0].sq, type: h[0].type } : null;
}

/** Conselhos de abertura (princípios), só para lances não ruins. */
export function openingAdvice(fen: string, uci: string, ply: number, history: string[]): string | null {
  if (ply > 20) return null;
  const c = new Chess(fen);
  const me = c.turn();
  const { from, to } = uciToObj(uci);
  const p = c.get(from);
  if (!p) return null;
  const home = me === 'w' ? '1' : '8';
  const myPrev = history.filter((_, i) => i % 2 === ply % 2);
  if (p.type === 'q' && ply < 10 && !c.get(to)) return '// dica: tirar a dama cedo pode te fazer perder tempo quando ela for atacada.';
  if (p.type === 'n' && (to[0] === 'a' || to[0] === 'h') && ply < 14) return '// dica: cavalo na borda controla menos casas. Prefira o centro (c3, f3, c6, f6).';
  if (p.type === 'p' && from[0] === 'f' && ply < 10) return '// dica: mexer o peão f cedo enfraquece a proteção do seu rei.';
  if (myPrev.some((u) => u.slice(2, 4) === from) && ply < 14 && p.type !== 'p') {
    const undeveloped = c.board().flat().filter((q) => q && q.color === me && (q.type === 'n' || q.type === 'b') && q.square[1] === home).length;
    if (undeveloped >= 2) return '// dica: evite mexer a mesma peça duas vezes na abertura; desenvolva as outras.';
  }
  if (ply >= 16 && ply <= 22) {
    const k = c.board().flat().find((q) => q && q.type === 'k' && q.color === me);
    if (k && (k.square === 'e1' || k.square === 'e8') && c.moves({ verbose: true }).some((x) => x.san.startsWith('O-O'))) return '// dica: pense em rocar logo: rei no centro é alvo.';
  }
  return null;
}

/** Ainda há mate no ar? Converte linha de motor em texto curto. */
export function threatText(fenNull: string, pv: string[], mate: number | null, score: number): string | null {
  if (mate != null && mate > 0 && mate <= 3) return `! Atenção: ameaça de *mate*: ${pvText(fenNull, pv, 1)}`;
  if (score >= 250 && pv[0]) {
    const c = new Chess(fenNull);
    const m = playUci(c, pv[0]);
    if (m?.captured) return `! Ameaça: ${pvText(fenNull, pv, 1)} ganharia ${yourPiece(m.captured)}.`;
  }
  return null;
}

export { see, winPct };
export type { MoveFacts };
