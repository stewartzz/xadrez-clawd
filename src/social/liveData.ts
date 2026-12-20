// Online agora: tipos e regras puras (sem rede), para testar.
import type { Look } from '../sync/social';

export type LiveSt = 'livre' | 'partida' | 'online';
export interface LivePeer { username: string; name: string; look: Look; st: LiveSt; or: number }
export interface LiveState { on: boolean; hide: boolean; list: LivePeer[]; loaded: boolean }
export const LIVE_EVERY_MS = 45_000;

/** O que você está fazendo, pela tela aberta. */
export function liveStatusOf(route: string[]): LiveSt {
  if (route[0] === 'partida') return 'partida';
  if (route[0] === 'online' && route[1]) return 'online';
  return 'livre';
}
export const liveLabel = (st: LiveSt) => (st === 'partida' ? 'jogando contra o Clawd' : st === 'online' ? 'numa partida online' : 'no jogo agora');
/** Lista do servidor → só o que é válido (o servidor é de confiança, mas um jogo velho pode mandar algo estranho). */
export function cleanLive(r: any): { hide: boolean; list: LivePeer[] } {
  const list = Array.isArray(r?.list) ? r.list : [];
  return {
    hide: !!r?.hide,
    list: list.filter((p: any) => p && typeof p.username === 'string').map((p: any) => ({
      username: p.username, name: typeof p.name === 'string' ? p.name : '', look: p.look ?? {},
      st: p.st === 'partida' || p.st === 'online' ? p.st : 'livre', or: typeof p.or === 'number' ? p.or : 0,
    })),
  };
}
