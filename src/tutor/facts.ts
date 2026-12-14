// Fatos que o jogo manda junto com a pergunta para o tutor com IA.
// A IA não "enxerga" o tabuleiro direito sozinha; aqui o jogo e o motor dizem o que é verdade
// (lances legais, quem ataca o quê, a avaliação, mates perdidos) e ela só explica.

import { Chess } from 'chess.js';
import { NAME, attackedBy, pieceSquares, playUci, type PieceSymbol, type Color, type Square } from '../chess/util';
import { tutorEngine, lineScore } from '../engine/engine';
import { mv, pvText, evalWords, CLS_INFO, sacrificeInfo, scoreOf } from './explain';
import type { GameReview, MoveReview } from './review';

/** Tira as marcações das falas do tutor ({lance}, *ênfase*, "// ", "> "...) para mandar à IA. */
export function plainFacts(t: string): string {
  return t.replace(/[{}*]/g, '').split('\n').map((l) => l.replace(/^(\s*)(>|\/\/|!|\+|\?)\s+/, '$1')).join('\n').replace(/ (\/\/|>) /g, ' ');
}

const sideName = (c: Color) => (c === 'w' ? 'brancas' : 'pretas');

/** "32." (lance das brancas) ou "32..." (das pretas), a partir da posição ANTES do lance. */
export function moveNum(fenBefore: string): string {
  const p = fenBefore.split(' ');
  return `${p[5] || '1'}${p[1] === 'b' ? '...' : '.'}`;
}

/** Avaliação em palavras, do ponto de vista de `me` (score vem do ponto de vista de quem joga). */
function evalLine(score: number, mate: number | null, turn: Color, me: Color): string {
  const mine = turn === me ? score : -score;
  if (mate != null) {
    const m = turn === me ? mate : -mate;
    if (m === 0) return 'xeque-mate';
    return m > 0 ? `o aluno tem mate forçado em ${m}` : `o adversário tem mate forçado em ${-m}`;
  }
  return `${(mine / 100 >= 0 ? '+' : '') + (mine / 100).toFixed(1)} para o aluno (${evalWords(mine).replace(/você/gi, 'o aluno')})`;
}

function pieceList(c: Chess, color: Color): string {
  const order: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p'];
  return pieceSquares(c, color)
    .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type))
    .map((p) => {
      const att = attackedBy(c, p.sq as Square, color === 'w' ? 'b' : 'w');
      const def = attackedBy(c, p.sq as Square, color);
      const tags = [att.length ? `atacada por ${att.map((s) => NAME[c.get(s)!.type] + ' ' + s).join(', ')}` : '', p.type !== 'k' && def.length ? `defendida por ${def.length}` : p.type !== 'k' && att.length ? 'SEM defesa' : ''].filter(Boolean);
      return `${NAME[p.type]} ${p.sq}${tags.length ? ` (${tags.join('; ')})` : ''}`;
    })
    .join(', ');
}

/** Fatos de uma posição, com o motor (rápido). `me` = a cor do aluno. */
export async function positionFacts(fen: string, me: Color, opts: { lastMove?: string | null; title?: string; engine?: boolean } = {}): Promise<string> {
  const c = new Chess(fen);
  const turn = c.turn();
  const out: string[] = [];
  out.push(`${opts.title ?? 'POSIÇÃO ATUAL'} (FEN: ${fen})`);
  out.push(`O aluno joga de ${sideName(me)}. Vez de: ${turn === me ? 'o aluno' : 'o adversário'} (${sideName(turn)}).`);
  if (opts.lastMove) {
    // o último lance é descrito a partir da posição anterior pelo chamador
    out.push(`Último lance: ${opts.lastMove}.`);
  }
  if (c.isCheckmate()) out.push(`Situação: XEQUE-MATE. ${turn === me ? 'O aluno levou mate.' : 'O aluno deu mate.'}`);
  else if (c.isStalemate()) out.push('Situação: AFOGAMENTO (empate): quem joga não está em xeque e não tem lances legais.');
  else if (c.isDraw()) out.push('Situação: empate.');
  else if (c.inCheck()) out.push(`Situação: as ${sideName(turn)} estão em XEQUE.`);
  out.push(`Peças do aluno (${sideName(me)}): ${pieceList(c, me)}.`);
  out.push(`Peças do adversário (${sideName(me === 'w' ? 'b' : 'w')}): ${pieceList(c, me === 'w' ? 'b' : 'w')}.`);
  const legal = c.moves({ verbose: true });
  if (legal.length && legal.length <= 40) out.push(`Lances legais de quem joga (${legal.length}): ${legal.map((m) => mv(fen, m.from + m.to + (m.promotion ?? ''))).join('; ')}.`);
  else if (legal.length) out.push(`Quem joga tem ${legal.length} lances legais.`);
  const k = legal.filter((m) => m.piece === 'k');
  if (c.inCheck()) out.push(`Saídas do rei em xeque: ${k.length ? k.map((m) => m.to).join(', ') : 'nenhuma casa'}.`);

  if (opts.engine !== false && !c.isGameOver()) {
    const r = await tutorEngine().search(fen, { depth: 14, movetime: 1200, multipv: 3 }, 'ask');
    if (!r.cancelled && r.lines.length) {
      const who = `${sideName(turn)} (${turn === me ? 'o aluno' : 'o adversário'})`;
      out.push(`Motor (Stockfish) nesta posição: avaliação ${evalLine(lineScore(r.lines[0]), r.lines[0].mate, turn, me)}.`);
      out.push(`Melhores lances para quem joga AGORA, as ${who}:`);
      r.lines.forEach((l, i) => {
        if (!l.pv.length) return;
        out.push(`  ${i + 1}º: ${mv(fen, l.pv[0])} — ${evalLine(lineScore(l), l.mate, turn, me)}; linha: ${pvText(fen, l.pv, 5)}`);
      });
    }
  }
  return out.join('\n');
}

/** Resumo da partida analisada: erros, e principalmente mates que o aluno demorou ou perdeu. */
export function reviewFacts(rv: GameReview, me: Color, result: string, reason: string): string {
  const out: string[] = [];
  const mine = rv.moves.filter((m) => m.color === me);
  out.push(`PARTIDA ANALISADA: ${rv.moves.length} meios-lances (o contador do app vai de 0 a ${rv.moves.length}); resultado ${result} (${reason}). Precisão do aluno: ${rv.accuracy[me]}%.`);
  const n = (k: keyof typeof CLS_INFO) => rv.counts[me][k] || 0;
  out.push(`Lances do aluno: ${n('brilliant') + n('great') + n('best')} ótimos/melhores, ${n('inaccuracy')} imprecisões, ${n('mistake')} erros, ${n('blunder')} capivaradas (erros graves), ${n('miss')} chances perdidas.`);
  const total = rv.moves.length;
  // número do lance na notação + o contador do app (meios-lances), para não confundir os dois
  const num = (ply: number) => { const m = rv.moves[ply]; return `${m ? moveNum(m.fenBefore) : `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'}`}`; };
  const at = (ply: number) => `(contador do app: ${ply + 1}/${total})`;

  // mates: quando apareceu o primeiro mate forçado e quantos lances o aluno levou
  const firstMate = mine.find((m) => m.before.mate != null && m.before.mate > 0);
  const lastMine = mine[mine.length - 1];
  if (firstMate) {
    const deliveredAt = lastMine && lastMine.after.mate === 0 ? lastMine : null;
    const myMovesUsed = deliveredAt ? mine.filter((m) => m.ply >= firstMate.ply && m.ply <= deliveredAt.ply).length : null;
    out.push(`MATE FORÇADO: no lance ${num(firstMate.ply)} ${at(firstMate.ply)} o aluno já tinha mate em ${firstMate.before.mate}; o melhor era ${mv(firstMate.fenBefore, firstMate.before.best)} (linha: ${pvText(firstMate.fenBefore, firstMate.before.pv, 7)}).` +
      (myMovesUsed != null ? ` O aluno deu o mate usando ${myMovesUsed} lances a partir dali (o mais rápido era ${firstMate.before.mate}).` : ' O aluno não chegou a dar esse mate.'));
    const slow = mine.filter((m) => m.before.mate != null && m.before.mate > 0 && m.after.mate !== 0)
      .filter((m) => m.after.mate == null || m.after.mate >= 0 || -m.after.mate > m.before.mate! - 1)
      .slice(0, 6);
    for (const m of slow) {
      const now = m.after.mate != null && m.after.mate < 0 ? `mate em ${-m.after.mate}` : 'sem mate forçado';
      out.push(`  - lance ${num(m.ply)} ${at(m.ply)}: tinha mate em ${m.before.mate} com ${mv(m.fenBefore, m.before.best)}; jogou ${mv(m.fenBefore, m.uci)} (ficou ${now}).`);
    }
  }
  const bad = mine.filter((m) => m.cls === 'blunder' || m.cls === 'mistake' || m.cls === 'miss').slice(0, 8);
  if (bad.length) {
    out.push('Principais erros do aluno:');
    for (const m of bad) out.push(`  - lance ${num(m.ply)} ${mv(m.fenBefore, m.uci)} ${at(m.ply)} (${CLS_INFO[m.cls].name}); melhor era ${mv(m.fenBefore, m.before.best)}; linha: ${pvText(m.fenBefore, m.before.pv, 4)}`);
  }
  const good = mine.filter((m) => m.cls === 'brilliant' || m.cls === 'great').slice(0, 8);
  if (good.length) {
    out.push('Lances especiais do aluno (marcados pelo app):');
    for (const m of good) out.push(`  - lance ${num(m.ply)} ${mv(m.fenBefore, m.uci)} ${at(m.ply)}: ${CLS_INFO[m.cls].name} (${CLS_INFO[m.cls].sym})${m.cls === 'brilliant' ? ' — ' + sacText(m) : ' — era o único lance bom'}`);
  }
  return out.join('\n');
}

/** Lances da partida (em palavras/notação, como nas falas). */
export function movesText(startFen: string, moves: string[], max = 60): string {
  const c = new Chess(startFen);
  const parts: string[] = [];
  moves.forEach((u, i) => {
    const before = c.fen();
    if (!playUci(c, u)) return;
    if (i >= moves.length - max) parts.push(`${moveNum(before)} ${mv(before, u)} [${i + 1}]`);
  });
  return parts.length ? `LANCES DA PARTIDA${moves.length > max ? ` (últimos ${max})` : ''} — entre colchetes, o contador do app depois do lance: ${parts.join('; ')}` : '';
}


/** Por que o lance é um sacrifício (texto para a IA). */
function sacText(m: MoveReview): string {
  const si = sacrificeInfo(m.fenBefore, m.uci);
  if (!si) return 'sacrifício que o motor aprova';
  const cap = si.by[0] ? `, que pode ser capturad${si.piece === 'r' || si.piece === 'q' ? 'a' : 'o'} pel${si.by[0].type === 'r' || si.by[0].type === 'q' ? 'a' : 'o'} ${NAME[si.by[0].type]} ${si.by[0].sq}` : '';
  return `sacrifício: entrega ${NAME[si.piece]} em ${si.sq}${cap} (cerca de ${si.value} pontos de material) e mesmo assim é o melhor lance do motor`;
}

/**
 * O lance que o aluno está olhando na revisão, com o número na notação E o contador do app,
 * a classificação que o app mostrou (!!, !, ?...) e, se for um sacrifício, o que acontece se o adversário aceitar.
 */
export async function selectedMoveFacts(rv: GameReview, sel: number, me: Color, opts: { engine?: boolean } = {}): Promise<string> {
  const total = rv.moves.length;
  const out: string[] = [];
  out.push(`CONTADOR DO APP: o aluno está em ${sel}/${total}. O contador conta meios-lances (cada lance de cada lado soma 1); o número da notação é outro: "33." é o 33º lance das brancas e "33..." o 33º das pretas.`);
  if (sel === 0) { out.push('O aluno está na posição inicial, antes do primeiro lance.'); return out.join('\n'); }
  const m = rv.moves[sel - 1];
  const info = CLS_INFO[m.cls];
  const whose = m.color === me ? 'do aluno' : 'do adversário';
  out.push(`LANCE SELECIONADO (o último lance feito na posição que o aluno vê): ${moveNum(m.fenBefore)} ${mv(m.fenBefore, m.uci)}, ${whose} (${sideName(m.color)}). No contador do app: ${sel}/${total}.`);
  out.push(`Classificação que o app mostra neste lance: ${info.name} (${info.sym}).`);
  const sB = scoreOf(m.before), sA = -scoreOf(m.after);
  out.push(`Avaliação: antes do lance ${evalLine(sB, m.before.mate, m.color, me)}; depois ${evalLine(sA, m.after.mate != null ? -m.after.mate : null, m.color, me)}.`);
  if (m.before.best && m.before.best !== m.uci) out.push(`O melhor lance do motor nesse momento era ${mv(m.fenBefore, m.before.best)} (linha: ${pvText(m.fenBefore, m.before.pv, 5)}).`);
  else if (m.before.best === m.uci) out.push('Foi exatamente o melhor lance do motor.');
  if (m.cls === 'brilliant') {
    out.push(`Por que é BRILHANTE (!!): ${sacText(m)}.`);
    const si = sacrificeInfo(m.fenBefore, m.uci);
    if (si && si.by[0] && opts.engine !== false) {
      // o que acontece se o adversário aceitar o sacrifício
      const c = new Chess(m.fenAfter);
      const take = c.moves({ verbose: true }).find((x) => x.from === si.by[0].sq && x.to === si.sq);
      if (take) {
        c.move(take);
        const fenTake = c.fen();
        const takeTxt = mv(m.fenAfter, take.from + take.to + (take.promotion ?? ''));
        if (!c.isGameOver()) {
          const r = await tutorEngine().search(fenTake, { depth: 14, movetime: 1500 }, 'ask');
          const l = r.lines[0];
          if (!r.cancelled && l?.pv.length) out.push(`Se o adversário aceitar o sacrifício com ${takeTxt}, o motor responde ${pvText(fenTake, l.pv, 5)} — ${evalLine(lineScore(l), l.mate, c.turn(), me)}.`);
        }
      }
    }
    if (m.after.pv.length) out.push(`Melhor resposta do adversário segundo o motor: ${pvText(m.fenAfter, m.after.pv, 5)}.`);
  } else if (m.cls === 'great') out.push('Por que é ÓTIMO (!): era o único lance que mantinha a posição; as outras opções eram bem piores.');
  return out.join('\n');
}
