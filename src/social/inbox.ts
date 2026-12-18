// Caixa de mensagens: liga com a conta, escuta o "toque" MQTT e busca o que é novo.
import { useEffect, useState } from 'preact/hooks';
import { Mqtt } from '../online/mqtt';
import { brokers, Room, type TC } from '../online/room';
import { cloudInfo, onCloud } from '../sync/cloud';
import { update } from '../store';
import { go, toast } from '../ui/common';
import { myPlayer } from '../online/me';
import * as api from './dmApi';
import { inboxTopic, mergeMsgs, parsePing, totalUnread, TypingClock, TYPING_EVERY_MS, type DmMsg, type DmPeer, type DmThread } from './dm';

export interface Conv { peer: string; info: DmPeer | null; msgs: DmMsg[]; more: boolean; loading: boolean; error?: string }
/** Janelinha flutuante (estilo chat do Google): uma conversa (ou a lista, peer null), aberta ou minimizada. */
export interface Dock { peer: string | null; min: boolean }
export interface InboxState { on: boolean; me: { inbox: string; open: boolean } | null; threads: DmThread[]; conv: Conv | null; dock: Dock | null; unread: number; v: number }

const EMPTY: InboxState = { on: false, me: null, threads: [], conv: null, dock: null, unread: 0, v: 0 };
let st: InboxState = EMPTY;
const subs = new Set<() => void>();
const newSubs = new Set<(t: DmThread) => void>();
export const typing = new TypingClock();
let mq: Mqtt | null = null;
let poll = 0;
let user = '';
let firstLoad = true;
let localId = -1;
let lastTypingSent = 0;
const typingTimers = new Map<string, number>();

function set(p: Partial<InboxState>) {
  st = { ...st, ...p, v: st.v + 1 };
  st.unread = totalUnread(st.threads);
  subs.forEach((f) => f());
}
export const inboxState = () => st;
export function useInbox(): InboxState {
  const [, f] = useState(0);
  useEffect(() => { const h = () => f((x) => x + 1); subs.add(h); return () => { subs.delete(h); }; }, []);
  return st;
}
/** Mensagem nova recebida (para o pop-up). */
export function onDmNew(f: (t: DmThread) => void) { newSubs.add(f); return () => { newSubs.delete(f); }; }

export function startInbox() {
  const sync = () => {
    const u = cloudInfo().session?.username ?? '';
    if (u === user) return;
    stop();
    if (u) void boot(u);
  };
  onCloud(sync);
  sync();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && st.on) void refresh(); });
}

async function boot(u: string) {
  user = u; firstLoad = true;
  set({ on: true });
  try {
    const me = await api.dmMe();
    if (user !== u) return;
    set({ me });
    connect(me.inbox);
  } catch { /* sem rede: a busca periódica tenta de novo */ }
  await refresh();
  poll = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 30_000);
}

function stop() {
  user = '';
  clearInterval(poll);
  mq?.close();
  mq = null;
  st = { ...EMPTY, v: st.v + 1 };
  subs.forEach((f) => f());
}

function connect(inbox: string) {
  mq = new Mqtt({
    url: brokers()[0].url,
    onMessage: (m) => {
      const ping = parsePing(m.payload, new Set(st.threads.filter((t) => !t.blocked).map((t) => t.username).concat(st.conv && !st.conv.info?.blocked ? [st.conv.peer] : [])));
      if (!ping) return;
      if (ping.k === 'new') { void refresh(); if (st.conv) void loadConv(st.conv.peer, true); }
      else typingHit(ping.from);
    },
  });
  mq.subscribe(inboxTopic(inbox), 0);
}

function typingHit(from: string) {
  typing.hit(from);
  set({});
  clearTimeout(typingTimers.get(from));
  typingTimers.set(from, window.setTimeout(() => set({}), 5100));
}

function ping(inbox: string | null | undefined, body: object) {
  if (inbox && mq) mq.publish(inboxTopic(inbox), JSON.stringify(body), { qos: 0 });
}

/** Busca as conversas; avisa o que chegou de novo. */
export async function refresh() {
  if (!st.on) return;
  let threads: DmThread[];
  try { threads = await api.dmThreads(); } catch { return; }
  const before = new Map(st.threads.map((t) => [t.username, t.last.id]));
  const fresh = threads.filter((t) => !t.last.mine && !t.blocked && t.unread > 0 && (before.get(t.username) ?? 0) < t.last.id);
  set({ threads });
  if (!firstLoad) for (const t of fresh) { typing.clear(t.username); if (st.conv?.peer !== t.username) newSubs.forEach((f) => f(t)); }
  firstLoad = false;
  const open = st.conv;
  if (open && threads.some((t) => t.username === open.peer && t.last.id !== open.msgs.filter((m) => m.id > 0).at(-1)?.id)) await loadConv(open.peer, true);
}

/** Abre (ou recarrega) a conversa com alguém. */
export async function loadConv(peer: string, quiet = false) {
  peer = peer.toLowerCase();
  const same = st.conv?.peer === peer;
  if (!same || !quiet) set({ conv: { peer, info: same ? st.conv!.info : null, msgs: same ? st.conv!.msgs : [], more: false, loading: !same } });
  try {
    const h = await api.dmHistory(peer);
    if (st.conv?.peer !== peer) return;
    set({ conv: { peer, info: h.peer, msgs: mergeMsgs(st.conv.msgs, [...h.msgs].reverse()), more: h.msgs.length >= 50, loading: false } });
    const t = st.threads.find((x) => x.username === peer);
    if (h.msgs.some((m) => !m.mine && !m.read)) {
      await api.dmRead(peer).catch(() => {});
      if (t) set({ threads: st.threads.map((x) => (x.username === peer ? { ...x, unread: 0 } : x)) });
      ping(h.peer.inbox, { k: 'new' }); // o outro vê o "visto"
    }
  } catch (e: any) {
    if (st.conv?.peer === peer) set({ conv: { ...st.conv, loading: false, error: e?.message || 'Não deu para abrir a conversa.' } });
  }
}
export function closeConv() { if (st.conv) set({ conv: null }); }

/** Abre a janelinha: numa conversa (peer) ou na lista de conversas (null). */
export function openDock(peer: string | null, min = false) { set({ dock: { peer: peer ? peer.toLowerCase() : null, min } }); }
export function minimizeDock(min: boolean) { if (st.dock) set({ dock: { ...st.dock, min } }); }
export function closeDock() { if (st.dock) set({ dock: null }); }

export async function loadOlder() {
  const c = st.conv;
  const oldest = c?.msgs.find((m) => m.id > 0)?.id;
  if (!c || !oldest) return;
  const h = await api.dmHistory(c.peer, oldest);
  if (st.conv?.peer !== c.peer) return;
  set({ conv: { ...st.conv, msgs: mergeMsgs(st.conv.msgs, [...h.msgs].reverse()), more: h.msgs.length >= 50 } });
}

function putMsg(peer: string, m: DmMsg, replaceId?: number) {
  if (st.conv?.peer !== peer) return;
  const msgs = st.conv.msgs.filter((x) => x.id !== replaceId);
  set({ conv: { ...st.conv, msgs: mergeMsgs(msgs, [m]) } });
}

export async function sendText(peer: string, text: string) {
  const body = text.trim().slice(0, 300);
  if (!body) return;
  const tmp: DmMsg = { id: localId--, mine: true, kind: 'text', body, invite: null, state: null, at: new Date().toISOString(), read: false, pending: true };
  putMsg(peer, tmp);
  lastTypingSent = 0;
  try {
    const r = await api.dmSendText(peer, body);
    putMsg(peer, r.msg, tmp.id);
    ping(r.inbox, { k: 'new' });
    void refresh();
  } catch (e: any) {
    putMsg(peer, { ...tmp, pending: false, failed: true }, tmp.id);
    toast(e?.message || 'Não deu para mandar.');
  }
}
export function retry(peer: string, m: DmMsg) {
  if (st.conv?.peer === peer) set({ conv: { ...st.conv, msgs: st.conv.msgs.filter((x) => x.id !== m.id) } });
  void sendText(peer, m.body);
}

/** No máximo um toque de "digitando" a cada 3 s. */
export function sendTyping(peer: string) {
  const now = Date.now();
  if (now - lastTypingSent < TYPING_EVERY_MS) return;
  lastTypingSent = now;
  const inbox = st.conv?.peer === peer ? st.conv.info?.inbox : st.threads.find((t) => t.username === peer)?.inbox;
  ping(inbox, { k: 'typing', from: user });
}

/** Convites que eu mandei, por sala (para cancelar se eu sair da sala). */
const myInvites = new Map<string, number>();

export async function sendInvite(peer: string, tc: TC | null) {
  let room: Room;
  try { room = await Room.create(myPlayer(), { tc, color: 'r', listed: false }, () => { /* a tela da sala assume */ }); }
  catch { toast('Não consegui criar a sala. Confira a internet.'); return; }
  update((s) => { s.online.room = room.code; });
  try {
    const r = await api.dmSendInvite(peer, { code: room.code, tc });
    myInvites.set(room.code, r.msg.id);
    ping(r.inbox, { k: 'new' });
    go('online/' + room.code);
  } catch (e: any) {
    room.leave();
    update((s) => { s.online.room = null; });
    toast(e?.message || 'Não deu para mandar o convite.');
  }
}

export async function answerInvite(m: DmMsg, accept: boolean) {
  try {
    const r = await api.dmAnswer(m.id, accept);
    if (st.conv) putMsg(st.conv.peer, r.msg, m.id);
    ping(r.inbox, { k: 'new' });
    void refresh();
    if (accept && m.invite) go('online/' + m.invite.code);
  } catch (e: any) {
    toast(e?.message || 'Esse convite não vale mais.');
    void refresh();
    if (st.conv) void loadConv(st.conv.peer, true);
  }
}

export async function cancelInvite(id: number) {
  try {
    const r = await api.dmCancel(id);
    if (r) { if (st.conv) putMsg(st.conv.peer, r.msg, id); ping(r.inbox, { k: 'new' }); }
  } catch { /* */ }
}
/** A sala onde eu esperava o amigo fechou: o convite deixa de valer. */
export function cancelInviteForRoom(code: string) {
  const id = myInvites.get(code);
  if (id) { myInvites.delete(code); void cancelInvite(id); }
}

export async function setBlocked(peer: string, on: boolean) {
  try {
    await api.dmBlock(peer, on);
    toast(on ? 'Bloqueado. Essa pessoa não te manda mais nada.' : 'Desbloqueado.');
    await refresh();
    if (st.conv?.peer === peer) await loadConv(peer, true);
  } catch (e: any) { toast(e?.message || 'Não deu.'); }
}

export async function setOpen(on: boolean) {
  await api.dmSetOpen(on);
  if (st.me) set({ me: { ...st.me, open: on } });
}
