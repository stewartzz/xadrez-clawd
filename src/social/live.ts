// Quem está online agora (só com conta): com o jogo aberto, avisa a cada ~45 s e traz quem também está.
import { useEffect, useState } from 'preact/hooks';
import { call, cloudInfo, onCloud, SUPABASE_URL, SUPABASE_KEY } from '../sync/cloud';
import { cleanLive, LIVE_EVERY_MS, type LiveSt, type LiveState } from './liveData';

export * from './liveData';

const EMPTY: LiveState = { on: false, hide: false, list: [], loaded: false };
let st: LiveState = EMPTY;
const subs = new Set<() => void>();
let status: LiveSt = 'livre';
let user = '';
let timer = 0;
let gen = 0;

function set(p: Partial<LiveState>) { st = { ...st, ...p }; subs.forEach((f) => f()); }
export const liveState = () => st;
export function useLive(): LiveState {
  const [, f] = useState(0);
  useEffect(() => { const h = () => f((x) => x + 1); subs.add(h); return () => { subs.delete(h); }; }, []);
  return st;
}
export const isLive = (username: string) => st.list.some((p) => p.username === username);

export async function refreshLive() {
  if (!user || document.visibilityState !== 'visible') return;
  const g = gen;
  try {
    const r = await call('/rest/v1/rpc/live_ping', { method: 'POST', auth: true, body: JSON.stringify({ p_st: status }) });
    if (g === gen && user) set({ ...cleanLive(r), loaded: true });
  } catch { /* sem rede: tenta na próxima */ }
}

/** Saiu do jogo (minimizou, fechou, saiu da conta): some da lista na hora, sem esperar. */
export function liveOff() {
  const s = cloudInfo().session;
  if (!s || !user) return;
  fetch(SUPABASE_URL + '/rest/v1/rpc/live_ping', {
    method: 'POST', keepalive: true,
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + s.access, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_st: 'off' }),
  }).catch(() => { /* o servidor tira sozinho depois de ~100 s */ });
}

export function startLive() {
  const sync = () => {
    const u = cloudInfo().session?.username ?? '';
    if (u === user) return;
    user = u; gen++;
    clearInterval(timer);
    st = { ...EMPTY, on: !!u }; subs.forEach((f) => f());
    if (!u) return;
    void refreshLive();
    // de novo logo depois: numa conta nova o perfil público só existe depois da 1ª sincronização
    window.setTimeout(() => void refreshLive(), 8000);
    timer = window.setInterval(() => void refreshLive(), LIVE_EVERY_MS);
  };
  onCloud(sync);
  sync();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void refreshLive(); else liveOff(); });
  window.addEventListener('pagehide', liveOff);
}

export function setLiveStatus(s: LiveSt) {
  if (s === status) return;
  status = s;
  void refreshLive();
}

export async function setLiveHide(on: boolean) {
  set({ hide: on });
  await call('/rest/v1/rpc/live_set_hide', { method: 'POST', auth: true, body: JSON.stringify({ p_on: on }) });
  void refreshLive();
}
