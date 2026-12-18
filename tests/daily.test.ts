import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekOf, weekDays, makePlan, progressOf, weakTheme, isDone, missionRoute, daysDone, allId } from '../src/data/daily';
import { mergeSaves } from '../src/sync/merge';

const base = (over: any = {}): any => ({
  v: 1, name: '', onboarded: true, rating: 400, rd: 350, ratingHistory: [], puzzleRating: 600, puzzleRd: 350, puzzleHistory: [],
  puzzleStreak: 0, puzzleBestStreak: 0, games: [], current: null, botStats: {}, lessons: {}, activity: {}, mistakes: [],
  settings: { theme: 'auto', persona: 'gentil', skins: {}, board: 'claude' }, rushBest: 0,
  online: { id: 'x', color: '#D97757', acc: 'none', room: null, tc: '10+5', side: 'r', listed: false }, savedAt: 0, ...over,
});
const at = (day: string, h = 12) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, h).getTime(); };

test('treino: semana começa na segunda', () => {
  assert.equal(weekOf('2026-12-17'), '2026-12-14'); // quinta → segunda
  assert.equal(weekOf('2026-12-14'), '2026-12-14');
  assert.equal(weekOf('2026-12-20'), '2026-12-14'); // domingo ainda é a mesma semana
  assert.deepEqual(weekDays('2026-12-28').slice(-2), ['2027-01-02', '2027-01-03']);
});

test('treino: o foco é o tema em que você mais erra', () => {
  const ph = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: 'f' + i, ok: i < 1, rating: 800, date: 1, th: ['fork'] })),
    ...Array.from({ length: 6 }, (_, i) => ({ id: 'p' + i, ok: i < 5, rating: 800, date: 1, th: ['pin', 'endgame'] })),
  ];
  const w = weakTheme(base({ puzzleHistory: ph }));
  assert.equal(w?.theme, 'fork');
  assert.equal(w?.miss, 5);
  // sem dados: um tema básico, e a plano explica por quê
  const p = makePlan(base(), '2026-12-17');
  assert.ok(p.focus && p.why);
});

test('treino: a 1ª missão vem dos seus erros (revisar, ou analisar uma partida)', () => {
  const due = base({ mistakes: [{ id: 'a', fen: '', best: '', played: '', gameId: 'g', ply: 3, due: 0, box: 0 }, { id: 'b', fen: '', best: '', played: '', gameId: 'g', ply: 5, due: 0, box: 0 }] });
  const p1 = makePlan(due, '2026-12-17');
  assert.equal(p1.missions[0].kind, 'review');
  assert.equal(p1.missions[0].n, 2);
  const game = { id: 'g1', date: 1, botId: 'pipoca', botElo: 250, color: 'w', startFen: '', moves: Array(20).fill('e2e4'), result: '1-0', reason: 'mate', rated: true };
  const p2 = makePlan(base({ games: [game] }), '2026-12-17');
  assert.equal(p2.missions[0].kind, 'analyze');
  assert.equal(missionRoute(p2.missions[0]), 'analise/g1');
  assert.equal(p2.missions[1].kind, 'theme');
  assert.equal(p2.missions.length, 3);
  // a semana guarda o foco
  const s = base({ daily: { ...p2, focus: 'skewer', why: 'x' } });
  assert.equal(makePlan(s, '2026-12-19').focus, 'skewer');
  assert.notEqual(makePlan(s, '2026-12-22').focus, undefined);
});

test('treino: progresso conta só o que foi feito no dia', () => {
  const day = '2026-12-17';
  const s = base({
    activity: { [day]: { puzzles: 3, games: 1, lessons: 0, reviews: 2 } },
    puzzleHistory: [
      { id: '1', ok: true, rating: 800, date: at(day), th: ['fork'] },
      { id: '2', ok: true, rating: 800, date: at(day), th: ['pin'] },
      { id: '3', ok: false, rating: 800, date: at(day), th: ['fork'] },
      { id: '4', ok: true, rating: 800, date: at('2026-12-16'), th: ['fork'] },
    ],
  });
  assert.equal(progressOf(s, { kind: 'theme', n: 3, coins: 15, theme: 'fork' }, day), 1);
  assert.equal(progressOf(s, { kind: 'puzzles', n: 5, coins: 10 }, day), 2);
  assert.equal(progressOf(s, { kind: 'review', n: 2, coins: 15 }, day), 2);
  assert.ok(isDone(s, { kind: 'review', n: 2, coins: 15 }, day));
  assert.ok(isDone(s, { kind: 'game', n: 1, coins: 10 }, day));
  assert.equal(progressOf(s, { kind: 'journey', n: 1, coins: 15 }, day), 0);
});

test('treino: dias completos da semana e sincronização do plano', () => {
  const s = base({ coinClaims: { [allId('2026-12-14')]: 25, [allId('2026-12-16')]: 25, [allId('2026-12-21')]: 25 } });
  assert.equal(daysDone(s, '2026-12-14'), 2);
  const a = base({ daily: { day: '2026-12-17', week: '2026-12-14', focus: 'fork', why: '', missions: [] } });
  const b = base({ daily: { day: '2026-12-18', week: '2026-12-14', focus: 'pin', why: '', missions: [] } });
  assert.equal(mergeSaves(a, b).daily?.day, '2026-12-18');
  assert.equal(mergeSaves(b, a).daily?.day, '2026-12-18');
});
