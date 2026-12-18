import { useEffect, useState } from 'preact/hooks';
import type { DailyPlan } from './data/daily';
import type { Notation } from './chess/util';
import type { Accessory } from './data/bots';
import type { PersonaId, SavedSkin } from './tutor/persona';

export type ThemeName = 'light' | 'dark' | 'auto';
export type BoardTheme = 'claude' | 'kraft' | 'oliva' | 'ardosia' | 'papel' | 'menta' | 'rosa' | 'oceano' | 'madeira' | 'noite' | 'neon';

export interface Settings {
  theme: ThemeName;
  board: BoardTheme;
  sound: boolean;
  notation: Notation;
  showLegal: boolean;
  coords: boolean;
  autoQueen: boolean;
  anim: number; // ms
  typeSpeed: number; // velocidade do texto do tutor (ms por caractere)
  /** som da digitação do tutor: a cada palavra (padrão), a cada 2 letras ou desligado */
  typeTicks?: 'word' | 'letter' | 'off';
  /** cor das setas que o jogador desenha (botão direito / caneta) */
  arrowColor?: 'gold' | 'olive' | 'red' | 'sky';
  /** da lojinha: som das peças, comemoração do Clawd e efeito de vitória (sem valor = o padrão) */
  soundPack?: string;
  checkPack?: string;
  emote?: string;
  /** saudação da lojinha (o Clawd acena no começo da partida) */
  hello?: string;
  /** roleta de animações (até 6 ids; sem isso: as grátis + as compradas) */
  wheel?: string[];
  /** cores do tabuleiro Neon (quem comprou escolhe) */
  neon?: [string, string];
  winFx?: string;
  /** a peça arrastada balança pendurada no dedo/mouse (padrão: sim) */
  sway?: boolean;
  /** lances escritos por extenso nas falas do Clawd ("cavalo para f3") em vez da notação ("Cf3") */
  moveWords: boolean;
  /** personalidade do Clawd tutor */
  persona: PersonaId;
  /** skin salva para cada personalidade (sem entrada = a de fábrica) */
  skins: Partial<Record<PersonaId, SavedSkin>>;
  /** o Bravo pode falar palavrão */
  swears: boolean;
  /** Bravo sem dó: xingamento pesado nas falas e no chat com IA (+18, desligado por padrão) */
  heavySwears?: boolean;
  /** no PC, narrador (com microfone) separado do tutor */
  splitNarrator: boolean;
  /** esconde as mensagens do adversário no chat online */
  muteChat?: boolean;
  /** fonte dos balões do tutor/narrador: pixel (padrão) ou normal, mais fácil de ler */
  bubbleFont?: 'pixel' | 'normal';
  /** tamanho do texto dos balões e chats: 1 (padrão), 1.2, 1.4 */
  textSize?: number;
  /** menu lateral recolhido (só os ícones), para telas pequenas */
  navMini?: boolean;
  /** volume dos sons do jogo, 0 a 1 (padrão 1) */
  volume?: number;
  /** resmungos do tutor e o tique da digitação (padrão ligado) */
  tutorVoice?: boolean;
  /** volume do resmungo do tutor e do tique da digitação (0 a 1, multiplica o volume geral) */
  tutorVolume?: number;
  typeVolume?: number;
  /** volume da voz do adversário no chat de voz, 0 a 1 (padrão 1) */
  voiceVolume?: number;
}

export interface GameRecord {
  id: string;
  date: number;
  botId: string;
  botElo: number;
  color: 'w' | 'b';
  startFen: string;
  moves: string[]; // UCI
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  reason: string;
  rated: boolean;
  ratingBefore?: number;
  ratingAfter?: number;
  accuracy?: number; // sua precisão (após análise)
  review?: ReviewCache;
  clock?: { base: number; inc: number };
  /** partida online: quem foi o adversário (botId fica "online") */
  online?: { code: string; name: string; rating: number; color: string; acc: Accessory };
  /** partida da Jornada: qual fase e as estrelas ganhas nela */
  journey?: { id: string; bits: number };
  /** salva para sempre: fica fora da lixeira automática */
  keep?: boolean;
  /** quando `keep` mudou (na junção entre aparelhos, vale a mudança mais recente) */
  keepAt?: number;
}

export interface ReviewCache {
  evals: { cp: number | null; mate: number | null; best: string | null; pv: string[] }[]; // por posição (ponto de vista das brancas)
  depth: number;
}

export interface CurrentGame {
  id: string;
  botId: string;
  color: 'w' | 'b';
  startFen: string;
  moves: string[];
  rated: boolean;
  coach: boolean;
  clock?: { base: number; inc: number; w: number; b: number };
  hintsUsed: number;
  takebacks: number;
  /** Jornada: capivaradas (erros graves) na partida — tira a 3ª estrela */
  slips?: number;
  /** fase da Jornada (as regras e o objetivo vêm de data/journey) */
  journey?: string;
}

/** Perfil do modo online (o nome é o mesmo do app). */
export interface OnlineProfile {
  id: string; // identifica este aparelho nas salas
  color: string; acc: Accessory; // o seu Clawd, como o adversário vê
  room: string | null; // sala em que você está (para voltar depois)
  tc: string; side: 'w' | 'b' | 'r'; listed: boolean; // últimas escolhas ao criar sala
  /** sala privada (fora da lista pública); o padrão é aparecer para todos */
  private?: boolean;
}

export interface PuzzleAttempt { id: string; ok: boolean; rating: number; date: number; /** seu rating de puzzles depois da tentativa */ my?: number; hint?: boolean; /** temas táticos do puzzle (para o Treino do dia achar onde você erra) */ th?: string[] }
/** O que você fez num dia (para a sequência e as missões do Treino do dia). */
export interface DayActivity { puzzles: number; games: number; lessons: number; reviews?: number; analyses?: number; stars?: number }

export interface State {
  v: 1;
  name: string;
  onboarded: boolean;
  rating: number; rd: number;
  ratingHistory: { t: number; r: number }[];
  puzzleRating: number; puzzleRd: number;
  puzzleHistory: PuzzleAttempt[];
  puzzleStreak: number; puzzleBestStreak: number;
  games: GameRecord[];
  current: CurrentGame | null;
  botStats: Record<string, { w: number; d: number; l: number }>;
  lessons: Record<string, number>; // id → estrelas (1..3)
  activity: Record<string, DayActivity>; // por dia (AAAA-MM-DD)
  mistakes: MistakeCard[]; // posições dos seus erros para treinar
  settings: Settings;
  rushBest: number;
  /** partidas apagadas: id → quando (para a sincronização não trazer de volta) */
  trash?: Record<string, number>;
  online: OnlineProfile;
  /** vitórias, empates e derrotas online (fica mesmo depois que a partida sai do histórico) */
  onlineStats?: { w: number; d: number; l: number };
  /** skins da coleção nova já conquistadas: id → quando */
  unlocked?: Record<string, number>;
  /** itens comprados na lojinha: id → quando e por quantas moedas */
  owned?: Record<string, { t: number; c: number }>;
  /** moedas ganhas fora das contas automáticas (presentes, Jornada, missões): id → moedas */
  coinClaims?: Record<string, number>;
  /** maior número de puzzles resolvidos já visto (o histórico guarda só os últimos 3000) */
  solvedMax?: number;
  /** Jornada: fase → estrelas conquistadas (bits: 1 passou, 2 rápido, 4 sem capivarada) */
  journey?: Record<string, number>;
  /** Treino do dia: as missões de hoje e o foco da semana */
  daily?: DailyPlan;
  /** quando este save foi gravado pela última vez (para a sincronização) */
  savedAt?: number;
}

export interface MistakeCard { id: string; fen: string; best: string; played: string; gameId: string; ply: number; due: number; box: number; text?: string }

const KEY = 'xadrez-tutor:v1';

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto', board: 'claude', sound: true, notation: 'pt', showLegal: true, coords: true, autoQueen: false, anim: 180, typeSpeed: 14, moveWords: true,
  persona: 'gentil', skins: {}, swears: true, splitNarrator: true,
};

function fresh(): State {
  return {
    v: 1, name: '', onboarded: false,
    rating: 400, rd: 350, ratingHistory: [],
    puzzleRating: 600, puzzleRd: 350, puzzleHistory: [], puzzleStreak: 0, puzzleBestStreak: 0,
    games: [], current: null, botStats: {}, lessons: {}, activity: {}, mistakes: [],
    settings: { ...DEFAULT_SETTINGS }, rushBest: 0,
    online: { id: '', color: '#D97757', acc: 'none', room: null, tc: '10+5', side: 'r', listed: false },
  };
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw);
    const base = fresh();
    const st: State = { ...base, ...s, settings: { ...base.settings, ...(s.settings || {}) }, online: { ...base.online, ...(s.online || {}) } };
    // saves antigos: conta as partidas online que ainda estão no histórico
    st.onlineStats ??= onlineFromGames(st.games);
    return recycle(st);
  } catch { return fresh(); }
}

/** Placar online a partir das partidas guardadas (para saves de antes do contador). */
export function onlineFromGames(games: GameRecord[]) {
  const o = { w: 0, d: 0, l: 0 };
  for (const g of games) {
    if (!g.online || g.result === '*') continue;
    if (g.result === '1/2-1/2') o.d++;
    else if ((g.result === '1-0') === (g.color === 'w')) o.w++;
    else o.l++;
  }
  return o;
}

// ------------------------------------------------------------ lixeira das partidas

/** Partidas não salvas somem depois de tantos dias. */
export const RECYCLE_DAYS = 30;
const DAY = 86_400_000;
/** Quanto tempo a lixeira lembra de uma partida apagada (para outro aparelho não trazer de volta). */
const TRASH_MEMORY = 60 * DAY;
export const MAX_GAMES = 300;

/** Desde quando conta o prazo da lixeira: a data da partida, ou quando ela saiu dos salvos. */
const since = (g: GameRecord) => Math.max(g.date, g.keepAt ?? 0);
/** Dias até a partida ir para a lixeira (0 = hoje); null = salva para sempre. */
export function daysLeft(g: GameRecord, now = Date.now()): number | null {
  return g.keep ? null : Math.max(0, Math.ceil((since(g) + RECYCLE_DAYS * DAY - now) / DAY));
}

/** Tira do histórico as partidas vencidas (e as apagadas em outro aparelho). Muda `s` e devolve `s`. */
export function recycle(s: State, now = Date.now()): State {
  const trash = s.trash ?? {};
  for (const [id, t] of Object.entries(trash)) if (now - t > TRASH_MEMORY) delete trash[id];
  let games = s.games.filter((g) => !trash[g.id] && (g.keep || now - since(g) <= RECYCLE_DAYS * DAY));
  // limite de tamanho: sai primeiro a mais antiga que não está salva
  if (games.length > MAX_GAMES) {
    const kept = games.filter((g) => g.keep).length;
    let room = Math.max(0, MAX_GAMES - kept);
    games = games.filter((g) => g.keep || room-- > 0);
  }
  if (games.length !== s.games.length) s.games = games;
  if (s.trash || Object.keys(trash).length) s.trash = trash;
  return s;
}

/** Apaga partidas do histórico (e avisa os outros aparelhos pela lixeira). */
export function deleteGames(ids: string[]) {
  if (!ids.length) return;
  const set = new Set(ids), now = Date.now();
  update((s) => {
    s.trash = { ...(s.trash ?? {}) };
    for (const id of ids) s.trash[id] = now;
    s.games = s.games.filter((g) => !set.has(g.id));
  });
}

/** Liga/desliga "salvar para sempre". */
export function setKeep(id: string, keep: boolean) {
  update((s) => {
    s.games = s.games.map((g) => (g.id === id ? { ...g, keep, keepAt: Date.now() } : g));
  });
}

let state: State = load();
const subs = new Set<() => void>();
let saveTimer = 0;

export const getState = () => state;

const changeSubs = new Set<() => void>();
/** Avisa a cada mudança feita pelo jogo (não pelas que vêm da nuvem). */
export function onChange(f: () => void) { changeSubs.add(f); return () => { changeSubs.delete(f); }; }

const replaceSubs = new Set<() => void>();
/** Avisa quando o estado inteiro é trocado (save da nuvem). */
export function onReplace(f: () => void) { replaceSubs.add(f); return () => { replaceSubs.delete(f); }; }

/** Troca o estado inteiro (save que veio da nuvem já junto com o local). */
export function replaceState(next: State) {
  state = next;
  replaceSubs.forEach((f) => f());
  clearTimeout(saveTimer);
  save(true);
  subs.forEach((f) => f());
}

export function update(fn: (s: State) => void) {
  fn(state);
  state = { ...state };
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(save, 150);
  subs.forEach((f) => f());
  changeSubs.forEach((f) => f());
}

/** Grava no aparelho. `quiet`: não marca como mudança nova (usado ao aplicar o save da nuvem). */
export function save(quiet = false) {
  try {
    // não deixa o armazenamento crescer sem limite
    recycle(state);
    if (state.puzzleHistory.length > 3000) {
      // as moedas contam os puzzles resolvidos: guarda o total antes de cortar o histórico
      const ok = state.puzzleHistory.reduce((n, p) => n + (p.ok ? 1 : 0), 0);
      state.solvedMax = Math.max(state.solvedMax ?? 0, ok);
      state.puzzleHistory = state.puzzleHistory.slice(-3000);
    }
    if (!quiet) state.savedAt = Date.now();
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    // cota cheia: descarta análises antigas e tenta de novo
    state.games.slice(30).forEach((g) => delete g.review);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* */ }
  }
}

export function useStore(): State {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((x) => x + 1);
    subs.add(f);
    return () => { subs.delete(f); };
  }, []);
  return state;
}

export function exportData(): string { return JSON.stringify(state); }
export function importData(json: string) {
  const s = JSON.parse(json);
  if (!s || s.v !== 1) throw new Error('arquivo inválido');
  // o id online é deste aparelho: não vem junto com o progresso importado
  update((st) => Object.assign(st, fresh(), s, { settings: { ...DEFAULT_SETTINGS, ...(s.settings || {}) }, online: { ...fresh().online, ...(s.online || {}), id: st.online.id, room: null } }));
}
export function resetAll() { update((s) => Object.assign(s, fresh(), { onboarded: true, name: s.name, online: { ...fresh().online, id: s.online.id } })); }

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export function bumpActivity(kind: Exclude<keyof DayActivity, never>, n = 1) {
  update((s) => {
    const k = today();
    const a = (s.activity[k] ??= { puzzles: 0, games: 0, lessons: 0 });
    a[kind] = (a[kind] ?? 0) + n;
  });
}
/** Dias seguidos com alguma atividade (inclui hoje ou ontem). */
export function streakDays(s: State): number {
  let n = 0;
  const d = new Date();
  const key = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  if (!s.activity[key(d)]) d.setDate(d.getDate() - 1);
  while (s.activity[key(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ---------- Glicko-1 ----------
const Q = Math.LN10 / 400;
const g = (rd: number) => 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / (Math.PI * Math.PI));
export function expected(r: number, rOpp: number, rdOpp = 60) {
  return 1 / (1 + Math.pow(10, (-g(rdOpp) * (r - rOpp)) / 400));
}
/** score: 1 vitória, 0.5 empate, 0 derrota */
export function glicko(r: number, rd: number, rOpp: number, rdOpp: number, score: number, minRd = 60) {
  const gg = g(rdOpp);
  const E = expected(r, rOpp, rdOpp);
  const d2 = 1 / (Q * Q * gg * gg * E * (1 - E));
  const denom = 1 / (rd * rd) + 1 / d2;
  const r2 = r + (Q / denom) * gg * (score - E);
  const rd2 = Math.max(minRd, Math.sqrt(1 / denom));
  return { r: Math.round(r2), rd: Math.round(rd2) };
}

export function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
