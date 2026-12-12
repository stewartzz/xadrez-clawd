import { useEffect, useState } from 'preact/hooks';
import type { Notation } from './chess/util';
import type { Accessory } from './data/bots';
import type { PersonaId, SavedSkin } from './tutor/persona';

export type ThemeName = 'light' | 'dark' | 'auto';
export type BoardTheme = 'claude' | 'kraft' | 'oliva' | 'ardosia' | 'papel';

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

export interface PuzzleAttempt { id: string; ok: boolean; rating: number; date: number; /** seu rating de puzzles depois da tentativa */ my?: number; hint?: boolean }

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
  activity: Record<string, { puzzles: number; games: number; lessons: number }>; // por dia (AAAA-MM-DD)
  mistakes: MistakeCard[]; // posições dos seus erros para treinar
  settings: Settings;
  rushBest: number;
  online: OnlineProfile;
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
    return { ...base, ...s, settings: { ...base.settings, ...(s.settings || {}) }, online: { ...base.online, ...(s.online || {}) } };
  } catch { return fresh(); }
}

let state: State = load();
const subs = new Set<() => void>();
let saveTimer = 0;

export const getState = () => state;

const changeSubs = new Set<() => void>();
/** Avisa a cada mudança feita pelo jogo (não pelas que vêm da nuvem). */
export function onChange(f: () => void) { changeSubs.add(f); return () => { changeSubs.delete(f); }; }

/** Troca o estado inteiro (save que veio da nuvem já junto com o local). */
export function replaceState(next: State) {
  state = next;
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
    if (state.games.length > 300) state.games = state.games.slice(0, 300);
    if (state.puzzleHistory.length > 3000) state.puzzleHistory = state.puzzleHistory.slice(-3000);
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
export function bumpActivity(kind: 'puzzles' | 'games' | 'lessons', n = 1) {
  update((s) => {
    const k = today();
    const a = (s.activity[k] ??= { puzzles: 0, games: 0, lessons: 0 });
    a[kind] += n;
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
