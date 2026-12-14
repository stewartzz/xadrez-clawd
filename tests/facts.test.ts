import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainFacts, positionFacts, movesText, moveNum, selectedMoveFacts, reviewFacts } from '../src/tutor/facts';
import { reviewGame } from '../src/tutor/review';

test('fatos para a IA: sem marcações do balão', () => {
  assert.equal(plainFacts('> jogue {torre para a4}\n// a *caixa* encolhe. // depois > xeque'), 'jogue torre para a4\na caixa encolhe. depois xeque');
});

test('fatos da posição: peças soltas, xeque e saídas do rei', async () => {
  const f = await positionFacts('4k3/8/8/8/8/8/3q4/R3K3 w - - 0 1', 'w', { engine: false });
  assert.match(f, /XEQUE/);
  assert.match(f, /dama d2 \(atacada por rei e1; SEM defesa\)/);
  assert.match(f, /Saídas do rei em xeque: .*d2/);
});

test('lances da partida em palavras', () => {
  const t = movesText('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ['e2e4', 'e7e5', 'g1f3']);
  assert.match(t, /^LANCES DA PARTIDA[^:]*: 1\. .*; 1\.\.\. .*; 2\. /);
});

test('número do lance vem da posição (brancas "20." / pretas "20...")', () => {
  assert.equal(moveNum('3rk2r/Q3bp2/1pq1p3/2ppP1Np/P2P3B/2P2P2/6PP/RN3RK1 w - - 1 20'), '20.');
  assert.equal(moveNum('3rk2r/Q3bp2/1pq1N3/2ppP2p/P2P3B/2P2P2/6PP/RN3RK1 b - - 0 20'), '20...');
});

test('fatos do lance selecionado: notação + contador do app + classificação', async () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const moves = ['e2e4', 'e7e5', 'd1h5', 'b8c6'];
  // cache no ponto de vista das brancas
  const ev = (cp: number, best: string) => ({ cp, mate: null, best, pv: [best], second: { cp: cp - 300, mate: null, pv: [] } });
  const rv = (await reviewGame(start, moves, { cache: { depth: 12, evals: [ev(30, 'e2e4'), ev(30, 'e7e5'), ev(20, 'd1h5'), ev(0, 'b8c6'), ev(-40, 'f1c4')] } as any }))!;
  const f = await selectedMoveFacts(rv, 3, 'w', { engine: false });
  assert.match(f, /contador do app: 3\/4|No contador do app: 3\/4/);
  assert.match(f, /2\. .*do aluno \(brancas\)/);
  assert.match(f, /Classificação que o app mostra neste lance: /);
  const r = reviewFacts(rv, 'w', '1-0', 'teste');
  assert.match(r, /PARTIDA ANALISADA: 4 meios-lances/);
  assert.match(movesText(start, moves), /1\. .* \[1\]; 1\.\.\. .* \[2\]/);
});
