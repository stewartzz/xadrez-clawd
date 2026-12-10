import { Chess } from 'chess.js';
import { botEngine, lineScore, type PvLine } from './engine';
import type { Bot } from '../data/bots';
import { playUci } from '../chess/util';

// Como um bot escolhe o lance:
//  • até ~2200: o Stockfish lista os N melhores lances numa profundidade pequena e o bot sorteia
//    entre eles (softmax com "temperatura" em centipeões) + uma chance de lance aleatório (capivarada).
//    Quanto menor o Elo: menos profundidade, mais temperatura, mais capivaradas.
//  • acima: UCI_LimitStrength/UCI_Elo do próprio Stockfish.

interface P { elo: number; depth: number; multipv: number; temp: number; blunder: number }
const TABLE: P[] = [
  { elo: 250, depth: 1, multipv: 24, temp: 320, blunder: 0.32 },
  { elo: 400, depth: 1, multipv: 18, temp: 230, blunder: 0.22 },
  { elo: 550, depth: 2, multipv: 14, temp: 170, blunder: 0.15 },
  { elo: 700, depth: 3, multipv: 12, temp: 125, blunder: 0.10 },
  { elo: 850, depth: 4, multipv: 10, temp: 95, blunder: 0.07 },
  { elo: 1000, depth: 5, multipv: 8, temp: 70, blunder: 0.05 },
  { elo: 1200, depth: 6, multipv: 7, temp: 50, blunder: 0.03 },
  { elo: 1400, depth: 7, multipv: 6, temp: 38, blunder: 0.018 },
  { elo: 1600, depth: 8, multipv: 5, temp: 28, blunder: 0.01 },
  { elo: 1800, depth: 10, multipv: 4, temp: 20, blunder: 0.005 },
  { elo: 2000, depth: 11, multipv: 4, temp: 14, blunder: 0.002 },
  { elo: 2200, depth: 12, multipv: 3, temp: 9, blunder: 0 },
];

export function botParams(elo: number): P {
  if (elo <= TABLE[0].elo) return TABLE[0];
  for (let i = 1; i < TABLE.length; i++) {
    const a = TABLE[i - 1], b = TABLE[i];
    if (elo <= b.elo) {
      const t = (elo - a.elo) / (b.elo - a.elo);
      const L = (x: number, y: number) => x + (y - x) * t;
      return { elo, depth: Math.round(L(a.depth, b.depth)), multipv: Math.round(L(a.multipv, b.multipv)), temp: L(a.temp, b.temp), blunder: L(a.blunder, b.blunder) };
    }
  }
  return TABLE[TABLE.length - 1];
}

export interface BotMove { uci: string; thinkMs: number }

export async function chooseBotMove(fen: string, bot: Bot, ply: number, timeLeftMs?: number): Promise<BotMove | null> {
  const eng = botEngine();
  const t0 = performance.now();
  const c = new Chess(fen);
  const legal = c.moves({ verbose: true });
  if (!legal.length) return null;
  if (legal.length === 1) return { uci: legal[0].lan, thinkMs: 300 };

  // bots fortes: força limitada pelo próprio Stockfish (mas variando a abertura)
  if (bot.elo > 2200 && ply >= 6) {
    let movetime = bot.elo >= 2800 ? 1500 : 1000;
    if (timeLeftMs != null) movetime = Math.max(80, Math.min(movetime, timeLeftMs / 30));
    const r = await eng.search(fen, { movetime, elo: bot.elo >= 3100 ? undefined : bot.elo, multipv: 1 }, 'bot');
    if (r.cancelled) return null;
    return { uci: r.best ?? legal[0].lan, thinkMs: performance.now() - t0 };
  }

  const p = botParams(bot.elo);
  const depth = bot.elo > 2200 ? 10 : p.depth;
  const multipv = Math.min(legal.length, bot.elo > 2200 ? 4 : p.multipv);
  const r = await eng.search(fen, { depth, multipv }, 'bot');
  if (r.cancelled) return null;
  let lines = r.lines.filter((l) => l.pv.length);
  if (!lines.length) return { uci: r.best ?? legal[0].lan, thinkMs: performance.now() - t0 };

  // capivarada: um lance qualquer (só para os bots fracos)
  if (Math.random() < p.blunder && ply > 1) {
    const m = legal[Math.floor(Math.random() * legal.length)];
    return { uci: m.lan, thinkMs: performance.now() - t0 };
  }

  let temp = bot.elo > 2200 ? 12 : p.temp;
  if (ply < 8) temp = Math.max(temp, 22); // variedade na abertura
  const uci = softmaxPick(fen, lines, temp, bot);
  return { uci, thinkMs: performance.now() - t0 };
}

function softmaxPick(fen: string, lines: PvLine[], temp: number, bot: Bot): string {
  const scores = lines.map((l) => {
    let s = Math.max(-1500, Math.min(1500, lineScore(l)));
    const c = new Chess(fen);
    const m = playUci(c, l.pv[0]);
    if (m) {
      if (bot.style === 'checks' && m.san.includes('+')) s += 90;
      if (bot.style === 'aggressive' && (m.san.includes('+') || m.captured)) s += 30;
      if (bot.style === 'solid' && m.captured && m.piece !== 'p') s += 15;
      if (bot.style === 'random') s += Math.random() * 60;
    }
    return s;
  });
  const max = Math.max(...scores);
  const w = scores.map((s) => Math.exp((s - max) / temp));
  const total = w.reduce((a, b) => a + b, 0);
  let x = Math.random() * total;
  for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return lines[i].pv[0]; }
  return lines[0].pv[0];
}
