// O jogador online deste aparelho (usado nas salas e nos convites das mensagens).
import { getState, update } from '../store';
import { shownAcc } from '../data/unlocks';
import { acctTag, cloudInfo } from '../sync/cloud';
import { onlineRatingCached } from '../sync/social';
import { randomId } from './mqtt';
import type { Player } from './room';

/** O seu jogador online (cria o id deste aparelho na primeira vez). */
export function myPlayer(): Player {
  let s = getState();
  if (!s.online.id) {
    const id = 'p' + randomId(11);
    update((st) => { st.online.id = id; });
    s = getState();
  }
  const acct = acctTag();
  const user = cloudInfo().session?.username;
  const or = onlineRatingCached();
  return { id: s.online.id, name: (s.name || 'Jogador').slice(0, 24), rating: s.rating, look: { color: s.online.color, acc: shownAcc(s.online.acc, s) }, ...(acct ? { acct } : {}), ...(user ? { user } : {}), ...(or ? { or } : {}) };
}
