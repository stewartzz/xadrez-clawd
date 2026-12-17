// Ranking, perfis públicos, Elo online e partidas publicadas (Supabase).
// O Elo online é calculado só no servidor: os dois aparelhos avisam o começo e o resultado da partida.
import { useEffect, useState } from 'preact/hooks';
import { call, cloudInfo, onCloud } from './cloud';
import type { GameRecord } from '../store';
import type { Accessory } from '../data/bots';

export type RankKind = 'online' | 'bot' | 'puzzle';
export interface Look { color?: string; acc?: Accessory }
export interface RankRow { username: string; name: string; look: Look; rating: number; w: number; d: number; l: number }
export interface RecentGame { at: string; color: 'w' | 'b'; opp: string | null; result: string; reason: string; status: 'rated' | 'disputed'; plies: number; before: number | null; after: number | null }
export interface PublishedItem { id: string; title: string; at: string; game: Partial<GameRecord> & { plies?: number } }
export interface PlayerProfile {
  username: string; name: string; look: Look; bio: string; joined: string; seen: string; me: boolean; hidden: boolean;
  bot: { rating: number | null; w: number; d: number; l: number };
  puzzle: number | null;
  online: { rating: number; peak: number; w: number; d: number; l: number; rank: number | null };
  recent: RecentGame[];
  published: PublishedItem[];
}

const logged = () => !!cloudInfo().session;
const rpc = (f: string, body: unknown, needAuth = false) =>
  call('/rest/v1/rpc/' + f, { method: 'POST', auth: needAuth || logged(), body: JSON.stringify(body) });

export const fetchRanking = (kind: RankKind, lim = 100): Promise<RankRow[]> => rpc('ranking', { kind, lim }).then((r) => r ?? []);
export const fetchProfile = (uname: string): Promise<PlayerProfile | null> => rpc('player_profile', { uname }).then((r) => r || null);
export const setProfile = (hidden: boolean | null, bio: string | null) => rpc('profile_set', { p_hidden: hidden, p_bio: bio }, true);

// ------------------------------------------------------------ Elo online
let myOnline: number | undefined;
const ratingSubs = new Set<() => void>();
export const onlineRatingCached = () => myOnline;
function setMyOnline(r: number | undefined) { myOnline = r; ratingSubs.forEach((f) => f()); }
export async function refreshMyOnline() {
  const u = cloudInfo().session?.username;
  if (!u) { setMyOnline(undefined); return; }
  try { const p = await fetchProfile(u); setMyOnline(p?.online.rating); } catch { /* sem internet */ }
}
export function useMyOnline() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); ratingSubs.add(f); if (myOnline === undefined) void refreshMyOnline(); return () => { ratingSubs.delete(f); }; }, []);
  return myOnline;
}
onCloud(() => { if (!cloudInfo().session) setMyOnline(undefined); });

const started = new Set<string>();
export async function reportStart(key: string, color: 'w' | 'b', opp: string) {
  if (!logged() || started.has(key)) return;
  started.add(key);
  try { await rpc('report_start', { game_key: key, color, opp }, true); } catch { started.delete(key); }
}
export interface ReportResult { status: 'rated' | 'pending' | 'disputed'; before?: number; after?: number }
export async function reportOnline(o: { key: string; color: 'w' | 'b'; opp: string; result: string; reason: string; moves: string[]; tc: unknown }): Promise<ReportResult | null> {
  if (!logged()) return null;
  for (let i = 0; i < 3; i++) {
    try {
      const r: ReportResult = await rpc('report_online', { game_key: o.key, color: o.color, opp: o.opp, result: o.result, reason: o.reason.slice(0, 40), moves: o.moves, tc: o.tc ?? null }, true);
      if (r?.after != null) setMyOnline(r.after);
      return r;
    } catch { await new Promise((res) => setTimeout(res, 1500 * (i + 1))); }
  }
  return null;
}

// ------------------------------------------------------------ partidas publicadas
let pubMap: Map<string, string> | null = null; // id da partida no aparelho → id publicado
let pubLoading: Promise<void> | null = null;
const pubSubs = new Set<() => void>();
const pubEmit = () => pubSubs.forEach((f) => f());
onCloud(() => { if (!cloudInfo().session && pubMap) { pubMap = null; pubEmit(); } });

export function loadPublished(force = false): Promise<void> {
  const s = cloudInfo().session;
  if (!s) return Promise.resolve();
  if (pubLoading && !force) return pubLoading;
  pubLoading = (async () => {
    try {
      const rows: { id: string; local_id: string }[] = await call(`/rest/v1/published_games?select=id,local_id&user_id=eq.${s.userId}`, { auth: true });
      pubMap = new Map(rows.map((r) => [r.local_id, r.id]));
      pubEmit();
    } catch { pubLoading = null; }
  })();
  return pubLoading;
}
export function usePublished(): Map<string, string> | null {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); pubSubs.add(f); void loadPublished(); return () => { pubSubs.delete(f); }; }, []);
  return pubMap;
}

/** O que vai para o perfil: a partida sem a análise guardada e sem o código da sala. */
function publicCopy(g: GameRecord) {
  const { review: _r, keep: _k, keepAt: _ka, online, ...rest } = g;
  return { ...rest, ...(online ? { online: { name: online.name, rating: online.rating, color: online.color, acc: online.acc } } : {}) };
}
export async function publishGame(g: GameRecord, title: string) {
  const rows = await call('/rest/v1/published_games', {
    method: 'POST', auth: true, headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ local_id: g.id.slice(0, 60), title: title.trim().slice(0, 80), game: publicCopy(g) }),
  });
  pubMap ??= new Map();
  pubMap.set(g.id, rows[0].id);
  pubEmit();
}
export async function unpublishGame(localId: string) {
  const id = pubMap?.get(localId);
  if (!id) return;
  await call(`/rest/v1/published_games?id=eq.${id}`, { method: 'DELETE', auth: true });
  pubMap!.delete(localId);
  pubEmit();
}
export interface FeedItem extends PublishedItem { owner: string; owner_name: string; look: Look }
/** Últimas partidas publicadas por todo mundo (só de perfis visíveis). */
export const fetchFeed = (before?: string, lim = 40): Promise<FeedItem[]> => rpc('published_feed', { lim, before: before ?? null }).then((r) => r ?? []);
export interface PublishedFull { id: string; title: string; created_at: string; game: GameRecord; owner: string | null; owner_name: string | null }
export async function fetchPublished(id: string): Promise<PublishedFull | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  return (await rpc('published_game', { pid: id })) || null;
}
