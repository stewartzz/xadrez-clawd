import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSaves, forCloud } from '../src/sync/merge';

const base = (over: any = {}): any => ({
  v: 1, name: '', onboarded: true, rating: 400, rd: 350, ratingHistory: [], puzzleRating: 600, puzzleRd: 350, puzzleHistory: [],
  puzzleStreak: 0, puzzleBestStreak: 0, games: [], current: null, botStats: {}, lessons: {}, activity: {}, mistakes: [],
  settings: { theme: 'auto', persona: 'gentil', skins: {} }, rushBest: 0,
  online: { id: 'aparelho-1', color: '#D97757', acc: 'none', room: null, tc: '10+5', side: 'r', listed: false }, savedAt: 0, ...over,
});
const game = (id: string, date: number, extra: any = {}) => ({ id, date, botId: 'b', botElo: 400, color: 'w', startFen: '', moves: [], result: '1-0', reason: '', rated: true, ...extra });

test('juntar PC e celular não perde partidas nem estrelas', () => {
  const pc = base({ name: 'Vitor', games: [game('a', 1), game('b', 3)], lessons: { mate: 3, torre: 1 }, puzzleBestStreak: 4, savedAt: 10,
    ratingHistory: [{ t: 3, r: 520 }], rating: 520, activity: { '2026-12-10': { puzzles: 2, games: 1, lessons: 0 } } });
  const cel = base({ games: [game('b', 3), game('c', 2)], lessons: { torre: 2, dama: 1 }, puzzleBestStreak: 2, savedAt: 20,
    ratingHistory: [{ t: 2, r: 480 }], rating: 480, settings: { theme: 'dark', persona: 'bravo', skins: {} }, activity: { '2026-12-10': { puzzles: 5, games: 0, lessons: 1 } } });
  const m = mergeSaves(pc, cel);
  assert.deepEqual(m.games.map((g: any) => g.id), ['b', 'c', 'a']);
  assert.deepEqual(m.lessons, { mate: 3, torre: 2, dama: 1 });
  assert.equal(m.rating, 520); // a partida avaliada mais recente foi no PC
  assert.equal(m.puzzleBestStreak, 4);
  assert.equal(m.settings.persona, 'bravo'); // o celular foi usado por último
  assert.equal(m.name, 'Vitor');
  assert.deepEqual(m.activity['2026-12-10'], { puzzles: 5, games: 1, lessons: 1 });
  assert.equal(m.online.id, 'aparelho-1');
  // juntar de novo não duplica nada
  assert.deepEqual(mergeSaves(m, cel).games.length, 3);
});

test('a nuvem não leva as análises nem o id do aparelho', () => {
  const c = forCloud(base({ games: [game('a', 1, { review: { evals: [], depth: 12 } })] }));
  assert.equal((c.games![0] as any).review, undefined);
  assert.equal(c.online!.id, '');
});
