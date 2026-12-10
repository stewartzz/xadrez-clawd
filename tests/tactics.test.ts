// Testes do "cérebro" do tutor: detecção de táticas e classificação de lances.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moveFacts, see, hangingPieces } from '../src/tutor/tactics';
import { classify, praise, explainMistake } from '../src/tutor/explain';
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
