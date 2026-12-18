// Roleta de animações: toque no seu Clawd (na partida, ou no "Seu Clawd") e escolha uma das 6.
// As animações vêm da lojinha (aba Roleta); 3 já vêm com o jogo.
import { useEffect, useRef, useState } from 'preact/hooks';
import { getState, useStore } from '../store';
import { shownAcc } from '../data/unlocks';
import { wheelOf, wheelOwned, toggleWheel, WHEEL, WHEEL_MAX, RARITY, isOwned, type WheelEmote } from '../data/shop';
import { Clawd, type ClawdAnim } from './pixel';
import { Px } from './px';
import { emoteSound } from './sound';
import { go, toast } from './common';

/** Quanto tempo a animação fica no seu Clawd. */
export const EMOTE_MS = 2900;

/** Liga uma animação por EMOTE_MS (com som). Devolve [animação atual, disparar]. */
export function useEmote(onLaunch?: (a: ClawdAnim) => void): [ClawdAnim | null, (a: ClawdAnim) => void] {
  const [cur, setCur] = useState<ClawdAnim | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const launch = (a: ClawdAnim) => {
    clearTimeout(timer.current);
    // trocar a classe recomeça a animação do zero (mesmo repetindo a mesma)
    setCur(null);
    requestAnimationFrame(() => setCur(a));
    emoteSound(a);
    onLaunch?.(a);
    timer.current = window.setTimeout(() => setCur(null), EMOTE_MS);
  };
  return [cur, launch];
}

/** O Clawd grandão que salta da barra do jogador enquanto a animação toca (dá pra ver de longe). */
export function EmotePop({ anim, color, acc, down = false }: { anim: ClawdAnim | null | undefined; color?: string; acc?: any; down?: boolean }) {
  if (!anim) return null;
  return <span class={`emote-pop${down ? ' down' : ''}`} aria-hidden="true"><Clawd color={color} acc={acc} mood="idle" fit="auto" anim={anim} /></span>;
}

/** A roleta em si: 6 fatias em volta, a escolhida no meio. 1–6 no teclado, Esc fecha. */
export function EmoteWheel({ onPick, onClose }: { onPick: (w: WheelEmote) => void; onClose: () => void }) {
  const s = useStore();
  const list = wheelOf(s);
  const [sel, setSel] = useState<number>(-1);
  const color = s.online.color, acc = shownAcc(s.online.acc, s);
  const pick = (i: number) => {
    const w = list[i];
    if (!w) { onClose(); go('loja/wheel'); return; }
    onPick(w);
    onClose();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (['Escape', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Enter', ' ', '1', '2', '3', '4', '5', '6'].includes(e.key)) e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      else if (/^[1-6]$/.test(e.key)) { e.preventDefault(); pick(+e.key - 1); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setSel((x) => (x + 1 + WHEEL_MAX) % WHEEL_MAX); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setSel((x) => (x - 1 + WHEEL_MAX) % WHEEL_MAX); }
      else if ((e.key === 'Enter' || e.key === ' ') && sel >= 0) { e.preventDefault(); pick(sel); }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });
  const cur = sel >= 0 ? list[sel] : undefined;
  return (
    <div class="ew-back" onClick={onClose} role="dialog" aria-label="Roleta de animações">
      <div class="ew" onClick={(e) => e.stopPropagation()} style={sel >= 0 ? { '--ew-a': `${sel * 60 - 30}deg` } : undefined}>
        <div class={`ew-ring${sel >= 0 ? ' hl' : ''}`} />
        {Array.from({ length: WHEEL_MAX }, (_, i) => {
          const w = list[i];
          const a = (i * 60 - 90) * Math.PI / 180;
          return (
            <button key={i} type="button" class={`ew-slot${sel === i ? ' on' : ''}${w ? '' : ' empty'}`}
              style={{ left: `${50 + 36 * Math.cos(a)}%`, top: `${50 + 36 * Math.sin(a)}%` }}
              onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)} onClick={() => pick(i)}
              aria-label={w ? `${i + 1}: ${w.n}` : `${i + 1}: vazio (lojinha)`}>
              {w ? <>
                <span class="ew-av"><Clawd color={color} acc={acc} mood="idle" fit="auto" anim={sel === i ? w.anim : undefined} /></span>
                <span class="ew-ico" aria-hidden="true"><Px n={w.ico} /></span>
              </> : <span class="ew-plus" aria-hidden="true">+</span>}
              <span class="ew-key" aria-hidden="true">{i + 1}</span>
            </button>
          );
        })}
        <div class="ew-mid">
          {cur ? <><b>{cur.n}</b><small>{cur.d}</small></>
            : sel >= 0 ? <><b>Vazio</b><small>compre mais na lojinha</small></>
            : <><b>Roleta</b><small>escolha uma animação</small></>}
        </div>
      </div>
      <button type="button" class="ew-close btn sm ghost" onClick={onClose}>Fechar<span class="only-desk"> (Esc)</span></button>
    </div>
  );
}

/** "Seu Clawd": prévia clicável (abre a roleta) e quais animações vão na roleta. */
export function WheelPicker() {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [anim, launch] = useEmote();
  const inWheel = wheelOf(s).map((w) => w.id);
  const color = s.online.color, acc = shownAcc(s.online.acc, s);
  const toShop = WHEEL.filter((w) => !isOwned(`wheel:${w.id}`, s)).length;
  const toggle = (w: WheelEmote) => {
    const r = toggleWheel(w.id);
    if (r === 'full') toast(`A roleta já tem ${WHEEL_MAX}: tire uma antes.`);
    else if (r === 'added') launch(w.anim);
  };
  return (
    <div class="card wheel-pick">
      <button type="button" class="wp-me" onClick={() => setOpen(true)} title="Abrir a roleta" aria-label="Abrir a roleta de animações">
        <Clawd color={color} acc={acc} mood="happy" fit="auto" anim={anim ?? undefined} />
        <span class="wp-tap">toque em mim</span>
      </button>
      <div class="grow" style={{ minWidth: 0 }}>
        <div class="wp-head"><b>Roleta de animações</b><span class="muted small">{inWheel.length}/{WHEEL_MAX} na roleta</span></div>
        <p class="muted small" style={{ margin: '2px 0 8px' }}>Na partida, toque no seu Clawd para abrir a roleta. Escolha aqui quais vão nela:</p>
        <div class="wp-list">
          {wheelOwned(getState()).map((w) => {
            const on = inWheel.includes(w.id);
            return (
              <button key={w.id} type="button" class={`wp-item${on ? ' on' : ''}`} style={{ '--rar': RARITY[w.r].color }} onClick={() => toggle(w)}
                aria-pressed={on} title={on ? 'Tirar da roleta' : 'Pôr na roleta'}>
                <span class="wp-ico" aria-hidden="true"><Px n={w.ico} /></span>{w.n}
                {on && <i class="wp-n" aria-hidden="true">{inWheel.indexOf(w.id) + 1}</i>}
              </button>
            );
          })}
          {toShop > 0 && <a class="wp-item shop" href="#/loja/wheel">+{toShop} na lojinha</a>}
        </div>
      </div>
      {open && <EmoteWheel onPick={(w) => launch(w.anim)} onClose={() => setOpen(false)} />}
    </div>
  );
}
