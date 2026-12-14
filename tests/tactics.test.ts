// Testes do "cérebro" do tutor: detecção de táticas e classificação de lances.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveFacts, see, hangingPieces } from '../src/tutor/tactics';
import { classify, praise, explainMistake, sacrificeValue } from '../src/tutor/explain';
import { openingName } from '../src/data/openings';

test('garfo de cavalo: Cc7+ ataca rei e torre', () => {
  const f = moveFacts('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7');
  assert.ok(f);
  assert.deepEqual(f!.fork.map((t) => t.type).sort(), ['k', 'r']);
  assert.match(praise('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7', 'best')[0], /Garfo/);
});

test('troca estática (SEE): peão defendido não é de graça', () => {
  assert.ok(see('4k3/8/3p4/4p3/8/5N2/8/4K3 w - - 0 1', 'e5') < 0);
  assert.ok(see('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1', 'e5') > 0);
});

test('peça pendurada é encontrada', () => {
  const h = hangingPieces('4k3/8/8/4p3/8/5N2/8/4K3 b - - 0 1', 'b');
  assert.ok(h.some((x: any) => x.sq === 'e5'));
});

test('cravada absoluta do cavalo no rei', () => {
  const f = moveFacts('4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'f1b5');
  assert.ok(f && f.lines.some((l) => l.kind === 'pin'));
});

test('roque pequeno é reconhecido', () => {
  assert.equal(moveFacts('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1')?.castle, 'k');
});

test('entregar a dama é capivarada e o tutor explica o motivo', () => {
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
  const before = { cp: 30, mate: null, best: 'g1f3', pv: ['g1f3', 'b8c6'] };
  const after = { cp: 850, mate: null, best: 'c8g4', pv: ['c8g4'] };
  assert.equal(classify(fen, 'd1g4', before, after).cls, 'blunder');
  const ex = explainMistake(fen, 'd1g4', before, after);
  assert.ok(ex.lines.length > 0);
});

test('nome da abertura', () => {
  assert.match(openingName(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']) ?? '', /Italiana/);
});

test('lances por extenso nas falas do Clawd', async () => {
  const { Chess } = await import('chess.js');
  const { moveWords, setWords } = await import('../src/chess/util');
  const { mv, pvText } = await import('../src/tutor/explain');
  const w = (fen: string, san: string) => { const c = new Chess(fen); return moveWords(c.move(san)); };
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  assert.equal(w(START, 'Nf3'), 'cavalo para f3');
  assert.equal(w(START, 'e4'), 'peão para e4');
  assert.equal(w('4k3/8/7p/8/8/8/3Q4/4K3 w - - 0 1', 'Qxh6'), 'dama captura o peão em h6');
  assert.equal(w('4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', 'exd5'), 'peão de e4 captura o cavalo em d5');
  assert.equal(w('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O'), 'roque pequeno');
  assert.equal(w('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1', 'O-O-O'), 'roque grande');
  assert.equal(w('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', 'e8=Q'), 'peão para e8 e vira dama');
  assert.equal(w('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8#'), 'torre para a8, xeque-mate');
  assert.equal(w('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8+'), 'torre para a8, xeque');
  assert.equal(w('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6'), 'peão de e5 captura en passant em d6');
  assert.equal(w('4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1', 'Nbd2'), 'cavalo de b1 para d2');
  // falas: por extenso com o modo ligado, notação com ele desligado
  setWords(true);
  assert.equal(mv(START, 'g1f3'), '{cavalo para f3}');
  assert.equal(pvText(START, ['e2e4', 'e7e5', 'g1f3', 'b8c6']), '{peão para e4} → {peão para e5} → {cavalo para f3}');
  setWords(false);
  assert.equal(mv(START, 'g1f3'), '{Cf3}');
});

// ---- brilhante: só sacrifício de verdade (trocas e capturas de peça maior não contam) ----
test('cavalo captura a dama e pode ser recapturado: não é sacrifício, não é brilhante', () => {
  const fen = 'r1b2r2/pp1q1pkp/2p2N2/4p3/7R/3P1N2/PP1K4/Q4B2 w - - 1 18';
  assert.equal(sacrificeValue(fen, 'f6d7'), 0);
  const r = classify(fen, 'f6d7', { cp: 400, mate: null, best: 'f6d7', pv: ['f6d7'], second: { cp: 300, mate: null, pv: [] } }, { cp: -400, mate: null, best: null, pv: [] });
  assert.notEqual(r.cls, 'brilliant');
});

test('troca de bispo por cavalo com recaptura: sacrifício 0', () => {
  // Bxc6 bxc6
  assert.equal(sacrificeValue('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'b5c6'), 0);
});

test('Cxe6!! entrega o cavalo (se fxe6, Dxe7 é mate): brilhante', () => {
  const fen = '3rk2r/Q3bp2/1pq1p3/2ppP1Np/P2P3B/2P2P2/6PP/RN3RK1 w - - 1 20';
  assert.ok(sacrificeValue(fen, 'g5e6') >= 2);
  const r = classify(fen, 'g5e6', { cp: 520, mate: null, best: 'g5e6', pv: ['g5e6'], second: { cp: 500, mate: null, pv: [] } }, { cp: -520, mate: null, best: null, pv: [] });
  assert.equal(r.cls, 'brilliant');
});

test('sacrifício que não é o melhor lance não é brilhante', () => {
  const fen = '3rk2r/Q3bp2/1pq1p3/2ppP1Np/P2P3B/2P2P2/6PP/RN3RK1 w - - 1 20';
  const r = classify(fen, 'g5e6', { cp: 520, mate: null, best: 'a7a8', pv: ['a7a8'], second: { cp: 500, mate: null, pv: [] } }, { cp: -515, mate: null, best: null, pv: [] });
  assert.notEqual(r.cls, 'brilliant');
});

test('já ganhando de qualquer jeito (2ª opção também ganha fácil): não é brilhante', () => {
  const fen = '3rk2r/Q3bp2/1pq1p3/2ppP1Np/P2P3B/2P2P2/6PP/RN3RK1 w - - 1 20';
  const r = classify(fen, 'g5e6', { cp: 1200, mate: null, best: 'g5e6', pv: ['g5e6'], second: { cp: 1100, mate: null, pv: [] } }, { cp: -1200, mate: null, best: null, pv: [] });
  assert.notEqual(r.cls, 'brilliant');
});

test('recapturar a dama é óbvio: não é "ótimo"', () => {
  // depois de ...Dxd4 Dxd4? não: as brancas recapturam a dama em d4
  const fen = 'rn2kbnr/ppp1pp2/6p1/7p/b2q4/2NQ4/PPPP1PPP/R1B1KB1R w KQkq - 0 8';
  const r = classify(fen, 'd3d4', { cp: 600, mate: null, best: 'd3d4', pv: ['d3d4'], second: { cp: -400, mate: null, pv: [] } }, { cp: -600, mate: null, best: null, pv: [] });
  assert.equal(r.cls, 'best');
});

test('o elogio do brilhante diz o que foi entregue e quem pode capturar', () => {
  const fen = '3rk2r/Q3bp2/1pq1p3/2ppP1Np/P2P3B/2P2P2/6PP/RN3RK1 w - - 1 20';
  const p = praise(fen, 'g5e6', 'brilliant').join(' ');
  assert.match(p, /Entregou seu cavalo/);
  assert.match(p, /pelo peão f7/);
});
