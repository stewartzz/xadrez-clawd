// Jornada: um mapa de fases contra os bots, cada uma com uma regrinha diferente
// (bot sem rainha, peças na neblina, relógio curto, coroar um peão, aguentar firme...).
// Cada fase dá até 3 estrelas, guardadas como bits em `journey` (1 passou, 2 rápido, 4 sem capivarada),
// e cada estrela nova vira moedas (via `coinClaims`, então nunca conta duas vezes).
import { START_FEN } from '../chess/util';
import { botById } from './bots';
import { getState, update, bumpActivity, type State } from '../store';
import { claimCoins } from './shop';

export type Goal = 'win' | 'promote' | 'survive';

export interface Stage {
  id: string;
  ch: number;
  n: number;
  name: string;
  bot: string;
  color: 'w' | 'b';
  /** o que o bot diz antes de começar */
  story: string;
  fen?: string;
  goal: Goal;
  /** goal "survive": quantos lances seus aguentar */
  survive?: number;
  /** ★2: vencer em até N lances seus */
  par?: number;
  /** relógio [minutos, incremento em segundos] */
  clock?: [number, number];
  /** peças do bot quase invisíveis */
  fog?: boolean;
  boss?: boolean;
  /** moedas da 1ª estrela (★2 e ★3 dão STAR_COINS) */
  coins: number;
}

export interface Chapter { n: number; name: string; place: string; color: string; intro: string; bonus: number }

export const CHAPTERS: Chapter[] = [
  { n: 1, name: 'Vila dos Peões', place: 'vila', color: '#788C5D', intro: 'Onde todo mundo começa: bots tranquilos e umas regrinhas para esquentar.', bonus: 100 },
  { n: 2, name: 'Floresta Tática', place: 'floresta', color: '#4E7A5A', intro: 'Garfos, cravadas e uma neblina que esconde as peças do bot.', bonus: 150 },
  { n: 3, name: 'Castelo', place: 'castelo', color: '#6A9BCC', intro: 'Os guardas jogam sério. Relógio curto, cerco e partida sem rainhas.', bonus: 200 },
  { n: 4, name: 'Vulcão do Rei Bravo', place: 'vulcao', color: '#C0392B', intro: 'Terra queimada, rios de lava e o trono do Rei Bravo lá no alto. Só os mais fortes chegam até ele.', bonus: 300 },
];

const NO_Q_B = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const STAGES: Stage[] = [
  // ---- 1. Vila dos Peões
  { id: '1-1', ch: 1, n: 1, name: 'Primeiros passos', bot: 'pipoca', color: 'w', goal: 'win', par: 30, coins: 20,
    story: 'oi! vamos jogar? prometo ir com calma.' },
  { id: '1-2', ch: 1, n: 2, name: 'Rainha de folga', bot: 'pipoca', color: 'w', goal: 'win', par: 25, coins: 20, fen: NO_Q_B,
    story: 'minha rainha foi tomar sorvete. vou ter que me virar sem ela!' },
  { id: '1-3', ch: 1, n: 3, name: 'Corrida de peões', bot: 'bolinha', color: 'w', goal: 'promote', par: 30, coins: 25,
    fen: '4k3/pppp1ppp/8/8/8/8/PPPP1PPP/4K3 w - - 0 1',
    story: 'só reis e peões. quem chegar primeiro do outro lado vira rainha!' },
  { id: '1-4', ch: 1, n: 4, name: 'Cavalaria', bot: 'bolinha', color: 'w', goal: 'win', par: 35, coins: 25,
    fen: '1n2k1n1/pppppppp/8/8/8/8/PPPPPPPP/1N2K1N1 w - - 0 1',
    story: 'aqui só tem cavalos e peões. cuidado com os pulos em L!' },
  { id: '1-5', ch: 1, n: 5, name: 'Aguente firme', bot: 'tico', color: 'w', goal: 'survive', survive: 12, coins: 30,
    fen: 'rnbqkbnr/ppqppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    story: 'eu tenho DUAS rainhas. duvido você aguentar 12 lances!' },
  { id: '1-6', ch: 1, n: 6, name: 'Chefão: Tico', bot: 'tico', color: 'b', goal: 'win', par: 40, coins: 60, boss: true,
    story: 'sou o dono da vila. agora você joga de pretas, e eu começo!' },

  // ---- 2. Floresta Tática
  { id: '2-1', ch: 2, n: 1, name: 'Na trilha', bot: 'nina', color: 'w', goal: 'win', par: 35, coins: 30,
    story: 'bem-vindo à floresta! aqui as peças se escondem atrás das árvores.' },
  { id: '2-2', ch: 2, n: 2, name: 'Torre fujona', bot: 'nina', color: 'b', goal: 'win', par: 35, coins: 30,
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBN1 w Qkq - 0 1',
    story: 'minha torre fugiu pro mato. mas eu começo jogando!' },
  { id: '2-3', ch: 2, n: 3, name: 'Neblina', bot: 'caju', color: 'w', goal: 'win', par: 40, coins: 35, fog: true,
    story: 'que neblina... você mal vai ver as minhas peças. hehe.' },
  { id: '2-4', ch: 2, n: 4, name: 'Maioria na ala', bot: 'caju', color: 'w', goal: 'promote', par: 25, coins: 35,
    fen: '6k1/5ppp/8/8/8/8/PPP5/1K6 w - - 0 1',
    story: 'três peões de cada lado, cada um numa ponta. quem coroa primeiro?' },
  { id: '2-5', ch: 2, n: 5, name: 'Relâmpago', bot: 'caju', color: 'b', goal: 'win', par: 40, coins: 35, clock: [3, 2],
    story: '3 minutos no relógio. pensa rápido!' },
  { id: '2-6', ch: 2, n: 6, name: 'Chefão: Zeca', bot: 'zeca', color: 'w', goal: 'win', par: 45, coins: 90, boss: true, clock: [10, 5],
    story: 'ninguém sai da floresta sem passar por mim.' },

  // ---- 3. Castelo
  { id: '3-1', ch: 3, n: 1, name: 'Portão do castelo', bot: 'bia', color: 'w', goal: 'win', par: 40, coins: 40,
    story: 'para entrar no castelo, primeiro tem que me vencer.' },
  { id: '3-2', ch: 3, n: 2, name: 'Sem rainhas', bot: 'luma', color: 'w', goal: 'win', par: 45, coins: 40,
    fen: 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1',
    story: 'as duas rainhas foram ao baile. hoje é jogo de torres e bispos.' },
  { id: '3-3', ch: 3, n: 3, name: 'Cerco', bot: 'luma', color: 'b', goal: 'survive', survive: 15, coins: 45, fen: NO_Q_B,
    story: 'sua rainha ficou presa na torre. aguenta 15 lances sem ela?' },
  { id: '3-4', ch: 3, n: 4, name: 'Neblina no fosso', bot: 'beto', color: 'w', goal: 'win', par: 45, coins: 45, fog: true,
    story: 'o fosso tá cheio de neblina. boa sorte achando minhas peças.' },
  { id: '3-5', ch: 3, n: 5, name: 'Relâmpago', bot: 'beto', color: 'w', goal: 'win', par: 45, coins: 45, clock: [3, 2],
    story: 'guardas não esperam. 3 minutos e acabou.' },
  { id: '3-6', ch: 3, n: 6, name: 'Chefão: Rafa', bot: 'rafa', color: 'b', goal: 'win', par: 50, coins: 120, boss: true, clock: [5, 3],
    story: 'eu protejo o trono. você joga de pretas, com 5 minutos.' },

  // ---- 4. Vulcão do Rei Bravo
  { id: '4-1', ch: 4, n: 1, name: 'Portão de cinzas', bot: 'iara', color: 'w', goal: 'win', par: 45, coins: 50,
    story: 'daqui pra cima o chão é quente. vamos ver se você aguenta o primeiro passo.' },
  { id: '4-2', ch: 4, n: 2, name: 'Fumaça', bot: 'gael', color: 'w', goal: 'win', par: 50, coins: 50, fog: true,
    story: 'a fumaça do vulcão cobre o tabuleiro. boa sorte achando minhas peças.' },
  { id: '4-3', ch: 4, n: 3, name: 'Cavaleiro a menos', bot: 'kiko', color: 'w', goal: 'win', par: 45, coins: 55,
    fen: 'r1bqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    story: 'te dou um cavalo de vantagem. mesmo assim eu ganho.' },
  { id: '4-4', ch: 4, n: 4, name: 'Resista', bot: 'kiko', color: 'b', goal: 'survive', survive: 25, coins: 60,
    story: 'aguente 25 lances contra mim. sem levar mate.' },
  { id: '4-5', ch: 4, n: 5, name: 'Relâmpago', bot: 'valentina', color: 'w', goal: 'win', par: 50, coins: 60, clock: [3, 2], fen: NO_Q_B,
    story: 'sou a guarda do Rei Bravo. sem rainha e com 3 minutos, ainda assim sou rápida.' },
  { id: '4-6', ch: 4, n: 6, name: 'Chefão: Rei Bravo', bot: 'reibravo', color: 'b', goal: 'win', par: 55, coins: 200, boss: true, clock: [10, 5],
    story: 'CHEGOU ATÉ O MEU TRONO?! você joga de pretas e eu não tenho pena de ninguém!' },
];

export const STAGE: Record<string, Stage> = Object.fromEntries(STAGES.map((s) => [s.id, s]));
export const STAR_COINS = { 2: 10, 4: 15 } as const;
export const stageFen = (st: Stage) => st.fen ?? START_FEN;

export const bitsOf = (s: State, id: string) => s.journey?.[id] ?? 0;
export const starCount = (bits: number) => (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1);
export const totalStars = (s: State) => STAGES.reduce((t, st) => t + starCount(bitsOf(s, st.id)), 0);
export const chapterStages = (ch: number) => STAGES.filter((s) => s.ch === ch);
export const chapterDone = (s: State, ch: number) => chapterStages(ch).every((st) => bitsOf(s, st.id) & 1);

/** Liberada: a primeira fase, ou a anterior (mesmo capítulo ou chefe do capítulo de antes) já foi vencida. */
export function isOpen(s: State, st: Stage): boolean {
  const i = STAGES.indexOf(st);
  return i <= 0 || !!(bitsOf(s, STAGES[i - 1].id) & 1);
}

/** A próxima fase a jogar: a primeira liberada ainda sem a 1ª estrela (ou null se tudo vencido). */
export function nextStage(s: State): Stage | null {
  return STAGES.find((st) => isOpen(s, st) && !(bitsOf(s, st.id) & 1)) ?? null;
}

export function goalText(st: Stage): string {
  const b = botById(st.bot).name;
  if (st.goal === 'promote') return 'Coroe um peão: leve um deles até a última fileira';
  if (st.goal === 'survive') return `Aguente ${st.survive} lances seus sem levar mate`;
  return `Vença ${b}`;
}

/** As 3 estrelas da fase, em palavras. */
export function starTexts(st: Stage): [string, string, string] {
  const first = st.goal === 'promote' ? 'Coroar um peão' : st.goal === 'survive' ? `Aguentar ${st.survive} lances` : 'Vencer';
  const second = st.goal === 'survive' ? 'Sem ficar com menos peças' : `Em até ${st.par} lances seus`;
  return [first, second, 'Sem nenhuma capivarada'];
}

const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
/** material de um lado menos o do outro, do ponto de vista de `color` */
export function materialFor(fen: string, color: 'w' | 'b'): number {
  let d = 0;
  for (const ch of fen.split(' ')[0]) {
    const v = VAL[ch.toLowerCase()];
    if (!v) continue;
    d += (ch === ch.toUpperCase()) === (color === 'w') ? v : -v;
  }
  return d;
}

/** Quantos lances você fez na partida (depende de quem começa na posição). */
export function myMoveCount(startFen: string, color: 'w' | 'b', plies: number): number {
  const first = startFen.split(' ')[1] === color;
  return first ? Math.ceil(plies / 2) : Math.floor(plies / 2);
}

/** Estrelas ganhas numa partida: bits 1 (objetivo), 2 (rápido / sem perder material), 4 (sem capivarada).
 *  Na Jornada não tem dica nem voltar lance: o tutor só comenta. */
export function starsFor(st: Stage, o: { cleared: boolean; myMoves: number; slips: number; startFen: string; endFen: string }): number {
  if (!o.cleared) return 0;
  let bits = 1;
  if (st.goal === 'survive') { if (materialFor(o.endFen, st.color) >= materialFor(o.startFen, st.color)) bits |= 2; }
  else if (st.par && o.myMoves <= st.par) bits |= 2;
  if (o.slips === 0) bits |= 4;
  return bits;
}

/** Guarda as estrelas e paga as moedas das que são novas (e o bônus do capítulo, se fechou). */
export function awardStage(id: string, bits: number): { fresh: number; coins: number; chapter: Chapter | null } {
  const st = STAGE[id];
  if (!st || !bits) return { fresh: 0, coins: 0, chapter: null };
  const before = bitsOf(getState(), id);
  const wasDone = chapterDone(getState(), st.ch);
  update((s) => { s.journey = { ...(s.journey ?? {}), [id]: (s.journey?.[id] ?? 0) | bits }; });
  let coins = 0;
  const pay = (b: 1 | 2 | 4, n: number) => { if (bits & b && claimCoins(`j:${id}:${b}`, n)) coins += n; };
  pay(1, st.coins); pay(2, STAR_COINS[2]); pay(4, STAR_COINS[4]);
  const ch = CHAPTERS[st.ch - 1];
  let chapter: Chapter | null = null;
  if (!wasDone && chapterDone(getState(), st.ch) && claimCoins(`jc:${st.ch}`, ch.bonus)) { coins += ch.bonus; chapter = ch; }
  const fresh = bits & ~before;
  const nStars = [1, 2, 4].filter((b) => fresh & b).length;
  if (nStars) bumpActivity('stars', nStars); // conta para o Treino do dia
  return { fresh, coins, chapter };
}

/** Começa (ou recomeça) uma fase. */
export function startStage(id: string) {
  const st = STAGE[id];
  if (!st) return;
  update((s) => {
    s.current = {
      id: Date.now().toString(36), botId: st.bot, color: st.color, startFen: stageFen(st), moves: [], rated: false, coach: true,
      clock: st.clock ? { base: st.clock[0] * 60000, inc: st.clock[1] * 1000, w: st.clock[0] * 60000, b: st.clock[0] * 60000 } : undefined,
      hintsUsed: 0, takebacks: 0, slips: 0, journey: st.id,
    };
  });
}
