import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNLOCKS, newlyEarned, isUnlocked, reqText, shownAcc } from '../src/data/unlocks';
import { SKINS2 } from '../src/ui/skins2';
import { BOTS } from '../src/data/bots';
import { onlineFromGames } from '../src/store';

const base = (over: any = {}): any => ({
  v: 1, puzzleRating: 600, puzzleHistory: [], puzzleBestStreak: 0, rushBest: 0, botStats: {}, games: [], unlocked: {}, ...over,
});

test('toda skin da coleção nova tem um jeito de ser conquistada', () => {
  for (const k of SKINS2) assert.ok(UNLOCKS[k.id], `falta requisito para ${k.id}`);
  assert.equal(Object.keys(UNLOCKS).length, SKINS2.length);
  for (const u of Object.values(UNLOCKS)) {
    if (u.req.k === 'beat') { const id = u.req.bot; assert.ok(BOTS.some((b) => b.id === id), `bot ${id} não existe`); }
    assert.ok(reqText(u).length > 5);
  }
});

test('conquista pelo que já jogou: puzzles, bots e online', () => {
  const s = base({
    puzzleHistory: Array.from({ length: 6 }, (_, i) => ({ id: 'p' + i, ok: true, rating: 800, date: i })),
    botStats: { bolinha: { w: 1, d: 0, l: 0 } },
    onlineStats: { w: 1, d: 0, l: 0 },
  });
  const got = newlyEarned(s).sort();
  assert.deepEqual(got, ['festa', 'oculos', 'palha', 'pato']);
  // depois de marcadas, não aparecem de novo
  s.unlocked = Object.fromEntries(got.map((id) => [id, 1]));
  assert.deepEqual(newlyEarned(s), []);
});

test('skin bloqueada não aparece; as clássicas de graça continuam livres', () => {
  const s = base();
  assert.equal(isUnlocked('cap', s), true);
  assert.equal(isUnlocked('crown', s), false); // passou para a lojinha
  assert.equal(isUnlocked('none', s), true);
  assert.equal(isUnlocked('rei', s), false);
  assert.equal(shownAcc('rei', s), 'none');
  s.unlocked.rei = 1;
  assert.equal(shownAcc('rei', s), 'rei');
});

test('placar online de saves antigos vem das partidas guardadas', () => {
  const g = (result: string, color: string, online = true) => ({ result, color, ...(online ? { online: {} } : {}) });
  assert.deepEqual(onlineFromGames([g('1-0', 'w'), g('0-1', 'w'), g('1/2-1/2', 'b'), g('0-1', 'b'), g('1-0', 'w', false)] as any), { w: 2, d: 1, l: 1 });
});
