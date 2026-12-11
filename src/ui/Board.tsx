import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import { pieceSvg } from './pieces';
import { FILES, looseChess, sqToXY, xyToSq } from '../chess/util';
import { useStore } from '../store';
import { PixelStar } from './pixel';
import { sfx } from './sound';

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
}

interface PieceItem { id: number; sq: string; color: 'w' | 'b'; type: string }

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
  const { fen, orientation = 'w', movable = 'none', onMove, lastMove, arrows, marks, stars, badges, loose, dim, pulse, fallen } = props;
  const st = useStore().settings;
  const ref = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string; color: 'w' | 'b' } | null>(null);
  const drag = useRef<{ sq: string; id: number; x0: number; y0: number; started: boolean; toggle: boolean } | null>(null);
  const dropped = useRef<{ id: number; fen: string } | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  // ---- identidade das peças entre posições (para animar o movimento) ----
  const prevRef = useRef<PieceItem[]>([]);
  const nextId = useRef(1);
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
    prevRef.current = result;
    return result;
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

  useLayoutEffect(() => {
    const d = dropped.current;
    if (d && d.fen !== fen) { clearDragStyle(d.id, false); dropped.current = null; }
  }, [fen]);

  function onDown(e: PointerEvent) {
    if (promo || dim) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const sq = squareAt(e.clientX, e.clientY); if (!sq) return;
    props.onSquareClick?.(sq);
    if (movable === 'none') return;
    if (selected && sq !== selected && (dests.get(selected) || []).includes(sq)) { tryMove(selected, sq); return; }
    const p = pieceAt(sq);
    if (p && canMoveColor(p.color)) {
      const toggle = selected === sq;
      setSelected(sq);
      drag.current = { sq, id: p.id, x0: e.clientX, y0: e.clientY, started: false, toggle };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } else setSelected(null);
  }

  function onMovePtr(e: PointerEvent) {
    const d = drag.current; if (!d) return;
    if (!d.started && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return;
    d.started = true;
    const r = ref.current!.getBoundingClientRect();
    const size = r.width / 8;
    const el = ref.current!.querySelector<HTMLElement>(`[data-id="${d.id}"]`);
    if (el) {
      el.classList.add('dragging');
      el.style.transform = `translate(${e.clientX - r.left - size / 2}px, ${e.clientY - r.top - size / 2 - (e.pointerType === 'touch' ? size * 0.4 : 0)}px) scale(${e.pointerType === 'touch' ? 1.35 : 1.08})`;
    }
    setHover(squareAt(e.clientX, e.clientY - (e.pointerType === 'touch' ? size * 0.4 : 0)));
  }

  function onUp(e: PointerEvent) {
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
      class={`board theme-${st.board}${dim ? ' dim' : ''}${movable !== 'none' ? ' interactive' : ''}`}
      style={{ '--anim': `${st.anim}ms` } as any}
      onPointerDown={onDown as any}
      onPointerMove={onMovePtr as any}
      onPointerUp={onUp as any}
      onPointerCancel={() => { if (drag.current) clearDragStyle(drag.current.id, true); drag.current = null; }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div class="squares">{squares}</div>
      {stars?.map((s) => { const [x, y] = toXY(s); return <div key={'star' + s} class="star" style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}><PixelStar /></div>; })}
      <div class="pieces">
        {/* ordem fixa (por id): se o DOM reordenar as peças, o navegador reinsere o elemento e a animação some */}
        {[...pieces].sort((a, b) => a.id - b.id).map((p) => {
          const [x, y] = toXY(p.sq);
          return <div key={p.id} data-id={p.id} class={`piece ${p.color}${p.sq === selected ? ' lifted' : ''}${fallen && p.sq === fallen && p.type === 'k' ? ' fallen' : ''}`} style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }} dangerouslySetInnerHTML={{ __html: pieceSvg(p.color, p.type) }} />;
        })}
      </div>
      {badges && Object.entries(badges).map(([sq, b]) => { const [x, y] = toXY(sq); return <div key={'b' + sq} class="badge-pos" style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}><span class={'sq-badge ' + b.cls}>{b.text}</span></div>; })}
      {arrows && arrows.length > 0 && (
        <svg class="arrows" viewBox="0 0 800 800">
          <defs>
            {(['clay', 'olive', 'sky', 'red', 'ink', 'gold'] as ArrowColor[]).map((c) => (
              <marker key={c} id={`ah-${c}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0,0 L10,5 L0,10 z" class={`ah ${c}`} /></marker>
            ))}
          </defs>
          {arrows.map((a, i) => {
            const [x1, y1] = toXY(a.from); const [x2, y2] = toXY(a.to);
            const cx1 = x1 * 100 + 50, cy1 = y1 * 100 + 50, cx2 = x2 * 100 + 50, cy2 = y2 * 100 + 50;
            const len = Math.hypot(cx2 - cx1, cy2 - cy1) || 1;
            const ex = cx2 - ((cx2 - cx1) / len) * 30, ey = cy2 - ((cy2 - cy1) / len) * 30;
            const c = a.color ?? 'clay';
            return <line key={i} x1={cx1} y1={cy1} x2={ex} y2={ey} class={`arrow ${c}`} marker-end={`url(#ah-${c})`} />;
          })}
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
