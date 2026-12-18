import type { Face } from '../tutor/persona';
import { update, getState, glicko, bumpActivity, type CurrentGame, type GameRecord } from '../store';
import { botById, type Accessory } from '../data/bots';
import { START_FEN } from './util';

export type Result = '1-0' | '0-1' | '1/2-1/2';

export function userScore(result: Result, color: 'w' | 'b') {
  if (result === '1/2-1/2') return 0.5;
  return (result === '1-0') === (color === 'w') ? 1 : 0;
}

/** Encerra a partida atual: atualiza Elo (se valendo), estatísticas e histórico. */
export function finishGame(cur: CurrentGame, result: Result, reason: string, journeyBits = 0): GameRecord {
  const bot = botById(cur.botId);
  const s0 = getState();
  const score = userScore(result, cur.color);
  const rec: GameRecord = {
    id: cur.id, date: Date.now(), botId: bot.id, botElo: bot.elo, color: cur.color, startFen: cur.startFen, moves: [...cur.moves],
    result, reason, rated: cur.rated, clock: cur.clock ? { base: cur.clock.base, inc: cur.clock.inc } : undefined,
    journey: cur.journey ? { id: cur.journey, bits: journeyBits } : undefined,
  };
  // partidas muito curtas não contam (menos de 2 lances seus), exceto abandono
  const counts = cur.moves.length >= 4 || reason === 'abandono';
  update((s) => {
    if (cur.rated && counts) {
      rec.ratingBefore = s0.rating;
      const g = glicko(s.rating, s.rd, bot.elo, 60, score);
      s.rating = Math.max(100, g.r); s.rd = g.rd;
      rec.ratingAfter = s.rating;
      s.ratingHistory.push({ t: Date.now(), r: s.rating });
    }
    // a Jornada tem as próprias recompensas: não conta nas estatísticas (nem nas moedas) do bot
    const st = cur.journey ? { w: 0, d: 0, l: 0 } : (s.botStats[bot.id] ??= { w: 0, d: 0, l: 0 });
    if (counts) { if (score === 1) st.w++; else if (score === 0) st.l++; else st.d++; }
    s.games.unshift(rec);
    if (s.current?.id === cur.id) s.current = null;
  });
  bumpActivity('games');
  return rec;
}

/** Quem foi o adversário de uma partida do histórico (bot ou pessoa, no modo online). */
export function opponentOf(g: GameRecord): { name: string; color: string; acc: Accessory; elo: number; online: boolean; face?: Face } {
  if (g.online) return { name: g.online.name, color: g.online.color, acc: g.online.acc, elo: g.online.rating, online: true };
  const b = botById(g.botId);
  return { name: b.name, color: b.color, acc: b.acc, elo: g.botElo, online: false, face: b.face };
}

/** Guarda uma partida online no histórico (uma vez por partida; não mexe no Elo dos bots). */
export function recordOnlineGame(o: {
  code: string; g: number; color: 'w' | 'b'; moves: string[]; result: Result; reason: string;
  opp: { name: string; rating: number; look: { color: string; acc: Accessory } }; tc: { base: number; inc: number } | null;
}): string {
  const id = `on-${o.code}-${o.g}`;
  const st = getState();
  // já guardada, ou apagada pelo jogador (não volta ao reabrir a sala)
  if (st.games.some((x) => x.id === id) || st.trash?.[id]) return id;
  const rec: GameRecord = {
    id, date: Date.now(), botId: 'online', botElo: o.opp.rating, color: o.color, startFen: START_FEN, moves: [...o.moves],
    result: o.result, reason: o.reason, rated: false, clock: o.tc ? { base: o.tc.base, inc: o.tc.inc } : undefined,
    online: { code: o.code, name: o.opp.name, rating: o.opp.rating, color: o.opp.look.color, acc: o.opp.look.acc },
  };
  const sc = userScore(o.result, o.color);
  update((s) => {
    s.games.unshift(rec);
    const os = (s.onlineStats = { ...(s.onlineStats ?? { w: 0, d: 0, l: 0 }) });
    if (sc === 1) os.w++; else if (sc === 0) os.l++; else os.d++;
  });
  bumpActivity('games');
  return id;
}
