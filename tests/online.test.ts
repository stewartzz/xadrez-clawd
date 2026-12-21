import { parseClock, clockLabel, clockExplain, PLAIN, clockToTc, tcToClock } from '../src/data/clocks';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveGame, colorOf, canMate, parseCode, showCode, parseState, parseMeta, type Meta, type PState } from '../src/online/room';

const look = { color: '#D97757', acc: 'none' as const };
const meta: Meta = {
  v: 1, code: 'K7QX2M', host: { id: 'hostA', name: 'Ana', rating: 640, look }, guest: { id: 'guestB', name: 'Bia', rating: 700, look },
  tc: null, hostColor: 'w', colorChoice: 'w', listed: false, created: 0,
};
const st = (id: string, moves: string[], extra: Partial<PState> = {}): PState => ({ v: 1, id, g: 0, moves, left: null, mt: 0, claim: null, offer: null, t: 1, ...extra });

test('online: junta os lances dos dois jogadores', () => {
  const g = deriveGame(meta, [st('hostA', ['e2e4']), st('guestB', ['e2e4', 'e7e5'])]);
  assert.deepEqual(g.moves, ['e2e4', 'e7e5']);
  assert.equal(g.turn, 'w');
  assert.equal(g.result, null);
  assert.deepEqual(g.sans, ['e4', 'e5']);
  // um lance ilegal no meio é descartado (e tudo depois dele)
  const bad = deriveGame(meta, [st('hostA', ['e2e4', 'e7e5', 'e1e3'])]);
  assert.deepEqual(bad.moves, ['e2e4', 'e7e5']);
});

test('online: na divergência vale a versão de quem tinha a vez', () => {
  const g = deriveGame(meta, [st('hostA', ['e2e4', 'e7e5', 'g1f3']), st('guestB', ['e2e4', 'c7c5'])]);
  assert.deepEqual(g.moves, ['e2e4', 'c7c5']); // no lance 2 a vez era das pretas (Bia)
});

test('online: mate, desistência e tempo', () => {
  const fool = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  const m = deriveGame(meta, [st('hostA', fool.slice(0, 3)), st('guestB', fool)]);
  assert.equal(m.result?.r, '0-1');
  assert.equal(m.result?.why, 'xeque-mate');

  const resign = deriveGame(meta, [st('hostA', ['e2e4']), st('guestB', ['e2e4'], { claim: { kind: 'resign', r: '1-0', why: 'abandono', n: 1, by: 'guestB' } })]);
  assert.equal(resign.result?.r, '1-0');
  assert.equal(resign.result?.kind, 'resign');

  // desistência que chegou depois de um lance do outro: o lance não vale
  const late = deriveGame(meta, [st('hostA', ['e2e4', 'e7e5', 'g1f3']), st('guestB', ['e2e4', 'e7e5'], { claim: { kind: 'resign', r: '1-0', why: 'abandono', n: 2, by: 'guestB' } })]);
  assert.deepEqual(late.moves, ['e2e4', 'e7e5']);
  assert.equal(late.result?.r, '1-0');

  // vitória no tempo reivindicada contra quem estava sem conexão...
  const flag = st('hostA', ['e2e4', 'e7e5', 'g1f3'], { claim: { kind: 'flag', r: '1-0', why: 'tempo', n: 3, by: 'hostA' } });
  assert.equal(deriveGame(meta, [flag, st('guestB', ['e2e4', 'e7e5'])]).result?.r, '1-0');
  // ...não vale se o lance dele chegou (ele jogou a tempo)
  const moved = deriveGame(meta, [flag, st('guestB', ['e2e4', 'e7e5', 'g1f3', 'b8c6'])]);
  assert.equal(moved.result, null);
  assert.equal(moved.moves.length, 4);
});

test('online: cores trocam na revanche, códigos e validação', () => {
  assert.equal(colorOf(meta, 'hostA', 0), 'w');
  assert.equal(colorOf(meta, 'guestB', 0), 'b');
  assert.equal(colorOf(meta, 'hostA', 1), 'b');
  assert.equal(colorOf(meta, 'someone', 1), null);
  assert.equal(canMate('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'w'), false);
  assert.equal(canMate('4k3/8/8/8/8/8/8/2N1K3 w - - 0 1', 'w'), false);
  assert.equal(canMate('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'w'), true);
  assert.equal(parseCode('k7q-x2m'), 'K7QX2M');
  assert.equal(parseCode('https://stewartzz.github.io/xadrez-clawd/#/online/K7QX2M'), 'K7QX2M');
  assert.equal(parseCode('O0O0O0'), null);
  assert.equal(parseCode('ABC'), null);
  assert.equal(showCode('K7QX2M'), 'K7Q-X2M');
  assert.equal(parseState('{"v":1,"id":"x","g":0,"moves":["e2e4","<b>"],"left":null,"t":1}'), null);
  assert.equal(parseState('{"v":1,"id":"x","g":0,"moves":["e2e4"],"left":null,"t":1}')?.moves.length, 1);
  assert.equal(parseMeta(JSON.stringify({ ...meta, host: { ...meta.host, look: { color: 'red;x', acc: 'none' } } })), null);
  assert.equal(parseMeta(JSON.stringify(meta))?.code, 'K7QX2M');
});

test('online: o dono escolhe quem joga (lugares e partida g0)', async () => {
  const P = (id: string, acct?: string) => ({ id, name: id, rating: 500, look: { color: '#D97757', acc: 'none' as const }, ...(acct ? { acct } : {}) });
  const base: Meta = { v: 1, code: 'ABCDEF', host: P('dono'), guest: P('amigo'), tc: null, hostColor: 'w', colorChoice: 'w', listed: true, created: 1 };
  assert.equal(colorOf(base, 'dono', 0), 'w');
  assert.equal(colorOf(base, 'amigo', 0), 'b');
  // dono sai para assistir: amigo x visitante a partir da partida 3, amigo de brancas
  const m: Meta = { ...base, p: [P('amigo'), P('visita')], g0: 3, hostColor: 'b' };
  assert.equal(colorOf(m, 'amigo', 3), 'w');
  assert.equal(colorOf(m, 'visita', 3), 'b');
  assert.equal(colorOf(m, 'dono', 3), null);
  // estados antigos (g < g0) não valem: a partida nova começa vazia
  const old: PState = { v: 1, id: 'amigo', g: 2, moves: ['e2e4'], left: null, mt: 1, claim: null, offer: null, t: 1 };
  const g = deriveGame(m, [old]);
  assert.equal(g.g, 3);
  assert.equal(g.moves.length, 0);
  // validação: lugares repetidos ou marca de conta estranha são recusados
  assert.ok(parseMeta(JSON.stringify(m)));
  assert.equal(parseMeta(JSON.stringify({ ...m, p: [P('a'), P('a')] })), null);
  assert.equal(parseMeta(JSON.stringify({ ...base, host: P('dono', 'XYZ!') })), null);
  assert.ok(parseMeta(JSON.stringify({ ...base, host: P('dono', 'abc123') })));
});

test('relógio: "10+5" tem acréscimo, "10+0" não, "none" é sem relógio', () => {
  assert.deepEqual(parseClock('10+5'), { min: 10, inc: 5 });
  assert.deepEqual(parseClock('3+0'), { min: 3, inc: 0 });
  assert.equal(parseClock('none'), null);
  assert.equal(clockLabel(5, 0), '5 min');
  assert.equal(clockLabel(10, 5), '10+5');
  assert.match(clockExplain('10+5'), /\+5 segundos/);
  assert.match(clockExplain('3+0'), /só diminui/);
  assert.ok(PLAIN.some((c) => c.v === '3+0') && PLAIN.some((c) => c.v === '5+0') && PLAIN.some((c) => c.v === '10+0'));
});

test('relógio: ida e volta entre o seletor ("5+3") e a sala (ms)', () => {
  assert.deepEqual(clockToTc('5+3'), { base: 300000, inc: 3000 });
  assert.equal(clockToTc('none'), null);
  for (const v of ['3+0', '5+3', '10+5', '15+10', '30+0', 'none']) assert.equal(tcToClock(clockToTc(v)), v);
  // a sala com o relógio novo continua válida (o dono mudou as regras)
  assert.ok(parseMeta(JSON.stringify({ ...meta, tc: clockToTc('10+5'), colorChoice: 'r', hostColor: 'b' })));
});

test('lista de salas: some sem renovação, sem atividade há 20 min ou de versão antiga', async () => {
  const { freshLobby } = await import('../src/online/lobby');
  const now = 10_000_000_000;
  const host = { id: 'h', name: 'Ana', rating: 500, look };
  const e = (code: string, t: number, a?: number) => ({ v: 1 as const, code, host, tc: null, color: 'r' as const, t, ...(a !== undefined ? { a } : {}) });
  const got = freshLobby([
    e('VIVA22', now - 30_000, now - 60_000),        // renovada e com lance há 1 min
    e('PARADA', now - 30_000, now - 3 * 86400e3),   // renovada (aba esquecida aberta), mas parada há dias
    e('SUMIDA', now - 10 * 60_000, now - 10 * 60_000), // ninguém renova há 10 min
    e('ANTIGA', now - 30_000),                      // versão antiga: sem atividade
  ], now).map((x) => x.code);
  assert.deepEqual(got, ['VIVA22']);
});
