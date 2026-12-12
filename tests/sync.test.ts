import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSaves, forCloud } from '../src/sync/merge';
import { recycle, daysLeft } from '../src/store';

const base = (over: any = {}): any => ({
  v: 1, name: '', onboarded: true, rating: 400, rd: 350, ratingHistory: [], puzzleRating: 600, puzzleRd: 350, puzzleHistory: [],
  puzzleStreak: 0, puzzleBestStreak: 0, games: [], current: null, botStats: {}, lessons: {}, activity: {}, mistakes: [],
  settings: { theme: 'auto', persona: 'gentil', skins: {} }, rushBest: 0,
  online: { id: 'aparelho-1', color: '#D97757', acc: 'none', room: null, tc: '10+5', side: 'r', listed: false }, savedAt: 0, ...over,
});
// datas relativas a agora (partidas com mais de 30 dias vão para a lixeira)
const NOW = Date.now() - 10_000;
const game = (id: string, date: number, extra: any = {}) => ({ id, date: NOW + date, botId: 'b', botElo: 400, color: 'w', startFen: '', moves: [], result: '1-0', reason: '', rated: true, ...extra });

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

test('lixeira: partida apagada não volta, salva fica, velha some sozinha', () => {
  const DAY = 86_400_000;
  const velha = { ...game('velha', 0), date: Date.now() - 31 * DAY };
  const velhaSalva = { ...game('velha-salva', 0), date: Date.now() - 400 * DAY, keep: true, keepAt: 5 };
  // o celular ainda tem a partida 'x' que o PC apagou
  const pc = base({ games: [game('a', 1), velhaSalva], trash: { x: Date.now() } });
  const cel = base({ games: [game('x', 2), game('a', 1), velha] });
  const m = mergeSaves(pc, cel);
  assert.deepEqual(m.games.map((g: any) => g.id).sort(), ['a', 'velha-salva']);
  assert.ok(m.trash.x);
  // "salvar para sempre" vale a mudança mais recente, de qualquer aparelho
  const p2 = base({ games: [{ ...game('a', 1), keep: true, keepAt: 100 }] });
  const c2 = base({ games: [{ ...game('a', 1), keep: false, keepAt: 200 }] });
  assert.equal(mergeSaves(p2, c2).games[0].keep, false);
  assert.equal(mergeSaves(c2, p2).games[0].keep, false);
  // contagem regressiva e limpeza local
  assert.equal(daysLeft({ ...game('n', 0), date: Date.now() - 10 * DAY } as any), 20);
  assert.equal(daysLeft(velhaSalva as any), null);
  const s = recycle(base({ games: [game('a', 1), velha, velhaSalva], trash: { antigo: Date.now() - 90 * DAY } }));
  assert.deepEqual(s.games.map((g: any) => g.id), ['a', 'velha-salva']);
  assert.equal(s.trash.antigo, undefined);
  // tirada dos salvos hoje: ganha mais 30 dias, mesmo sendo antiga
  const solta = { ...velhaSalva, keep: false, keepAt: Date.now() };
  assert.equal(daysLeft(solta as any), 30);
  assert.equal(recycle(base({ games: [solta] })).games.length, 1);
});

test('skins conquistadas e placar online nunca se perdem ao juntar', () => {
  const pc = base({ unlocked: { oculos: 50, festa: 70 }, onlineStats: { w: 3, d: 1, l: 2 }, savedAt: 10 });
  const cel = base({ unlocked: { festa: 60, pato: 80 }, onlineStats: { w: 1, d: 4, l: 0 }, savedAt: 20 });
  const m = mergeSaves(pc, cel);
  assert.deepEqual(m.unlocked, { oculos: 50, festa: 60, pato: 80 });
  assert.deepEqual(m.onlineStats, { w: 3, d: 4, l: 2 });
  // save antigo, sem os campos novos
  const old = mergeSaves(base(), base({ savedAt: 5 }));
  assert.deepEqual(old.unlocked, {});
  assert.deepEqual(old.onlineStats, { w: 0, d: 0, l: 0 });
});
