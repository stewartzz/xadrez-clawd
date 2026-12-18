// Junta dois saves (deste aparelho e da conta na nuvem) sem perder progresso.
// Regras: listas viram a união (sem repetir), contadores e estrelas ficam com o maior valor,
// e o que é "estado atual" (rating, ajustes, partida em andamento) vem do save mais recente.

import { recycle, type State, type GameRecord, type PuzzleAttempt, type MistakeCard } from '../store';

/** Quando o save foi mexido pela última vez (marcado a cada gravação local). */
export const stampOf = (s: Partial<State>) => (typeof s.savedAt === 'number' ? s.savedAt : 0);

function unionBy<T>(a: T[] = [], b: T[] = [], key: (x: T) => string, pick: (x: T, y: T) => T = (x) => x): T[] {
  const m = new Map<string, T>();
  for (const x of a) m.set(key(x), x);
  for (const y of b) { const k = key(y); const x = m.get(k); m.set(k, x ? pick(x, y) : y); }
  return [...m.values()];
}

function maxRecord<T extends Record<string, number>>(a: Record<string, T> = {}, b: Record<string, T> = {}): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const x = out[k];
    if (!x) { out[k] = v; continue; }
    const m = { ...x } as Record<string, number>;
    for (const [f, n] of Object.entries(v)) m[f] = Math.max(m[f] ?? 0, n);
    out[k] = m as T;
  }
  return out;
}

const lastT = (h: { t: number }[] = []) => (h.length ? h[h.length - 1].t : 0);
const lastDate = (h: PuzzleAttempt[] = []) => (h.length ? h[h.length - 1].date : 0);

/** Une `local` e `remote`. O resultado mantém o perfil online deste aparelho. */
export function mergeSaves(local: State, remote: Partial<State> | null | undefined): State {
  if (!remote || remote.v !== 1) return local;
  const r = remote as State;
  const newer = stampOf(r) > stampOf(local) ? r : local;

  // partidas apagadas em qualquer um dos dois: a lixeira é a união (vale a data mais recente)
  const trash: Record<string, number> = { ...(local.trash ?? {}) };
  for (const [id, t] of Object.entries(r.trash ?? {})) if (typeof t === 'number') trash[id] = Math.max(trash[id] ?? 0, t);
  const games = unionBy<GameRecord>(local.games, r.games, (g) => g.id, (x, y) => {
    const base = (y.review && !x.review) || (y.accuracy != null && x.accuracy == null) ? y : x;
    // "salvar para sempre": vale a mudança mais recente
    const k = (y.keepAt ?? 0) > (x.keepAt ?? 0) ? y : x;
    return k.keepAt ? { ...base, keep: k.keep, keepAt: k.keepAt } : base;
  })
    .filter((g) => !trash[g.id])
    .sort((x, y) => y.date - x.date);
  const puzzleHistory = unionBy<PuzzleAttempt>(local.puzzleHistory, r.puzzleHistory, (p) => `${p.id}@${p.date}`)
    .sort((x, y) => x.date - y.date)
    .slice(-3000);
  const ratingHistory = unionBy(local.ratingHistory, r.ratingHistory, (h) => String(h.t)).sort((x, y) => x.t - y.t);
  const mistakes = unionBy<MistakeCard>(local.mistakes, r.mistakes, (m) => m.id, (x, y) => (y.due > x.due ? y : x));

  // rating dos bots: o do save com a partida avaliada mais recente
  const ratingSrc = lastT(r.ratingHistory) > lastT(local.ratingHistory) ? r : local;
  const puzzleSrc = lastDate(r.puzzleHistory) > lastDate(local.puzzleHistory) ? r : local;

  const lessons: Record<string, number> = { ...(local.lessons || {}) };
  for (const [k, v] of Object.entries(r.lessons || {})) lessons[k] = Math.max(lessons[k] ?? 0, v);

  const unlocked: Record<string, number> = { ...(local.unlocked ?? {}) };
  for (const [id, t] of Object.entries(r.unlocked ?? {})) if (typeof t === 'number') unlocked[id] = Math.min(unlocked[id] ?? t, t);
  // lojinha: o que foi comprado em qualquer aparelho continua comprado (vale a compra mais antiga)
  const owned: NonNullable<State['owned']> = { ...(local.owned ?? {}) };
  for (const [id, o] of Object.entries(r.owned ?? {})) if (o && typeof o.t === 'number') owned[id] = owned[id] && owned[id].t <= o.t ? owned[id] : o;
  const coinClaims: Record<string, number> = { ...(local.coinClaims ?? {}) };
  for (const [id, n] of Object.entries(r.coinClaims ?? {})) if (typeof n === 'number') coinClaims[id] = Math.max(coinClaims[id] ?? 0, n);
  // Jornada: estrela conquistada em qualquer aparelho fica (junta os bits)
  const journey: Record<string, number> = { ...(local.journey ?? {}) };
  for (const [id, b] of Object.entries(r.journey ?? {})) if (typeof b === 'number') journey[id] = (journey[id] ?? 0) | b;
  const os = (x?: State['onlineStats']) => x ?? { w: 0, d: 0, l: 0 };
  const lo = os(local.onlineStats), ro = os(r.onlineStats);

  return recycle({
    ...local,
    unlocked,
    owned,
    coinClaims,
    journey,
    // Treino do dia: fica o plano do dia mais recente
    daily: !r.daily || (local.daily && local.daily.day >= r.daily.day) ? local.daily : r.daily,
    solvedMax: Math.max(local.solvedMax ?? 0, r.solvedMax ?? 0),
    onlineStats: { w: Math.max(lo.w, ro.w), d: Math.max(lo.d, ro.d), l: Math.max(lo.l, ro.l) },
    name: local.name || r.name || '',
    onboarded: local.onboarded || !!r.onboarded,
    rating: ratingSrc.rating, rd: ratingSrc.rd,
    ratingHistory,
    puzzleRating: puzzleSrc.puzzleRating, puzzleRd: puzzleSrc.puzzleRd,
    puzzleStreak: puzzleSrc.puzzleStreak,
    puzzleBestStreak: Math.max(local.puzzleBestStreak || 0, r.puzzleBestStreak || 0),
    puzzleHistory,
    games,
    // partida em andamento: a do aparelho usado por último (uma partida já terminada não volta)
    current: newer === r ? r.current ?? null : local.current ?? null,
    botStats: maxRecord(local.botStats, r.botStats),
    lessons,
    activity: maxRecord(local.activity as any, r.activity as any) as unknown as State["activity"],
    mistakes,
    // ajustes (tema, personalidade, skins...): os do aparelho usado por último
    settings: newer === r && r.settings ? { ...local.settings, ...r.settings } : local.settings,
    rushBest: Math.max(local.rushBest || 0, r.rushBest || 0),
    online: { ...local.online, ...(newer === r && r.online ? { color: r.online.color, acc: r.online.acc } : {}) },
    savedAt: Math.max(stampOf(local), stampOf(r)),
    trash,
  });
}

/** O que vai para a nuvem: sem a parte que é só deste aparelho. */
export function forCloud(s: State): Partial<State> {
  const { online, ...rest } = s;
  // as análises do motor são pesadas e podem ser refeitas: ficam só no aparelho
  const games = s.games.map(({ review, ...g }) => g);
  return { ...rest, games, online: { ...online, id: '', room: null } };
}
