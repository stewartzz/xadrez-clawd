// Mensagens entre jogadores: tipos e regras sem rede (testáveis).
import type { TC } from '../online/room';
import type { Look } from '../sync/social';

export type InviteState = 'pending' | 'accepted' | 'declined' | 'canceled' | 'expired';
export interface DmInvite { code: string; tc: TC | null }
export interface DmMsg {
  id: number; mine: boolean; kind: 'text' | 'invite'; body: string; invite: DmInvite | null;
  state: InviteState | null; at: string; read: boolean;
  /** só no aparelho: enviando / falhou */
  pending?: boolean; failed?: boolean;
}
export interface DmPeer { username: string; name: string; look: Look; inbox: string | null; blocked: boolean }
export interface DmThread extends DmPeer { last: DmMsg; unread: number }

export const INVITE_MS = 10 * 60_000;
export const TYPING_MS = 5000;
export const TYPING_EVERY_MS = 3000;
export const MAX_LEN = 300;
export const inboxTopic = (inbox: string) => `xadrezclawd/v1/dm/${inbox}`;

export function inviteState(m: DmMsg, now = Date.now()): InviteState | null {
  if (m.kind !== 'invite') return null;
  const s = m.state ?? 'pending';
  return s === 'pending' && now - Date.parse(m.at) >= INVITE_MS ? 'expired' : s;
}

/** Junta por id (a versão de `b` vence), em ordem; as locais (id < 0) ficam no fim. */
export function mergeMsgs(a: DmMsg[], b: DmMsg[]): DmMsg[] {
  const by = new Map<number, DmMsg>();
  for (const m of a) by.set(m.id, m);
  for (const m of b) by.set(m.id, m);
  const all = [...by.values()];
  return [...all.filter((m) => m.id > 0).sort((x, y) => x.id - y.id), ...all.filter((m) => m.id < 0)];
}

export const totalUnread = (t: DmThread[]) => t.reduce((n, x) => n + (x.blocked ? 0 : x.unread), 0);

export class TypingClock {
  private until = new Map<string, number>();
  hit(user: string, now = Date.now()) { this.until.set(user, now + TYPING_MS); }
  clear(user: string) { this.until.delete(user); }
  isTyping(user: string, now = Date.now()) { return (this.until.get(user) ?? 0) > now; }
}

export type Ping = { k: 'new' } | { k: 'typing'; from: string };
export function parsePing(raw: string, known: Set<string>): Ping | null {
  try {
    const p = JSON.parse(raw);
    if (p?.k === 'new') return { k: 'new' };
    if (p?.k === 'typing' && typeof p.from === 'string' && known.has(p.from)) return { k: 'typing', from: p.from };
  } catch { /* */ }
  return null;
}

const STATE_TXT: Record<InviteState, string> = { pending: '', accepted: ' (aceito)', declined: ' (recusado)', canceled: ' (cancelado)', expired: ' (expirou)' };
export function preview(m: DmMsg, now = Date.now()): string {
  const who = m.mine ? 'você: ' : '';
  if (m.kind === 'invite') { const s = inviteState(m, now)!; return s === 'pending' && !m.mine ? 'convite para jogar' : `${who}convite${STATE_TXT[s]}`; }
  return who + m.body;
}
