// Aviso de skin conquistada: um cartão com brilho que aparece quando você ganha uma skin da coleção nova.
import { useEffect, useState } from 'preact/hooks';
import { getState, update, onChange, useStore } from '../store';
import { newlyEarned, UNLOCKS, RARITY } from '../data/unlocks';
import { SKIN2 } from './skins2';
import { Clawd } from './pixel';
import { sfx } from './sound';
import { tutorLook } from '../tutor/persona';
import { go } from './common';

let push: ((ids: string[], quiet?: boolean) => void) | null = null;

/** Marca as skins que acabaram de ser conquistadas e mostra o aviso. */
export function grantUnlocks(quiet = false) {
  const ids = newlyEarned(getState());
  if (!ids.length) return;
  const now = Date.now();
  update((s) => { s.unlocked = { ...(s.unlocked ?? {}) }; for (const id of ids) s.unlocked[id] = now; });
  push?.(ids, quiet);
}

export function UnlockHost() {
  useStore();
  const [queue, setQueue] = useState<string[]>([]);
  const [summary, setSummary] = useState(0);
  useEffect(() => {
    push = (ids, quiet) => {
      // várias de uma vez (progresso de antes da coleção existir): um aviso só
      if (quiet || ids.length > 3) { setSummary((n) => n + ids.length); sfx.star(); return; }
      setQueue((q) => [...q, ...ids]);
    };
    // o progresso que o jogador já tinha conta: confere ao abrir e a cada mudança
    const t = setTimeout(() => grantUnlocks(true), 1200);
    const off = onChange(() => queueMicrotask(() => grantUnlocks()));
    return () => { push = null; clearTimeout(t); off(); };
  }, []);
  const id = queue[0];
  useEffect(() => {
    if (!id) return;
    sfx.star();
    const t = setTimeout(() => setQueue((q) => q.slice(1)), 5200);
    return () => clearTimeout(t);
  }, [id]);
  useEffect(() => {
    if (!summary) return;
    const t = setTimeout(() => setSummary(0), 6500);
    return () => clearTimeout(t);
  }, [summary]);

  const look = tutorLook();
  const open = () => { setQueue([]); setSummary(0); go('ajustes/tutor'); };
  if (id) {
    const k = SKIN2[id], u = UNLOCKS[id], rar = RARITY[u?.r ?? 'comum'];
    return (
      <button class={`unlock-pop r-${u?.r}`} style={{ '--rar': rar.color, '--who': look.color }} onClick={open} aria-live="polite">
        <span class="up-ray" />
        <span class="up-sprite"><Clawd mood="cheer" color={look.color} acc={id as any} face={look.face} fit /></span>
        <span class="up-txt">
          <small>skin desbloqueada · <b>{rar.name}</b></small>
          <b>{k?.n ?? id}</b>
          <em>toque para usar →</em>
        </span>
      </button>
    );
  }
  if (summary) {
    return (
      <button class="unlock-pop r-rara" style={{ '--rar': RARITY.rara.color, '--who': look.color }} onClick={open}>
        <span class="up-ray" />
        <span class="up-sprite"><Clawd mood="cheer" color={look.color} acc={look.acc} face={look.face} fit="auto" /></span>
        <span class="up-txt">
          <small>coleção nova</small>
          <b>{summary} {summary === 1 ? 'skin desbloqueada' : 'skins desbloqueadas'}!</b>
          <em>pelo que você já jogou · ver →</em>
        </span>
      </button>
    );
  }
  return null;
}
