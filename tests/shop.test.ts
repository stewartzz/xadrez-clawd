import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUND_PACKS, CHECK_PACKS, coinsSpent, coinParts, coinBalance, coinsEarned, winCoins, WELCOME, ITEMS, ITEM, shownBoard, soundPack, wheelIds, WHEEL, FREE_WHEEL, WHEEL_MAX } from '../src/data/shop';
import { SOUNDS, renderSound } from '../src/ui/synth';
import { ROOM_EMOTES } from '../src/online/room';
import { isUnlocked } from '../src/data/unlocks';
import { mergeSaves } from '../src/sync/merge';
import { BOTS } from '../src/data/bots';
import { SKIN2 } from '../src/ui/skins2';

const base = (over: any = {}): any => ({
  v: 1, name: '', onboarded: true, rating: 400, rd: 350, ratingHistory: [], puzzleRating: 600, puzzleRd: 350, puzzleHistory: [],
  puzzleStreak: 0, puzzleBestStreak: 0, games: [], current: null, botStats: {}, lessons: {}, activity: {}, mistakes: [],
  settings: { theme: 'auto', persona: 'gentil', skins: {}, board: 'claude' }, rushBest: 0,
  online: { id: 'x', color: '#D97757', acc: 'none', room: null, tc: '10+5', side: 'r', listed: false }, savedAt: 0, ...over,
});

test('moedas saem do que o jogador já fez', () => {
  const b = BOTS[3];
  const s = base({
    botStats: { [b.id]: { w: 2, d: 1, l: 5 } },
    puzzleHistory: [{ id: 'a', ok: true, rating: 600, date: 1 }, { id: 'b', ok: false, rating: 600, date: 2 }, { id: 'c', ok: true, rating: 600, date: 3 }],
    lessons: { x: 3, y: 1 }, onlineStats: { w: 1, d: 1, l: 3 }, rushBest: 7, coinClaims: { 'jornada:1': 40 },
  });
  const p = coinParts(s);
  assert.equal(p.bots, 2 * winCoins(b.elo) + Math.ceil(winCoins(b.elo) / 2)); // derrota não dá moeda
  assert.equal(p.puzzles, 6);
  assert.equal(p.lessons, 20);
  assert.equal(p.online, 17);
  assert.equal(p.rush, 14);
  assert.equal(p.extra, 40);
  assert.equal(coinsEarned(s), WELCOME + p.bots + 6 + 20 + 17 + 14 + 40);
});

test('comprar desconta do saldo; o saldo nunca fica negativo', () => {
  const s = base({ owned: { 'skin:cauboi': { t: 1, c: 150 } } });
  assert.equal(coinBalance(s), 0); // só tem as 100 de boas-vindas
  assert.equal(coinBalance(base()), WELCOME);
});

test('skins e itens da loja só valem depois de comprados', () => {
  assert.ok(SKIN2.cauboi, 'a skin da loja é desenhável');
  assert.equal(isUnlocked('cauboi', base()), false);
  assert.equal(isUnlocked('cauboi', base({ owned: { 'skin:cauboi': { t: 1, c: 150 } } })), true);
  assert.equal(isUnlocked('glasses', base()), true); // clássica de graça
  assert.equal(isUnlocked('crown', base()), false); // clássica que passou para a loja
  assert.equal(isUnlocked('crown', base({ owned: { 'skin:crown': { t: 1, c: 0 } } })), true);
  const neon = base({ settings: { board: 'neon', soundPack: 'chip', skins: {} } });
  assert.equal(shownBoard(neon), 'claude');
  assert.equal(soundPack(neon), undefined);
  const paid = { ...neon, owned: { 'board:neon': { t: 1, c: 400 }, 'sound:chip': { t: 1, c: 200 } } };
  assert.equal(shownBoard(paid), 'neon');
  assert.equal(soundPack(paid), 'chip');
  assert.equal(shownBoard(base({ settings: { board: 'kraft', skins: {} } })), 'kraft'); // os de graça
});

test('catálogo: ids únicos, todo item tem preço', () => {
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
  for (const i of ITEMS) assert.ok(i.price > 0 && ITEM[i.id] === i, i.id);
});

test('compras e prêmios de dois aparelhos se juntam sem duplicar', () => {
  const pc = base({ owned: { 'skin:bruxa': { t: 5, c: 200 } }, coinClaims: { a: 10 }, solvedMax: 30, savedAt: 1 });
  const cel = base({ owned: { 'skin:bruxa': { t: 3, c: 200 }, 'fx:fogos': { t: 4, c: 300 } }, coinClaims: { a: 10, b: 5 }, solvedMax: 12, savedAt: 2 });
  const m = mergeSaves(pc, cel);
  assert.deepEqual(Object.keys(m.owned!).sort(), ['fx:fogos', 'skin:bruxa']);
  assert.equal(m.owned!['skin:bruxa'].t, 3);
  assert.deepEqual(m.coinClaims, { a: 10, b: 5 });
  assert.equal(m.solvedMax, 30);
  assert.deepEqual(mergeSaves(m, cel).owned, m.owned);
});

test('roleta: grátis + compradas, no máximo 6, só o que é seu', () => {
  const own = (ids: string[]) => Object.fromEntries(ids.map((id) => [`wheel:${id}`, { t: 1, c: 1 }]));
  assert.deepEqual(wheelIds(base()), FREE_WHEEL.map((f) => f.id));
  // compradas entram primeiro (das mais caras); corta em 6
  const s = base({ owned: own(['oculos', 'bravo', 'pensa', 'risada']) });
  const w = wheelIds(s);
  assert.equal(w.length, WHEEL_MAX);
  assert.deepEqual(w.slice(0, 4), ['oculos', 'bravo', 'pensa', 'risada']);
  // a escolha salva vale, mas o que não foi comprado (ou não existe) some
  const t = base({ owned: own(['gg']), settings: { ...base().settings, wheel: ['gg', 'oculos', 'nada', 'ops', 'gg'] } });
  assert.deepEqual(wheelIds(t), ['gg', 'ops']);
  // toda animação da roleta tem som, é aceita no online e está na lojinha
  for (const x of [...FREE_WHEEL, ...WHEEL]) {
    assert.ok(SOUNDS[`emo@${x.anim}`], x.id);
    assert.ok(ROOM_EMOTES.includes(x.anim), x.id);
  }
  for (const x of WHEEL) assert.ok(ITEM[`wheel:${x.id}`]);
});

test('Aceno: quem comprou como Saudação continua com ele, agora nos emotes', () => {
  const s = base({ owned: { 'hello:aceno': { t: 1, c: 150 } } });
  assert.ok(wheelIds(s).includes('aceno'));
  assert.equal(coinsSpent(s), 150); // não cobra de novo
  assert.equal(ITEMS.some((i) => i.kind === 'hello'), false);
});

test('efeitos de vitória têm som', () => {
  for (const k of ['confete', 'coracoes', 'estrelas', 'fogos', 'moedas']) assert.ok(SOUNDS[`fx@${k}`], k);
});

test('skins mais caras têm som', () => {
  for (const k of ['diamante', 'unicornio', 'nuvem', 'gatinho', 'crown']) assert.ok(SOUNDS[`skin@${k}`], k);
});

test('sons da roleta e das skins saem limpos (sem NaN, sem silêncio)', () => {
  for (const name of Object.keys(SOUNDS).filter((n) => n.includes('@'))) {
    const d = renderSound(name, 22050);
    let max = 0;
    for (const v of d) { assert.ok(Number.isFinite(v), name); max = Math.max(max, Math.abs(v)); }
    assert.ok(max > 0.1 && max <= 1, `${name}: pico ${max}`);
  }
});

test('cada pacote da lojinha tem todos os sons (peças, xeque e mate)', () => {
  for (const p of SOUND_PACKS) for (const n of ['moveSelf', 'moveOpp', 'capture', 'castle', 'premove']) assert.ok(SOUNDS[`${n}@${p.id}`], `${n}@${p.id}`);
  for (const p of CHECK_PACKS) for (const n of ['check', 'mate']) assert.ok(SOUNDS[`${n}@${p.id}`], `${n}@${p.id}`);
  const r = (id: string) => CHECK_PACKS.find((p) => p.id === id)?.r;
  assert.equal(r('espada'), 'lendaria');
  assert.equal(r('fanfarra'), 'epica');
});
