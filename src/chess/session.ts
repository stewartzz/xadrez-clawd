import { update, getState, glicko, bumpActivity, type CurrentGame, type GameRecord } from '../store';
import { botById } from '../data/bots';

export type Result = '1-0' | '0-1' | '1/2-1/2';

export function userScore(result: Result, color: 'w' | 'b') {
  if (result === '1/2-1/2') return 0.5;
  return (result === '1-0') === (color === 'w') ? 1 : 0;
}

/** Encerra a partida atual: atualiza Elo (se valendo), estatísticas e histórico. */
export function finishGame(cur: CurrentGame, result: Result, reason: string): GameRecord {
  const bot = botById(cur.botId);
  const s0 = getState();
  const score = userScore(result, cur.color);
  const rec: GameRecord = {
    id: cur.id, date: Date.now(), botId: bot.id, botElo: bot.elo, color: cur.color, startFen: cur.startFen, moves: [...cur.moves],
    result, reason, rated: cur.rated, clock: cur.clock ? { base: cur.clock.base, inc: cur.clock.inc } : undefined,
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
    const st = (s.botStats[bot.id] ??= { w: 0, d: 0, l: 0 });
    if (counts) { if (score === 1) st.w++; else if (score === 0) st.l++; else st.d++; }
    s.games.unshift(rec);
    if (s.current?.id === cur.id) s.current = null;
  });
  bumpActivity('games');
  return rec;
}
