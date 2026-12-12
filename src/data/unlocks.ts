// Coleção nova de skins: cada uma se desbloqueia jogando (puzzles, bots e partidas online).
// As clássicas continuam livres. O desbloqueio fica guardado em `state.unlocked` e vai junto
// para a conta, então não se perde mesmo que o histórico de partidas seja limpo.

import { BOTS } from './bots';
import { SKINS2, SKIN2 } from '../ui/skins2';
import type { State } from '../store';

export type Rarity = 'comum' | 'rara' | 'epica' | 'lendaria';
export const RARITY: Record<Rarity, { name: string; color: string }> = {
  comum: { name: 'Comum', color: '#8C8A80' },
  rara: { name: 'Rara', color: '#6A9BCC' },
  epica: { name: 'Épica', color: '#A77BD6' },
  lendaria: { name: 'Lendária', color: '#E7B33C' },
};

type Req =
  | { k: 'puzzles'; n: number } // puzzles resolvidos
  | { k: 'streak'; n: number } // melhor sequência de acertos
  | { k: 'rush'; n: number } // recorde na corrida
  | { k: 'prating'; n: number } // rating de puzzles alcançado
  | { k: 'botwins'; n: number } // vitórias contra bots
  | { k: 'beat'; bot: string } // vencer um bot específico
  | { k: 'online'; n: number }; // vitórias online

export interface Unlock { r: Rarity; req: Req }

const c = (req: Req): Unlock => ({ r: 'comum', req });
const r = (req: Req): Unlock => ({ r: 'rara', req });
const e = (req: Req): Unlock => ({ r: 'epica', req });
const l = (req: Req): Unlock => ({ r: 'lendaria', req });

export const UNLOCKS: Record<string, Unlock> = {
  // comuns: os primeiros passos
  oculos: c({ k: 'puzzles', n: 5 }),
  festa: c({ k: 'botwins', n: 1 }),
  touca: c({ k: 'puzzles', n: 10 }),
  boina: c({ k: 'botwins', n: 3 }),
  palha: c({ k: 'beat', bot: 'bolinha' }),
  pato: c({ k: 'online', n: 1 }),
  bigode: c({ k: 'puzzles', n: 25 }),
  gato: c({ k: 'beat', bot: 'tico' }),
  sapo: c({ k: 'botwins', n: 5 }),
  sushi: c({ k: 'streak', n: 5 }),
  pizza: c({ k: 'puzzles', n: 40 }),
  vaca: c({ k: 'beat', bot: 'nina' }),
  bacon: c({ k: 'online', n: 3 }),
  hamburguer: c({ k: 'botwins', n: 10 }),
  fone: c({ k: 'rush', n: 10 }),
  porco: c({ k: 'puzzles', n: 60 }),
  doge: c({ k: 'online', n: 5 }),
  'gorro-natal': c({ k: 'puzzles', n: 80 }),
  // raras
  louros: r({ k: 'beat', bot: 'caju' }),
  'oculos-escuros': r({ k: 'streak', n: 10 }),
  monoculo: r({ k: 'beat', bot: 'bia' }),
  mochila: r({ k: 'puzzles', n: 100 }),
  gamepad: r({ k: 'rush', n: 15 }),
  capuz: r({ k: 'online', n: 10 }),
  pinguim: r({ k: 'beat', bot: 'zeca' }),
  macaco: r({ k: 'beat', bot: 'luma' }),
  dinossauro: r({ k: 'puzzles', n: 150 }),
  tigre: r({ k: 'botwins', n: 25 }),
  pirata: r({ k: 'beat', bot: 'beto' }),
  tubarao: r({ k: 'online', n: 15 }),
  corvo: r({ k: 'prating', n: 1200 }),
  espadachim: r({ k: 'beat', bot: 'rafa' }),
  ninja: r({ k: 'streak', n: 15 }),
  soldado: r({ k: 'botwins', n: 40 }),
  caveira: r({ k: 'puzzles', n: 250 }),
  cavaleiro: r({ k: 'beat', bot: 'iara' }),
  'viking-elmo': r({ k: 'online', n: 25 }),
  samurai: r({ k: 'beat', bot: 'gael' }),
  // épicas
  'mochila-rgb': e({ k: 'rush', n: 20 }),
  fantasma: e({ k: 'puzzles', n: 400 }),
  'oculos-gamer': e({ k: 'online', n: 40 }),
  zumbi: e({ k: 'beat', bot: 'kiko' }),
  esqueleto: e({ k: 'streak', n: 20 }),
  mumia: e({ k: 'botwins', n: 60 }),
  anjo: e({ k: 'prating', n: 1500 }),
  vampiro: e({ k: 'beat', bot: 'valentina' }),
  diabo: e({ k: 'online', n: 60 }),
  robo: e({ k: 'rush', n: 25 }),
  mago: e({ k: 'puzzles', n: 600 }),
  heroi: e({ k: 'beat', bot: 'otavio' }),
  alien: e({ k: 'prating', n: 1800 }),
  astronauta: e({ k: 'beat', bot: 'helena' }),
  brasil: e({ k: 'online', n: 100 }),
  // lendárias
  'mago-sombrio': l({ k: 'puzzles', n: 1000 }),
  clone: l({ k: 'online', n: 150 }),
  rainha: l({ k: 'beat', bot: 'raposa' }),
  rei: l({ k: 'beat', bot: 'sol' }),
  zenix: l({ k: 'beat', bot: 'tita' }),
};

/** Os números do jogador usados nos requisitos. */
export function statsOf(s: State) {
  let solved = 0, best = s.puzzleRating || 0;
  for (const p of s.puzzleHistory) { if (p.ok) solved++; if (p.my && p.my > best) best = p.my; }
  const botWins = Object.values(s.botStats || {}).reduce((t, b) => t + (b.w || 0), 0);
  return { solved, streak: s.puzzleBestStreak || 0, rush: s.rushBest || 0, prating: best, botWins, online: s.onlineStats?.w || 0, botStats: s.botStats || {} };
}
type Stats = ReturnType<typeof statsOf>;

/** Quanto falta: [atual, meta]. */
export function progress(u: Unlock, st: Stats): [number, number] {
  const q = u.req;
  switch (q.k) {
    case 'puzzles': return [st.solved, q.n];
    case 'streak': return [st.streak, q.n];
    case 'rush': return [st.rush, q.n];
    case 'prating': return [Math.round(st.prating), q.n];
    case 'botwins': return [st.botWins, q.n];
    case 'online': return [st.online, q.n];
    case 'beat': return [st.botStats[q.bot]?.w ? 1 : 0, 1];
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** O que fazer para ganhar a skin, em português. */
export function reqText(u: Unlock): string {
  const q = u.req;
  switch (q.k) {
    case 'puzzles': return `Resolva ${plural(q.n, 'puzzle', 'puzzles')}`;
    case 'streak': return `Acerte ${q.n} puzzles seguidos`;
    case 'rush': return `Faça ${q.n} pontos na corrida de puzzles`;
    case 'prating': return `Chegue a ${q.n} de rating nos puzzles`;
    case 'botwins': return q.n === 1 ? 'Vença sua primeira partida contra um bot' : `Vença ${q.n} partidas contra bots`;
    case 'online': return q.n === 1 ? 'Vença sua primeira partida online' : `Vença ${q.n} partidas online`;
    case 'beat': { const b = BOTS.find((x) => x.id === q.bot); return `Vença ${b?.name ?? q.bot} (${b?.elo ?? '?'})`; }
  }
}

/** A skin está liberada? (as clássicas e o "sem acessório" sempre estão) */
export function isUnlocked(acc: string, s: State): boolean {
  return !SKIN2[acc] || !UNLOCKS[acc] || !!s.unlocked?.[acc];
}

/** Skins da coleção nova que o jogador já conquistou mas ainda não foram marcadas. */
export function newlyEarned(s: State): string[] {
  const st = statsOf(s);
  return SKINS2.map((k) => k.id as string).filter((id) => {
    const u = UNLOCKS[id];
    if (!u || s.unlocked?.[id]) return false;
    const [a, b] = progress(u, st);
    return a >= b;
  });
}

/** O acessório que pode ser mostrado (uma skin bloqueada vira "sem acessório"). */
export const shownAcc = <A extends string>(acc: A, s: State): A | 'none' => (isUnlocked(acc, s) ? acc : 'none');
