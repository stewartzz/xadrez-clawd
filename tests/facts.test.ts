import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainFacts, positionFacts, movesText } from '../src/tutor/facts';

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
  assert.match(t, /^LANCES DA PARTIDA: 1\. .*; 1\.\.\. .*; 2\. /);
});
