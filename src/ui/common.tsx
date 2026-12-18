import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Pixels, Clawd } from './pixel';
import { pieceSvg } from './pieces';
import { fmt } from '../chess/util';
import type { Bot } from '../data/bots';
import { CLS_INFO, type Cls } from '../tutor/explain';
import { useStore, update } from '../store';

// ---------- roteamento por hash ----------
export function useRoute(): string[] {
  const get = () => (location.hash.replace(/^#\/?/, '') || '').split('/').filter(Boolean).map(decodeURIComponent);
  const [r, set] = useState(get());
  useEffect(() => {
    const f = () => { set(get()); window.scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return r;
}
export const go = (path: string) => { location.hash = '#/' + path.replace(/^\//, ''); };

// ---------- toast ----------
let toastSet: ((s: string | null) => void) | null = null;
export function toast(msg: string) { toastSet?.(msg); }
export function ToastHost() {
  const [m, set] = useState<string | null>(null);
  const t = useRef(0);
  toastSet = (s) => { set(s); clearTimeout(t.current); t.current = window.setTimeout(() => set(null), 2600); };
  return m ? <div class="toast" role="status">{m}</div> : null;
}

// ---------- ícones pixel ----------
const ICONS: Record<string, string[]> = {
  home: ['....X....', '...XXX...', '..XXXXX..', '.XXXXXXX.', 'XXXXXXXXX', '.X.....X.', '.X.XXX.X.', '.X.X.X.X.', '.XXXXXXX.'],
  play: ['...XX....', '..XXXX...', '.XXXXXX..', 'XX.XXXX..', 'X..XXXX..', '...XXXX..', '..XXXXX..', '.XXXXXXX.', 'XXXXXXXXX'],
  learn: ['XXXX.XXXX', 'X..X.X..X', 'X.XX.XX.X', 'X..X.X..X', 'X.XX.XX.X', 'X..X.X..X', 'XXXXXXXXX', '....X....'],
  puzzle: ['...XX....', '...XX....', 'XXXXXXXX.', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXXX', '.XXXXXXXX', 'XXXXXXXXX', 'XXXXXXXX.'],
  search: ['.XXXX....', 'X....X...', 'X....X...', 'X....X...', '.XXXX....', '.....XX..', '......XX.', '.......XX'],
  chart: ['.......XX', '.......XX', '....XX.XX', '....XX.XX', '.XX.XX.XX', '.XX.XX.XX', '.XX.XX.XX', 'XXXXXXXXX'],
  gear: ['...X.X...', '.X.XXX.X.', '..XXXXX..', 'XXXX.XXXX', '..XXXXX..', '.X.XXX.X.', '...X.X...'],
  undo: ['..X......', '.XX......', 'XXXXXXX..', '.XX....X.', '..X.....X', '........X', '.......X.', '..XXXXX..'],
  flip: ['..XXXXX..', '.X.....X.', 'X.......X', 'X.....XXX', '.......X.', '.X.......', 'XXX.....X', 'X.......X', '.X.....X.', '..XXXXX..'],
  bulb: ['..XXXXX..', '.X.....X.', 'X.......X', 'X.......X', '.X.....X.', '..X...X..', '..XXXXX..', '..XXXXX..', '...XXX...'],
  flag: ['XXXXXXX..', 'XXXXXXXX.', 'XXXXXXX..', 'X........', 'X........', 'X........', 'X........', 'X........'],
  first: ['X......X', 'X.....XX', 'X....XXX', 'X...XXXX', 'X....XXX', 'X.....XX', 'X......X'],
  prev: ['.....X', '....XX', '...XXX', '..XXXX', '...XXX', '....XX', '.....X'],
  next: ['X.....', 'XX....', 'XXX...', 'XXXX..', 'XXX...', 'XX....', 'X.....'],
  last: ['X......X', 'XX.....X', 'XXX....X', 'XXXX...X', 'XXX....X', 'XX.....X', 'X......X'],
  bolt: ['....XX', '...XX.', '..XX..', '.XXXXX', '...XX.', '..XX..', '.XX...', 'XX....'],
  heart: ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
  eye: ['..XXXXX..', '.X.....X.', 'X..XXX..X', 'X..XXX..X', '.X.....X.', '..XXXXX..'],
  check: ['........X', '.......XX', '......XX.', 'X....XX..', 'XX..XX...', '.XXXX....', '..XX.....'],
  x: ['X.....X', 'XX...XX', '.XX.XX.', '..XXX..', '.XX.XX.', 'XX...XX', 'X.....X'],
  retry: ['..XXXX...', '.X....X.X', 'X......XX', 'X.....XXX', 'X........', '.X....X..', '..XXXX...'],
  book: ['XXXXXXX.', 'X.....XX', 'X.XXX.XX', 'X.....XX', 'X.XXX.XX', 'X.....XX', 'XXXXXXXX', '.XXXXXXX'],
  shop: ['XXXXXXXXX', 'X.X.X.X.X', 'XXXXXXXXX', '.X.....X.', '.X.XXX.X.', '.X.X.X.X.', '.X.X.X.X.', '.XXXXXXX.'],
  map: ['X..XX..X.', 'XXX.XXX.X', 'X.X.X.XXX', 'X.X.X.X.X', 'X.X.X.X.X', 'X.X.X.X.X', 'XXX.XXX.X', 'X..XX..XX'],
  trophy: ['XXXXXXXXX', 'X.XXXXX.X', 'X.XXXXX.X', '.XXXXXXX.', '..XXXXX..', '...XXX...', '....X....', '..XXXXX..'],
  target: ['..XXXXX..', '.X.....X.', 'X..XXX..X', 'X.X...X.X', 'X.X.X.X.X', 'X.X...X.X', 'X..XXX..X', '.X.....X.', '..XXXXX..'],
  sun: ['....X....', '.X.....X.', '...XXX...', '..XXXXX..', 'X.XXXXX.X', '..XXXXX..', '...XXX...', '.X.....X.', '....X....'],
  globe: ['..XXXXX..', '.X..X..X.', 'X..X.X..X', 'XXXXXXXXX', 'X..X.X..X', 'XXXXXXXXX', 'X..X.X..X', '.X..X..X.', '..XXXXX..'],
  pin: ['XXXXXXX', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', 'XXX.XXX', 'XX...XX', 'X.....X'],
  arrow: ['...XXXXX', '.....XXX', '....XXXX', '...XXX.X', '..XXX...', '.XXX....', 'XXX.....', 'XX......'],
  pinOff: ['XXXXXXX', 'X.....X', 'X.....X', 'X.....X', 'X.....X', 'X..X..X', 'X.X.X.X', 'XX...XX'],
  trash: ['..XXX..', 'XXXXXXX', '.......', '.XXXXX.', '.X.X.X.', '.X.X.X.', '.X.X.X.', '.XXXXX.'],
  chat: ['XXXXXXXXX', 'X.......X', 'X.XX.XX.X', 'X.......X', 'XXXXXXXXX', '..XX.....', '.XX......', 'XX.......'],
  moon: ['...XXX...', '.XXXX..X.', '.XXX..XXX', 'XXXX...X.', 'XXXX.....', 'XXXXX...X', '.XXXXXXXX', '.XXXXXXX.', '...XXX...'],
};
export function Icon({ name, class: cls }: { name: keyof typeof ICONS | string; class?: string }) {
  return <Pixels rows={ICONS[name] ?? ICONS.home} palette={{ X: 'currentColor' }} class={cls ?? 'icon'} />;
}

// ---------- modo claro / escuro ----------
const DARK_Q = '(prefers-color-scheme: dark)';
/** true quando o sistema está no modo escuro (acompanha as mudanças). */
export function useSystemDark() {
  const [dark, setDark] = useState(() => matchMedia(DARK_Q).matches);
  useEffect(() => {
    const mq = matchMedia(DARK_Q);
    const f = () => setDark(mq.matches);
    mq.addEventListener?.('change', f);
    return () => mq.removeEventListener?.('change', f);
  }, []);
  return dark;
}

/** Troca rápida entre claro e escuro (a opção "Auto", que segue o sistema, fica em Ajustes). */
export function ThemeToggle({ variant = 'icon' }: { variant?: 'icon' | 'nav' }) {
  const theme = useStore().settings.theme;
  const sys = useSystemDark();
  const dark = theme === 'dark' || (theme === 'auto' && sys);
  const label = dark ? 'Modo claro' : 'Modo escuro';
  const toggle = () => update((s) => { s.settings.theme = dark ? 'light' : 'dark'; });
  if (variant === 'nav') {
    return <button type="button" class="nav-item" onClick={toggle} aria-label={label} title={label}><span class="ni"><Icon name={dark ? 'sun' : 'moon'} /></span><span class="nl">{label}</span></button>;
  }
  return <button type="button" class="btn icon theme-toggle" onClick={toggle} title={label} aria-label={label}><Icon name={dark ? 'sun' : 'moon'} /></button>;
}

// ---------- modal ----------
export function Modal({ children, onClose }: { children: ComponentChildren; onClose?: () => void }) {
  return (
    <div class="modal-back" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div class="modal">{children}</div>
    </div>
  );
}

// ---------- peças capturadas ----------
export function Captured({ pieces, color, adv }: { pieces: string[]; color: 'w' | 'b'; adv: number }) {
  return (
    <div class="captured">
      {pieces.map((t, i) => <span key={i} dangerouslySetInnerHTML={{ __html: pieceSvg(color, t).replace('<svg', '<svg class="board-mini"') }} style={{ '--wf': '#FAF9F5', '--ws': '#141413', '--bf': '#2B2926', '--bs': '#E8957A', '--bo': '#2B2926' } as any} />)}
      {adv > 0 && <span class="adv">+{adv}</span>}
    </div>
  );
}

export function BotAvatar({ bot, mood = 'idle' }: { bot: Bot; mood?: any }) {
  return <Clawd color={bot.color} acc={bot.acc} face={bot.face} mood={mood} title={bot.name} />;
}

// ---------- lista de lances ----------
export function MoveList({ sans, cur, onPick, cls }: { sans: string[]; cur: number; onPick?: (ply: number) => void; cls?: (Cls | null)[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector('.cur') as HTMLElement | null;
    if (el && ref.current) {
      const box = ref.current;
      const top = el.offsetTop - box.clientHeight / 2;
      box.scrollTo({ top, behavior: 'smooth' });
    } else if (ref.current && cur >= sans.length - 1) ref.current.scrollTop = ref.current.scrollHeight;
  }, [cur, sans.length]);
  const rows = [];
  for (let i = 0; i < sans.length; i += 2) {
    rows.push(<div key={'n' + i} class="n">{i / 2 + 1}.</div>);
    for (const j of [i, i + 1]) {
      if (j >= sans.length) { rows.push(<div key={'e' + j} />); continue; }
      const c = cls?.[j];
      rows.push(
        <div key={j} class={`m${cur === j ? ' cur' : ''}`} onClick={() => onPick?.(j)}>
          {fmt(sans[j])}
          {c && CLS_INFO[c] && !['best', 'excellent', 'good', 'book', 'forced'].includes(c) && <span class={`cls c-${c}`} style={{ background: 'transparent', color: cur === j ? '#fff' : undefined }}>{CLS_INFO[c].sym}</span>}
        </div>,
      );
    }
  }
  return <div class="moves" ref={ref}>{rows}</div>;
}

// ---------- barra de avaliação ----------
export function EvalBar({ cp, mate, orientation }: { cp: number | null; mate: number | null; orientation: 'w' | 'b' }) {
  let pct = 50;
  if (mate != null) pct = mate > 0 ? 100 : mate < 0 ? 0 : 50;
  else if (cp != null) pct = 50 + 50 * (2 / (1 + Math.exp(-0.004 * cp)) - 1);
  const label = mate != null ? (mate === 0 ? '#' : 'M' + Math.abs(mate)) : cp != null ? Math.abs(cp / 100).toFixed(1) : '';
  return (
    <div class={`evalbar${orientation === 'b' ? ' flip' : ''}`} title="avaliação do motor">
      <i style={{ height: `${pct}%` }} />
      <span style={{ [pct >= 50 === (orientation === 'w') ? 'bottom' : 'top']: '4px', color: pct >= 50 ? '#2B2926' : '#FAF9F5' }}>{label}</span>
    </div>
  );
}

export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return <button class={`switch${on ? ' on' : ''}`} role="switch" aria-checked={on} onClick={() => onChange(!on)} />;
}

export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: { v: T; label: preact.ComponentChildren }[]; onChange: (v: T) => void }) {
  return (
    <div class="seg">
      {options.map((o) => <button key={String(o.v)} class={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>{o.label}</button>)}
    </div>
  );
}

export function useInterval(fn: () => void, ms: number | null) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (ms == null) return;
    const id = setInterval(() => ref.current(), ms);
    return () => clearInterval(id);
  }, [ms]);
}

export function fmtClock(ms: number) {
  const s = Math.max(0, ms) / 1000;
  if (s < 20) return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

export function timeAgo(t: number) {
  const d = (Date.now() - t) / 1000;
  if (d < 60) return 'agora';
  if (d < 3600) return `há ${Math.floor(d / 60)} min`;
  if (d < 86400) return `há ${Math.floor(d / 3600)} h`;
  const days = Math.floor(d / 86400);
  return days === 1 ? 'ontem' : `há ${days} dias`;
}

/** Largura atual de um elemento (ResizeObserver), para desenhar SVG em pixels reais. */
export function useWidth<T extends HTMLElement>(initial = 600) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}
