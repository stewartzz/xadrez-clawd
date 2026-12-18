// Treino do dia: três missões por dia, montadas a partir dos seus erros, mais o plano da semana.
// - Os erros das suas partidas (o baralho de "Meus erros") vêm primeiro; sem erros para revisar,
//   a missão pede para analisar uma partida sua (é a análise que acha os erros e guarda no baralho).
// - O foco da semana é o tema de puzzle em que você mais erra (ou um tema básico, se ainda não tem dados).
// - Cada missão cumprida dá moedas (você pega no botão), fechar as três dá um bônus, e fechar 5 dias
//   da semana abre o baú da semana. Tudo fica em `coinClaims`, então nunca conta duas vezes.
// As missões do dia ficam guardadas em `daily` para não mudarem no meio do dia.
import { update, today, type State } from '../store';
import { THEME_MENU, themeName } from './themes';
import { ALL_LESSONS, nextLesson } from './lessons';
import { nextStage } from './journey';
import { claimCoins } from './shop';

export type MissionKind = 'review' | 'theme' | 'puzzles' | 'analyze' | 'game' | 'lesson' | 'journey';
export interface Mission { kind: MissionKind; n: number; coins: number; theme?: string; lesson?: string; game?: string }
export interface DailyPlan { day: string; week: string; focus: string; why: string; missions: Mission[] }

export const ALL_DONE_BONUS = 25;
export const WEEK_GOAL = 5;
export const WEEK_CHEST = 100;
/** Temas básicos para quando ainda não dá para saber onde você erra (um por semana, em rodízio). */
const BASICS = ['fork', 'hangingPiece', 'pin', 'mateIn1', 'skewer', 'discoveredAttack', 'backRankMate', 'mateIn2', 'trappedPiece', 'deflection'];
/** Temas que não servem de foco (são sobre tamanho ou fase da partida, não um padrão tático). */
const NOT_FOCUS = new Set(['endgame', 'opening', 'middlegame', 'short', 'long', 'veryLong', 'oneMove', 'advantage', 'crushing', 'master']);

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
/** Segunda-feira da semana do dia (AAAA-MM-DD). */
export function weekOf(day: string): string {
  const d = parse(day);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return keyOf(d);
}
/** Os 7 dias (segunda a domingo) da semana. */
export const weekDays = (week: string) => Array.from({ length: 7 }, (_, i) => { const d = parse(week); d.setDate(d.getDate() + i); return keyOf(d); });
const dayHash = (day: string) => day.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const dayOfTime = (t: number) => keyOf(new Date(t));

/** Onde você mais erra nos puzzles (das tentativas que guardam o tema). */
export function weakTheme(s: State): { theme: string; n: number; miss: number } | null {
  const stats = new Map<string, { n: number; miss: number }>();
  for (const a of s.puzzleHistory.slice(-400)) {
    for (const t of a.th ?? []) {
      if (NOT_FOCUS.has(t) || !THEME_MENU.includes(t)) continue;
      const x = stats.get(t) ?? { n: 0, miss: 0 };
      x.n++; if (!a.ok) x.miss++;
      stats.set(t, x);
    }
  }
  let best: { theme: string; n: number; miss: number } | null = null, bestScore = 0;
  for (const [theme, x] of stats) {
    if (x.n < 4 || x.miss < 2) continue;
    const score = (x.miss + 1) / (x.n + 3); // taxa de erro, com um empurrãozinho para quem tem poucos dados
    if (score > bestScore) { bestScore = score; best = { theme, ...x }; }
  }
  return best;
}

const dueMistakes = (s: State) => s.mistakes.filter((m) => m.due <= Date.now()).length;
/** Partida sua (contra bot ou online) ainda sem análise, a mais recente. */
const unanalyzed = (s: State) => [...s.games].reverse().slice(0, 15).find((g) => !g.review && g.moves.length >= 10);

/** Monta as missões do dia (não grava). */
export function makePlan(s: State, day = today()): DailyPlan {
  const week = weekOf(day);
  // o foco da semana não muda no meio da semana
  let focus: string, why: string;
  if (s.daily?.week === week && s.daily.focus) ({ focus, why } = s.daily);
  else {
    const w = weakTheme(s);
    if (w) { focus = w.theme; why = `você errou ${w.miss} de ${w.n} puzzles de ${themeName(w.theme).toLowerCase()}`; }
    else {
      const k = Math.floor(parse(week).getTime() / (7 * 86400e3));
      focus = BASICS[k % BASICS.length];
      why = 'um tema básico por semana, até eu conhecer melhor o seu jogo';
    }
  }
  const missions: Mission[] = [];
  const due = dueMistakes(s);
  const ug = unanalyzed(s);
  // 1) os seus erros
  if (due > 0) missions.push({ kind: 'review', n: Math.min(3, due), coins: 15 });
  else if (ug) missions.push({ kind: 'analyze', n: 1, coins: 15, game: ug.id });
  else missions.push({ kind: 'puzzles', n: 5, coins: 10 });
  // 2) o foco da semana
  missions.push({ kind: 'theme', n: 3, coins: 15, theme: focus });
  // 3) variado, muda a cada dia
  const extra: Mission[] = [{ kind: 'game', n: 1, coins: 10 }];
  const nl = nextLesson(s.lessons);
  if (nl) extra.push({ kind: 'lesson', n: 1, coins: 15, lesson: nl.id });
  if (nextStage(s)) extra.push({ kind: 'journey', n: 1, coins: 15 });
  if (ug && missions[0].kind !== 'analyze') extra.push({ kind: 'analyze', n: 1, coins: 15, game: ug.id });
  missions.push(extra[dayHash(day) % extra.length]);
  return { day, week, focus, why, missions };
}

/** As missões de hoje (monta e guarda na primeira vez do dia). */
export function ensurePlan(s: State): DailyPlan {
  const day = today();
  if (s.daily?.day === day && s.daily.missions?.length) return s.daily;
  const plan = makePlan(s, day);
  update((x) => { x.daily = plan; });
  return plan;
}

/** Quanto da missão já foi feito hoje. */
export function progressOf(s: State, m: Mission, day: string): number {
  const a = s.activity[day] ?? { puzzles: 0, games: 0, lessons: 0 };
  switch (m.kind) {
    case 'review': return a.reviews ?? 0;
    case 'analyze': return a.analyses ?? 0;
    case 'game': return a.games ?? 0;
    case 'lesson': return a.lessons ?? 0;
    case 'journey': return a.stars ?? 0;
    case 'puzzles': return s.puzzleHistory.filter((p) => p.ok && dayOfTime(p.date) === day).length;
    case 'theme': return s.puzzleHistory.filter((p) => p.ok && p.th?.includes(m.theme!) && dayOfTime(p.date) === day).length;
  }
}

export const missionId = (day: string, i: number) => `td:${day}:${i}`;
export const allId = (day: string) => `tdall:${day}`;
export const weekId = (week: string) => `tdw:${week}`;
export const claimed = (s: State, id: string) => s.coinClaims?.[id] != null;
export const isDone = (s: State, m: Mission, day: string) => progressOf(s, m, day) >= m.n;

/** Dias da semana com as três missões fechadas (contam os bônus pegos). */
export const daysDone = (s: State, week: string) => weekDays(week).filter((d) => claimed(s, allId(d))).length;

/** Dias seguidos de treino completo (até hoje, ou até ontem se hoje ainda não fechou). */
export function trainStreak(s: State): number {
  const d = new Date();
  if (!claimed(s, allId(keyOf(d)))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (claimed(s, allId(keyOf(d)))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/** Pega as moedas de uma missão cumprida. */
export function claimMission(s: State, plan: DailyPlan, i: number): number {
  const m = plan.missions[i];
  if (!m || !isDone(s, m, plan.day)) return 0;
  return claimCoins(missionId(plan.day, i), m.coins) ? m.coins : 0;
}
/** Bônus por fechar as três (só depois de pegar as três). */
export function claimAll(s: State, plan: DailyPlan): number {
  if (!plan.missions.every((_, i) => claimed(s, missionId(plan.day, i)))) return 0;
  return claimCoins(allId(plan.day), ALL_DONE_BONUS) ? ALL_DONE_BONUS : 0;
}
/** Baú da semana: 5 dias completos. */
export function claimWeek(s: State, week: string): number {
  if (daysDone(s, week) < WEEK_GOAL) return 0;
  return claimCoins(weekId(week), WEEK_CHEST) ? WEEK_CHEST : 0;
}

/** Texto da missão. */
export function missionText(m: Mission): { title: string; sub: string } {
  switch (m.kind) {
    case 'review': return { title: `Revisar ${m.n} ${m.n === 1 ? 'erro seu' : 'erros seus'}`, sub: 'posições das suas partidas em que você errou' };
    case 'analyze': return { title: 'Analisar uma partida sua', sub: 'eu acho os erros e guardo para você treinar amanhã' };
    case 'puzzles': return { title: `Resolver ${m.n} puzzles`, sub: 'qualquer tema, no seu nível' };
    case 'theme': return { title: `Resolver ${m.n} puzzles de ${themeName(m.theme!).toLowerCase()}`, sub: 'o foco da semana' };
    case 'game': return { title: 'Jogar uma partida', sub: 'contra um bot, na Jornada ou online' };
    case 'lesson': return { title: `Fazer a aula "${ALL_LESSONS.find((l) => l.id === m.lesson)?.title ?? 'seguinte'}"`, sub: 'a próxima do Aprender' };
    case 'journey': return { title: 'Ganhar uma estrela na Jornada', sub: 'qualquer estrela nova vale' };
  }
}

/** Para onde a missão leva. */
export function missionRoute(m: Mission): string {
  switch (m.kind) {
    case 'review': return 'puzzles/erros';
    case 'analyze': return m.game ? 'analise/' + m.game : 'progresso';
    case 'puzzles': return 'puzzles';
    case 'theme': return 'puzzles/tema/' + m.theme;
    case 'game': return 'jogar';
    case 'lesson': return m.lesson ? 'licao/' + m.lesson : 'aprender';
    case 'journey': return 'jornada';
  }
}
