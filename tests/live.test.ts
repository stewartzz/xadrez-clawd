import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveStatusOf, liveLabel, cleanLive } from '../src/social/liveData';

test('online agora: o que você está fazendo vem da tela', () => {
  assert.equal(liveStatusOf(['partida']), 'partida');
  assert.equal(liveStatusOf(['online', 'K7QX2M']), 'online');
  assert.equal(liveStatusOf(['online']), 'livre'); // escolhendo sala ainda não é partida
  assert.equal(liveStatusOf(['']), 'livre');
  assert.equal(liveStatusOf(['mensagens', 'bia']), 'livre');
  assert.equal(liveLabel('partida'), 'jogando contra o Clawd');
});

test('online agora: lista do servidor é limpa', () => {
  const r = cleanLive({ hide: 1, list: [{ username: 'ana', name: 'Ana', look: { color: '#D97757' }, st: 'online', or: 1250 }, { username: 5 }, null, { username: 'bia', st: '???' }] });
  assert.equal(r.hide, true);
  assert.deepEqual(r.list.map((p) => [p.username, p.st]), [['ana', 'online'], ['bia', 'livre']]);
  assert.deepEqual(cleanLive(null), { hide: false, list: [] });
});
