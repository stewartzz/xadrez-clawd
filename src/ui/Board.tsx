import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { shownBoard } from '../data/shop';
import { Chess } from 'chess.js';
import { pieceSvg } from './pieces';
import { FILES, looseChess, sqToXY, xyToSq } from '../chess/util';
import { useStore, update } from '../store';
import { PixelStar } from './pixel';
import { sfx } from './sound';
import { Icon } from './common';

export type ArrowColor = 'clay' | 'olive' | 'sky' | 'red' | 'ink' | 'gold';
export interface Arrow { from: string; to: string; color?: ArrowColor }
export interface Badge { text: string; cls: string }

export interface BoardProps {
  fen: string;
  orientation?: 'w' | 'b';
  /** quem o usuário pode mover */
  movable?: 'w' | 'b' | 'both' | 'none';
  onMove?: (uci: string) => void;
  lastMove?: string | null;
  arrows?: Arrow[];
  marks?: Record<string, string>;
  stars?: string[];
  badges?: Record<string, Badge>;
  /** posição sem reis / sem validação (exercícios) */
  loose?: boolean;
  dim?: boolean;
  /** casas destacadas como "toque aqui" (dica) */
  pulse?: string[];
  onSquareClick?: (sq: string) => void;
  /** casa do rei derrotado: a peça "deita" (fim de partida) */
  fallen?: string;
  /** Jornada: as peças desta cor ficam na "neblina" (quase invisíveis) */
  fog?: 'w' | 'b';
}

interface PieceItem { id: number; sq: string; color: 'w' | 'b'; type: string }
interface Ghost extends PieceItem { key: string }

// ---- setas e círculos desenhados pelo jogador ----
// No computador: botão direito arrastando = seta; botão direito numa casa = círculo; clique esquerdo apaga.
// Shift = verde, Ctrl = vermelho, Alt = azul (sem tecla: a cor escolhida em Ajustes).
// No celular (ou com o botão esquerdo): liga a "caneta" (DrawTools) e arrasta o dedo.
export type DrawColor = 'gold' | 'olive' | 'red' | 'sky';
export const DRAW_COLORS: { c: DrawColor; label: string }[] = [
  { c: 'gold', label: 'amarela' }, { c: 'olive', label: 'verde' }, { c: 'red', label: 'vermelha' }, { c: 'sky', label: 'azul' },
];
interface Ring { sq: string; color: ArrowColor }
let penOn = false;
let clearTick = 0;
const drawSubs = new Set<() => void>();
const drawEmit = () => drawSubs.forEach((f) => f());
export function setPen(v: boolean) { if (penOn !== v) { penOn = v; drawEmit(); } }
export function clearDrawings() { clearTick++; drawEmit(); }
export function useDrawState() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); drawSubs.add(f); return () => { drawSubs.delete(f); }; }, []);
  return { pen: penOn, clearTick };
}

function parse(fen: string) {
  const out: Omit<PieceItem, 'id'>[] = [];
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, ri) => {
    let x = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { x += +ch; continue; }
      out.push({ sq: FILES[x] + (8 - ri), color: ch === ch.toUpperCase() ? 'w' : 'b', type: ch.toLowerCase() });
      x++;
    }
  });
  return out;
}

const dist = (a: string, b: string) => { const [ax, ay] = sqToXY(a); const [bx, by] = sqToXY(b); return Math.abs(ax - bx) + Math.abs(ay - by); };

export function Board(props: BoardProps) {
  const { fen, orientation = 'w', movable = 'none', onMove, lastMove, arrows, marks, stars, badges, loose, dim, pulse, fallen, fog } = props;
  const S = useStore(), st = S.settings;
  const ref = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string; color: 'w' | 'b' } | null>(null);
  const drag = useRef<{
    sq: string; id: number; x0: number; y0: number; started: boolean; toggle: boolean;
    /** posição do ponteiro e "pêndulo": a peça balança pendurada enquanto é arrastada */
    cx: number; cy: number; touch: boolean; px: number; vx: number; th: number; om: number; raf: number;
  } | null>(null);
  const drawBus = useDrawState();
  const [drawn, setDrawn] = useState<{ arrows: Arrow[]; rings: Ring[] }>({ arrows: [], rings: [] });
  const drawing = useRef<{ from: string; to: string; color: ArrowColor; pid: number } | null>(null);
  const [drawPreview, setDrawPreview] = useState<{ from: string; to: string; color: ArrowColor } | null>(null);
  useEffect(() => { setDrawn((d) => d.arrows.length || d.rings.length ? { arrows: [], rings: [] } : d); }, [fen, drawBus.clearTick]);
  const dropped = useRef<{ id: number; fen: string } | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  // ---- identidade das peças entre posições (para animar o movimento) ----
  const prevRef = useRef<PieceItem[]>([]);
  const nextId = useRef(1);
  // peça capturada: continua um instante na casa e some (fade) enquanto a outra chega
  const ghostsRef = useRef<Ghost[]>([]);
  const ghostSeq = useRef(0);
  const [, ghostTick] = useState(0);
  const pieces = useMemo(() => {
    const now = parse(fen);
    const prev = prevRef.current;
    const used = new Set<number>();
    const result: PieceItem[] = [];
    const pending: Omit<PieceItem, 'id'>[] = [];
    for (const p of now) {
      const m = prev.find((q) => !used.has(q.id) && q.sq === p.sq && q.color === p.color && q.type === p.type);
      if (m) { used.add(m.id); result.push({ ...p, id: m.id }); } else pending.push(p);
    }
    for (const p of pending) {
      let best: PieceItem | null = null; let bd = 99;
      for (const q of prev) {
        if (used.has(q.id) || q.color !== p.color || q.type !== p.type || now.some((n) => n.sq === q.sq && n.color === q.color && n.type === q.type)) continue;
        const d = dist(q.sq, p.sq); if (d < bd) { bd = d; best = q; }
      }
      if (best) { used.add(best.id); result.push({ ...p, id: best.id }); } else result.push({ ...p, id: nextId.current++ });
    }
    const gone = prev.filter((q) => !used.has(q.id));
    // só num lance normal (1 peça sai); pulos grandes de posição (nova partida, navegar na revisão) não deixam fantasma
    ghostsRef.current = st.anim > 0 && prev.length > 0 && gone.length === 1 && result.length === prev.length - 1
      ? gone.map((g) => ({ ...g, key: 'g' + ghostSeq.current++ })) : [];
    prevRef.current = result;
    return result;
  }, [fen]);
  useEffect(() => {
    if (!ghostsRef.current.length) return;
    const t = setTimeout(() => { ghostsRef.current = []; ghostTick((x) => x + 1); }, st.anim + 80);
    return () => clearTimeout(t);
  }, [fen]);

  // ---- lances legais ----
  const game = useMemo(() => {
    try { return loose ? looseChess(fen) : new Chess(fen); } catch { try { return looseChess(fen); } catch { return null; } }
  }, [fen, loose]);
  const turn = (fen.split(' ')[1] || 'w') as 'w' | 'b';
  const canMoveColor = (c: 'w' | 'b') => movable === 'both' ? c === turn : movable === c && turn === c;
  const dests = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!game || movable === 'none') return map;
    try {
      for (const m of game.moves({ verbose: true })) {
        const arr = map.get(m.from) ?? []; arr.push(m.to); map.set(m.from, arr);
      }
    } catch { /* posição estranha */ }
    return map;
  }, [game, movable]);

  useEffect(() => { setSelected(null); setPromo(null); }, [fen]);

  const inCheck = useMemo(() => { try { return !loose && game ? game.inCheck() : false; } catch { return false; } }, [game, loose]);
  const checkSq = useMemo(() => inCheck ? pieces.find((p) => p.type === 'k' && p.color === turn)?.sq : undefined, [inCheck, pieces, turn]);

  const toXY = (sq: string) => { const [x, y] = sqToXY(sq); return orientation === 'w' ? [x, 7 - y] : [7 - x, y]; };
  const squareAt = (cx: number, cy: number): string | null => {
    const r = ref.current?.getBoundingClientRect(); if (!r) return null;
    const x = Math.floor(((cx - r.left) / r.width) * 8); const y = Math.floor(((cy - r.top) / r.height) * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return orientation === 'w' ? xyToSq(x, 7 - y) : xyToSq(7 - x, y);
  };
  const pieceAt = (sq: string) => pieces.find((p) => p.sq === sq);

  function tryMove(from: string, to: string) {
    const p = pieceAt(from);
    if (!p) return;
    const lastRank = p.color === 'w' ? '8' : '1';
    if (p.type === 'p' && to[1] === lastRank) {
      if (st.autoQueen) { onMove?.(from + to + 'q'); }
      else { setPromo({ from, to, color: p.color }); return; }
    } else onMove?.(from + to);
    setSelected(null);
  }

  // devolve a peça arrastada para a casa onde ela está na posição atual (a de origem, se o lance não valeu).
  // Importante: nunca apagar o transform inline — é ele que posiciona a peça; sem ele a peça ia para o canto.
  const orientRef = useRef(orientation); orientRef.current = orientation;
  function clearDragStyle(id: number, animate: boolean) {
    const el = ref.current?.querySelector<HTMLElement>(`[data-id="${id}"]`);
    if (!el) return;
    if (!animate) { el.style.transition = 'none'; }
    el.classList.remove('dragging');
    const p = prevRef.current.find((q) => q.id === id);
    if (p) {
      const [fx, fy] = sqToXY(p.sq);
      const [x, y] = orientRef.current === 'w' ? [fx, 7 - fy] : [7 - fx, fy];
      el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
    }
    if (!animate) { void el.offsetWidth; el.style.transition = ''; }
  }

  /** desenha a peça arrastada sob o ponteiro, inclinada pelo pêndulo */
  function paintDrag() {
    const d = drag.current; if (!d || !d.started || !ref.current) return;
    const el = ref.current.querySelector<HTMLElement>(`[data-id="${d.id}"]`); if (!el) return;
    const r = ref.current.getBoundingClientRect();
    const size = r.width / 8;
    el.classList.add('dragging');
    const tilt = Math.abs(d.th) > 0.05 ? ` rotate(${d.th.toFixed(2)}deg)` : '';
    el.style.transform = `translate(${d.cx - r.left - size / 2}px, ${d.cy - r.top - size / 2 - (d.touch ? size * 0.4 : 0)}px)${tilt} scale(${d.touch ? 1.35 : 1.08})`;
  }
  function swayLoop() {
    const d = drag.current; if (!d) return;
    // velocidade horizontal suavizada → ângulo-alvo; mola amortecida dá o balanço (passa do ponto e volta)
    const dx = d.cx - d.px; d.px = d.cx;
    d.vx = d.vx * 0.7 + dx * 0.3;
    const target = Math.max(-26, Math.min(26, d.vx * 1.7));
    d.om = (d.om + (target - d.th) * 0.14) * 0.82;
    d.th += d.om;
    paintDrag();
    d.raf = requestAnimationFrame(swayLoop);
  }
  function stopSway() { const d = drag.current; if (d?.raf) cancelAnimationFrame(d.raf); }

  useLayoutEffect(() => {
    const d = dropped.current;
    if (d && d.fen !== fen) { clearDragStyle(d.id, false); dropped.current = null; }
  }, [fen]);

  const drawColor = (e: PointerEvent): ArrowColor =>
    e.ctrlKey || e.metaKey ? 'red' : e.altKey ? 'sky' : e.shiftKey ? 'olive' : (st.arrowColor ?? 'gold');

  function finishDraw(to: string | null) {
    const dw = drawing.current; drawing.current = null; setDrawPreview(null);
    if (!dw) return;
    const end = to ?? dw.to;
    setDrawn((d) => {
      if (end === dw.from) {
        const old = d.rings.find((r) => r.sq === end);
        const rings = d.rings.filter((r) => r.sq !== end);
        if (!old || old.color !== dw.color) rings.push({ sq: end, color: dw.color });
        return { ...d, rings };
      }
      const old = d.arrows.find((a) => a.from === dw.from && a.to === end);
      const arrows = d.arrows.filter((a) => !(a.from === dw.from && a.to === end));
      if (!old || old.color !== dw.color) arrows.push({ from: dw.from, to: end, color: dw.color });
      return { ...d, arrows };
    });
  }

  function onDown(e: PointerEvent) {
    if (promo) return;
    const rightBtn = e.pointerType === 'mouse' && e.button === 2;
    if ((rightBtn || (drawBus.pen && e.button === 0)) && !drag.current) {
      const sq = squareAt(e.clientX, e.clientY); if (!sq) return;
      const color = drawColor(e);
      drawing.current = { from: sq, to: sq, color, pid: e.pointerId };
      setDrawPreview({ from: sq, to: sq, color });
      setSelected(null);
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      return;
    }
    if (dim) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const sq = squareAt(e.clientX, e.clientY); if (!sq) return;
    if (drawn.arrows.length || drawn.rings.length) setDrawn({ arrows: [], rings: [] });
    props.onSquareClick?.(sq);
    if (movable === 'none') return;
    if (selected && sq !== selected && (dests.get(selected) || []).includes(sq)) { tryMove(selected, sq); return; }
    const p = pieceAt(sq);
    if (p && canMoveColor(p.color)) {
      const toggle = selected === sq;
      setSelected(sq);
      drag.current = { sq, id: p.id, x0: e.clientX, y0: e.clientY, started: false, toggle, cx: e.clientX, cy: e.clientY, touch: e.pointerType === 'touch', px: e.clientX, vx: 0, th: 0, om: 0, raf: 0 };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } else setSelected(null);
  }

  function onMovePtr(e: PointerEvent) {
    const dw = drawing.current;
    if (dw && e.pointerId === dw.pid) {
      const sq = squareAt(e.clientX, e.clientY);
      if (sq && sq !== dw.to) { dw.to = sq; setDrawPreview({ from: dw.from, to: sq, color: dw.color }); }
      return;
    }
    const d = drag.current; if (!d) return;
    if (!d.started && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return;
    d.cx = e.clientX; d.cy = e.clientY;
    if (!d.started) {
      d.started = true; d.px = e.clientX;
      if ((st.sway ?? true) && st.anim > 0) d.raf = requestAnimationFrame(swayLoop);
    }
    paintDrag();
    const size = ref.current!.getBoundingClientRect().width / 8;
    setHover(squareAt(e.clientX, e.clientY - (d.touch ? size * 0.4 : 0)));
  }

  function onUp(e: PointerEvent) {
    if (drawing.current && e.pointerId === drawing.current.pid) { finishDraw(squareAt(e.clientX, e.clientY)); return; }
    stopSway();
    const d = drag.current; drag.current = null; setHover(null);
    if (!d) return;
    if (!d.started) { if (d.toggle) setSelected(null); return; }
    const r = ref.current!.getBoundingClientRect();
    const target = squareAt(e.clientX, e.clientY - (e.pointerType === 'touch' ? (r.width / 8) * 0.4 : 0));
    if (target && target !== d.sq && (dests.get(d.sq) || []).includes(target)) {
      dropped.current = { id: d.id, fen };
      const p = pieceAt(d.sq);
      // posiciona a peça na casa de destino sem animação enquanto a posição atualiza
      const el = ref.current!.querySelector<HTMLElement>(`[data-id="${d.id}"]`);
      if (el) { const [x, y] = toXY(target); el.style.transform = `translate(${x * 100}%, ${y * 100}%)`; el.classList.remove('dragging'); }
      tryMove(d.sq, target);
      if (p && p.type === 'p' && (target[1] === '8' || target[1] === '1') && !st.autoQueen) return;
      setTimeout(() => { if (dropped.current && dropped.current.fen === fen) { clearDragStyle(d.id, true); dropped.current = null; } }, 60);
    } else {
      clearDragStyle(d.id, true);
      if (target && target !== d.sq) sfx.illegal();
      if (target !== d.sq) setSelected(null);
    }
  }

  function choosePromo(t: string) {
    if (!promo) return;
    const pr = promo; setPromo(null);
    onMove?.(pr.from + pr.to + t);
    setSelected(null);
    if (dropped.current) setTimeout(() => { if (dropped.current) { clearDragStyle(dropped.current.id, true); dropped.current = null; } }, 60);
  }

  // seta desenhada: reta, ou em "L" no salto do cavalo
  function drawnPath(from: string, to: string) {
    const [x1, y1] = toXY(from); const [x2, y2] = toXY(to);
    const ax = x1 * 100 + 50, ay = y1 * 100 + 50, bx = x2 * 100 + 50, by = y2 * 100 + 50;
    const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
    const knight = (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
    const [kx, ky] = knight ? (dy > dx ? [ax, by] : [bx, ay]) : [ax, ay];
    const len = Math.hypot(bx - kx, by - ky) || 1;
    const ex = bx - ((bx - kx) / len) * 32, ey = by - ((by - ky) / len) * 32;
    return knight ? `M${ax},${ay} L${kx},${ky} L${ex},${ey}` : `M${ax},${ay} L${ex},${ey}`;
  }
  const allDrawn = drawPreview && drawPreview.from !== drawPreview.to
    ? { rings: drawn.rings, arrows: [...drawn.arrows.filter((a) => !(a.from === drawPreview.from && a.to === drawPreview.to)), { from: drawPreview.from, to: drawPreview.to, color: drawPreview.color }] }
    : drawn;

  const lm = lastMove ? [lastMove.slice(0, 2), lastMove.slice(2, 4)] : [];
  const selDests = selected ? dests.get(selected) || [] : [];
  const squares = [];
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
    const sq = orientation === 'w' ? xyToSq(col, 7 - row) : xyToSq(7 - col, row);
    const [fx, fy] = sqToXY(sq);
    const light = (fx + fy) % 2 === 1;
    const cls = ['sq', light ? 'light' : 'dark'];
    if (lm.includes(sq)) cls.push('last');
    if (sq === selected) cls.push('sel');
    if (sq === checkSq) cls.push('check');
    if (hover === sq && selDests.includes(sq)) cls.push('hover');
    if (marks?.[sq]) cls.push(marks[sq]);
    if (pulse?.includes(sq)) cls.push('pulse');
    const occupied = !!pieceAt(sq);
    squares.push(
      <div key={sq} class={cls.join(' ')}>
        {st.coords && col === 0 && <span class="coord rank">{sq[1]}</span>}
        {st.coords && row === 7 && <span class="coord file">{sq[0]}</span>}
        {st.showLegal && selDests.includes(sq) && <span class={occupied ? 'dest capture' : 'dest'} />}
      </div>,
    );
  }

  return (
    <div
      ref={ref}
      class={`board theme-${shownBoard(S)}${dim ? ' dim' : ''}${movable !== 'none' ? ' interactive' : ''}${drawBus.pen ? ' pen' : ''}${fog ? ` fog fog-${fog}` : ''}`}
      style={{ '--anim': `${st.anim}ms` } as any}
      onPointerDown={onDown as any}
      onPointerMove={onMovePtr as any}
      onPointerUp={onUp as any}
      onPointerCancel={() => { if (drawing.current) { drawing.current = null; setDrawPreview(null); } stopSway(); if (drag.current) clearDragStyle(drag.current.id, true); drag.current = null; }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div class="squares">{squares}</div>
      {stars?.map((s) => { const [x, y] = toXY(s); return <div key={'star' + s} class="star" style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}><PixelStar /></div>; })}
      <div class="pieces">
        {ghostsRef.current.map((g) => { const [x, y] = toXY(g.sq); return <div key={g.key} class={`piece ghost ${g.color}`} style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }} dangerouslySetInnerHTML={{ __html: pieceSvg(g.color, g.type) }} />; })}
        {/* ordem fixa (por id): se o DOM reordenar as peças, o navegador reinsere o elemento e a animação some */}
        {[...pieces].sort((a, b) => a.id - b.id).map((p) => {
          const [x, y] = toXY(p.sq);
          return <div key={p.id} data-id={p.id} class={`piece ${p.color}${p.sq === selected ? ' lifted' : ''}${fallen && p.sq === fallen && p.type === 'k' ? ' fallen' : ''}`} style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }} dangerouslySetInnerHTML={{ __html: pieceSvg(p.color, p.type) }} />;
        })}
      </div>
      {badges && Object.entries(badges).map(([sq, b]) => { const [x, y] = toXY(sq); return <div key={'b' + sq} class="badge-pos" style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}><span class={'sq-badge ' + b.cls}>{b.text}</span></div>; })}
      {((arrows && arrows.length > 0) || allDrawn.arrows.length > 0 || allDrawn.rings.length > 0) && (
        <svg class="arrows" viewBox="0 0 800 800">
          <defs>
            {(['clay', 'olive', 'sky', 'red', 'ink', 'gold'] as ArrowColor[]).map((c) => (
              <marker key={c} id={`ah-${c}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0,0 L10,5 L0,10 z" class={`ah ${c}`} /></marker>
            ))}
          </defs>
          {arrows?.map((a, i) => {
            const [x1, y1] = toXY(a.from); const [x2, y2] = toXY(a.to);
            const cx1 = x1 * 100 + 50, cy1 = y1 * 100 + 50, cx2 = x2 * 100 + 50, cy2 = y2 * 100 + 50;
            const len = Math.hypot(cx2 - cx1, cy2 - cy1) || 1;
            const ex = cx2 - ((cx2 - cx1) / len) * 30, ey = cy2 - ((cy2 - cy1) / len) * 30;
            const c = a.color ?? 'clay';
            return <line key={i} x1={cx1} y1={cy1} x2={ex} y2={ey} class={`arrow ${c}`} marker-end={`url(#ah-${c})`} />;
          })}
          {allDrawn.rings.map((r) => { const [x, y] = toXY(r.sq); return <circle key={'r' + r.sq} cx={x * 100 + 50} cy={y * 100 + 50} r={45} class={`arrow ring ${r.color}`} />; })}
          {allDrawn.arrows.map((a) => <path key={'d' + a.from + a.to} d={drawnPath(a.from, a.to)} class={`arrow drawn ${a.color ?? 'gold'}`} marker-end={`url(#ah-${a.color ?? 'gold'})`} />)}
        </svg>
      )}
      {promo && (
        <div class="promo" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) { setPromo(null); if (dropped.current) { clearDragStyle(dropped.current.id, true); dropped.current = null; } } }}>
          {(['q', 'n', 'r', 'b'] as const).map((t, i) => {
            const [x, y0] = toXY(promo.to);
            const y = y0 === 0 ? i : 7 - i;
            return (
              <button key={t} class="promo-piece" style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }} onPointerDown={(e) => { e.stopPropagation(); choosePromo(t); }}
                dangerouslySetInnerHTML={{ __html: pieceSvg(promo.color, t) }} />
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Caneta para desenhar setas com o dedo / botão esquerdo, escolha de cor e "apagar". */
export function DrawTools({ size = 'sm' }: { size?: 'sm' | 'icon' }) {
  const { pen } = useDrawState();
  const color = useStore().settings.arrowColor ?? 'gold';
  useEffect(() => () => setPen(false), []);
  return (
    <span class={`draw-tools${pen ? ' on' : ''}`}>
      <button class={`btn ${size}${pen ? ' dark' : ''}`} aria-pressed={pen} onClick={() => setPen(!pen)}
        title="Desenhar setas: arraste de uma casa a outra (toque numa casa para marcar com um círculo). No computador também dá com o botão direito, sem ligar a caneta.">
        <Icon name="arrow" />{size === 'sm' && ' Setas'}
      </button>
      {pen && (
        <span class="draw-colors" role="group" aria-label="cor da seta">
          {DRAW_COLORS.map((k) => (
            <button key={k.c} class={`dot ${k.c}${color === k.c ? ' sel' : ''}`} aria-label={`seta ${k.label}`} aria-pressed={color === k.c}
              onClick={() => update((s) => { s.settings.arrowColor = k.c; })} />
          ))}
          <button class="btn icon ghost" aria-label="apagar setas" title="Apagar setas" onClick={clearDrawings}><Icon name="trash" /></button>
        </span>
      )}
    </span>
  );
}
