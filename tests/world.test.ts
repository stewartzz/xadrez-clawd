import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROUTE, STAGE_AT, START_AT, islandAt, pointAt, projectOnRoute, roadTiles, WW, WH } from '../src/data/world';
import { STAGES } from '../src/data/journey';

test('mapa: cada fase fica na grama da ilha do seu capítulo, em ordem na estrada', () => {
  assert.equal(islandAt(...START_AT)?.ch, 1);
  let prev = -1;
  for (const st of STAGES) {
    const [x, y] = STAGE_AT[st.id];
    assert.equal(islandAt(x, y)?.ch, st.ch, `fase ${st.id}`);
    const t = ROUTE.stageT[st.id];
    assert.ok(t > prev, `ordem ${st.id}`);
    prev = t;
    const [px, py] = pointAt(ROUTE, t);
    assert.deepEqual([px, py], [x, y]);
  }
  for (const k of roadTiles(ROUTE)) { const [x, y] = k.split(',').map(Number); assert.ok(x >= 0 && y >= 0 && x < WW && y < WH); }
});

test('mapa: o clique vai para o ponto mais perto da estrada, sem passar da fase liberada', () => {
  const t13 = ROUTE.stageT['1-3'];
  const [x, y] = STAGE_AT['1-3'];
  assert.ok(Math.abs(projectOnRoute(ROUTE, x + 0.3, y - 0.4) - t13) < 0.6);
  // clicar lá na torre com só a 1-2 liberada: para na 1-2
  const max = ROUTE.stageT['1-2'];
  assert.ok(projectOnRoute(ROUTE, ...STAGE_AT['4-6'], max) <= max + 1e-9);
});
