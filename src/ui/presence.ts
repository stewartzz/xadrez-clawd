// Pequenos ganchos para as animações do Clawd nas barras dos jogadores.
import { useEffect, useState } from 'preact/hooks';
import { getState } from '../store';
import { helloOf } from '../data/shop';
import { emoteSound } from './sound';

/** AFK: true depois de `ms` sem `key` mudar enquanto `active` (ex.: é a vez dele e ninguém mexeu). */
export function useIdle(key: unknown, active: boolean, ms = 60000): boolean {
  const [since, setSince] = useState(() => Date.now());
  const [, tick] = useState(0);
  useEffect(() => { setSince(Date.now()); }, [key, active]);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => tick((x) => x + 1), 3000);
    return () => clearInterval(t);
  }, [active]);
  return active && Date.now() - since >= ms;
}

/** Com o emote Aceno equipado, o seu Clawd acena (com som) por alguns segundos quando a partida começa. */
export function useGreeting(start: boolean, ms = 3600): boolean {
  const [on, setOn] = useState(() => start && !!helloOf(getState()));
  useEffect(() => {
    if (!on) return;
    emoteSound('greet');
    const t = setTimeout(() => setOn(false), ms);
    return () => clearTimeout(t);
  }, []);
  return on;
}
