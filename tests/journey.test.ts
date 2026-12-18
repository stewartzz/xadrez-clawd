import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { STAGES, CHAPTERS, stageFen, starsFor, myMoveCount, materialFor, isOpen, nextStage, starCount, totalStars, chapterDone } from '../src/data/journey';
import { BOTS, BOSS_BOTS } from '../src/data/bots';
import { mergeSaves } from '../src/sync/merge';
import { coinParts } from '../src/data/shop';

const base = (over: any = {}): any => ({
  v: 1, name: '', onboarded: true, rating: 400, rd: 350, ratingHistory: [], puzzleRating: 600, puzzleRd: 350, puzzleHistory: [],
  puzzleStreak: 0, puzzleBestStreak: 0, games: [], current: null, botStats: {}, lessons: {}, activity: {}, mistakes: [],
  settings: { theme: 'auto', persona: 'gentil', skins: {}, board: 'claude' }, rushBest: 0,
  online: { id: 'x', color: '#D97757', acc: 'none', room: null, tc: '10+5', side: 'r', listed: false }, savedAt: 0, ...over,
});

test('todas as fases têm posição válida, bot existente e objetivo coerente', () => {
  const ids = new Set<string>();
  for (const st of STAGES) {
    assert.ok(!ids.has(st.id), `id repetido ${st.id}`); ids.add(st.id);
    assert.ok([...BOTS, ...BOSS_BOTS].some((b) => b.id === st.bot), `bot ${st.bot}`);
    assert.ok(CHAPTERS[st.ch - 1], `capítulo ${st.ch}`);
    const c = new Chess(stageFen(st)); // lança se a FEN for inválida
    assert.ok(!c.isGameOver(), `${st.id} já começa terminada`);
    assert.ok(c.moves().length > 0);
    if (st.goal === 'survive') assert.ok(st.survive && st.survive > 0, st.id);
    else assert.ok(st.par && st.par > 0, st.id);
  }
  // cada capítulo termina num chefão
  for (const ch of CHAPTERS) assert.ok(STAGES.filter((s) => s.ch === ch.n).at(-1)!.boss, `chefão do capítulo ${ch.n}`);
});

test('estrelas: objetivo, rapidez e sem capivarada', () => {
  const st = STAGES.find((s) => s.goal === 'win' && s.par)!;
  const fen = stageFen(st);
  const o = { cleared: true, myMoves: st.par!, slips: 0, startFen: fen, endFen: fen };
  assert.equal(starsFor(st, o), 7);
  assert.equal(starsFor(st, { ...o, myMoves: st.par! + 1 }), 5);
  assert.equal(starsFor(st, { ...o, slips: 2 }), 3);
  assert.equal(starsFor(st, { ...o, cleared: false }), 0);
  const sv = STAGES.find((s) => s.goal === 'survive')!;
  const sf = stageFen(sv);
  // aguentar: a 2ª estrela é não ficar com menos material do que no começo
  assert.equal(starsFor(sv, { cleared: true, myMoves: 20, slips: 1, startFen: sf, endFen: sf }), 3);
  const lost = sf.replace(sv.color === 'w' ? 'Q' : 'q', '1');
  assert.ok(materialFor(lost, sv.color) < materialFor(sf, sv.color));
  assert.equal(starsFor(sv, { cleared: true, myMoves: 20, slips: 1, startFen: sf, endFen: lost }), 1);
});

test('lances seus dependem de quem começa', () => {
  const w = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  assert.equal(myMoveCount(w, 'w', 1), 1);
  assert.equal(myMoveCount(w, 'w', 2), 1);
  assert.equal(myMoveCount(w, 'b', 1), 0);
  assert.equal(myMoveCount(w, 'b', 2), 1);
});

test('fases liberam em ordem e as estrelas juntam entre aparelhos', () => {
  const s0 = base();
  assert.ok(isOpen(s0, STAGES[0]));
  assert.ok(!isOpen(s0, STAGES[1]));
  assert.equal(nextStage(s0)!.id, STAGES[0].id);
  const s1 = base({ journey: { [STAGES[0].id]: 1 } });
  assert.ok(isOpen(s1, STAGES[1]));
  assert.equal(nextStage(s1)!.id, STAGES[1].id);
  const a = base({ journey: { '1-1': 1, '1-2': 4 }, savedAt: 1 });
  const b = base({ journey: { '1-1': 6, '1-3': 1 }, savedAt: 2 });
  const m = mergeSaves(a, b);
  assert.deepEqual(m.journey, { '1-1': 7, '1-2': 4, '1-3': 1 });
  assert.equal(starCount(7), 3);
  assert.equal(totalStars(m), 5);
  const all = base({ journey: Object.fromEntries(STAGES.filter((s) => s.ch === 1).map((s) => [s.id, 1])) });
  assert.ok(chapterDone(all, 1));
  assert.ok(!chapterDone(all, 2));
});

test('partidas da Jornada pagam pelas estrelas, não pelas estatísticas do bot', () => {
  const s = base({ coinClaims: { 'j:1-1:1': 20, 'j:1-1:2': 10, 'jc:1': 100 } });
  assert.equal(coinParts(s).extra, 130);
  assert.equal(coinParts(s).bots, 0);
});
