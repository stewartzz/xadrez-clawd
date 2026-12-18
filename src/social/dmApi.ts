// Chamadas das funções dm_* do Supabase (sempre com login).
import { call } from '../sync/cloud';
import type { DmMsg, DmPeer, DmThread, DmInvite } from './dm';
import type { Look } from '../sync/social';

const rpc = (f: string, body: unknown = {}) => call('/rest/v1/rpc/' + f, { method: 'POST', auth: true, body: JSON.stringify(body) });

export const dmMe = (): Promise<{ inbox: string; open: boolean }> => rpc('dm_me');
export const dmThreads = (): Promise<DmThread[]> => rpc('dm_threads').then((r) => r ?? []);
export const dmHistory = (peer: string, before?: number): Promise<{ peer: DmPeer; msgs: DmMsg[] }> =>
  rpc('dm_history', { p_peer: peer, p_before: before ?? null, p_lim: 50 });
export const dmSendText = (peer: string, body: string): Promise<{ msg: DmMsg; inbox: string }> => rpc('dm_send', { p_peer: peer, p_kind: 'text', p_body: body, p_invite: null });
export const dmSendInvite = (peer: string, invite: DmInvite): Promise<{ msg: DmMsg; inbox: string }> => rpc('dm_send', { p_peer: peer, p_kind: 'invite', p_body: '', p_invite: invite });
export const dmRead = (peer: string) => rpc('dm_read', { p_peer: peer });
export const dmAnswer = (id: number, accept: boolean): Promise<{ msg: DmMsg; inbox: string }> => rpc('dm_answer', { p_id: id, p_accept: accept });
export const dmCancel = (id: number): Promise<{ msg: DmMsg; inbox: string } | null> => rpc('dm_cancel', { p_id: id });
export const dmBlock = (peer: string, on: boolean) => rpc('dm_block', { p_peer: peer, p_on: on });
export const dmFind = (q: string): Promise<{ username: string; name: string; look: Look }[]> => rpc('dm_find', { p_q: q }).then((r) => r ?? []);
export const dmSetOpen = (on: boolean) => rpc('dm_set_open', { p_on: on });
export const dmDeviceRegister = (key: string) => rpc('dm_device_register', { p_key: key });
export const dmDeviceForget = (key: string) => rpc('dm_device_forget', { p_key: key });
