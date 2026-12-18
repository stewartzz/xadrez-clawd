import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteState, mergeMsgs, totalUnread, TypingClock, parsePing, preview, INVITE_MS, TYPING_MS, type DmMsg, type DmThread } from '../src/social/dm';

const msg = (id: number, over: Partial<DmMsg> = {}): DmMsg => ({ id, mine: false, kind: 'text', body: 'oi ' + id, invite: null, state: null, at: new Date(1_000_000 + id * 1000).toISOString(), read: false, ...over });
const thread = (u: string, unread: number, blocked = false): DmThread => ({ username: u, name: u, look: {}, inbox: null, last: msg(1), unread, blocked });

test('convite vence em 10 minutos; os outros estados ficam como estão', () => {
  const m = msg(1, { kind: 'invite', state: 'pending', invite: { code: 'ABC234', tc: null } });
  const t0 = Date.parse(m.at);
  assert.equal(inviteState(m, t0 + INVITE_MS - 1), 'pending');
  assert.equal(inviteState(m, t0 + INVITE_MS), 'expired');
  assert.equal(inviteState({ ...m, state: 'accepted' }, t0 + INVITE_MS * 3), 'accepted');
  assert.equal(inviteState(msg(2)), null);
});

test('juntar mensagens: sem duplicar, em ordem, a versão nova vence e as locais pendentes ficam', () => {
  const local = [msg(1), msg(2), { ...msg(-5), pending: true }];
  const remote = [{ ...msg(2), read: true }, msg(3)];
  const out = mergeMsgs(local, remote);
  assert.deepEqual(out.map((m) => m.id), [1, 2, 3, -5]);
  assert.equal(out.find((m) => m.id === 2)!.read, true);
});

test('não lidas somam as conversas, menos as bloqueadas', () => {
  assert.equal(totalUnread([thread('a', 2), thread('b', 3), thread('c', 4, true)]), 5);
});

test('digitando some 5 s depois do último toque', () => {
  const c = new TypingClock();
  c.hit('ana', 1000);
  assert.equal(c.isTyping('ana', 1000 + TYPING_MS - 1), true);
  assert.equal(c.isTyping('ana', 1000 + TYPING_MS), false);
  c.hit('ana', 2000); c.clear('ana');
  assert.equal(c.isTyping('ana', 2001), false);
});

test('toque: só "new" ou "typing" de alguém conhecido', () => {
  const known = new Set(['ana']);
  assert.deepEqual(parsePing('{"k":"new"}', known), { k: 'new' });
  assert.deepEqual(parsePing('{"k":"typing","from":"ana"}', known), { k: 'typing', from: 'ana' });
  assert.equal(parsePing('{"k":"typing","from":"zeca"}', known), null);
  assert.equal(parsePing('lixo', known), null);
  assert.equal(parsePing('{"k":"hack"}', known), null);
});

test('prévia da última mensagem', () => {
  assert.equal(preview(msg(1, { body: 'bora jogar' })), 'bora jogar');
  assert.equal(preview(msg(1, { mine: true, body: 'oi' })), 'você: oi');
  assert.equal(preview(msg(1, { kind: 'invite', state: 'pending', invite: { code: 'ABC234', tc: null } }), Date.parse(msg(1).at)), 'convite para jogar');
  assert.equal(preview(msg(1, { kind: 'invite', mine: true, state: 'accepted', invite: { code: 'ABC234', tc: null } })), 'você: convite (aceito)');
});
