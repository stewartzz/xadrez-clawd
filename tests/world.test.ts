import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROUTE, STAGE_AT, START_AT, LANDMARKS, islandAt, pointAt, roadTiles, walkGrid, findPath, clearLine, WW, WH } from '../src/data/world';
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
  for (const k of roadTiles(ROUTE).keys()) { const [x, y] = k.split(',').map(Number); assert.ok(x >= 0 && y >= 0 && x < WW && y < WH); }
});

test('mapa: anda livre pela ilha liberada, atravessa a ponte e não entra em ilha trancada', () => {
  const w1 = walkGrid(new Set([1]));
  assert.ok(w1.at(...START_AT));
  for (const l of LANDMARKS) assert.equal(w1.at(l.x, l.y), false, `não entra na ${l.kind}`);
  // só a ilha 1: tocar lá na 2-1 leva até a beira, sem atravessar
  const p1 = findPath(w1, START_AT, STAGE_AT['2-1']);
  const end1 = p1[p1.length - 1];
  assert.equal(islandAt(Math.round(end1[0]), Math.round(end1[1]), true)?.ch, 1);
  // com a ilha 2 liberada, o caminho atravessa a ponte e chega lá
  const w2 = walkGrid(new Set([1, 2]));
  const p2 = findPath(w2, START_AT, STAGE_AT['2-1']);
  assert.deepEqual(p2[p2.length - 1], STAGE_AT['2-1']);
  let a: [number, number] = START_AT;
  for (const p of p2) { assert.ok(clearLine(w2, a, p), 'cada trecho fica no chão'); a = p; }
  // fases e o início sempre em lugar que dá para pisar
  const all = walkGrid(new Set([1, 2, 3, 4]));
  for (const [id, p] of Object.entries(STAGE_AT)) assert.ok(all.at(...p), id);
});
