// Mapa-mundo da Jornada: o seu Clawd anda pela estrada até as fases (toque/clique no mapa para andar).
// Ao chegar perto de uma fase, aparece o cartão para entrar nela.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { State } from '../store';
import { Clawd, Pixels } from '../ui/pixel';
import { shownAcc } from '../data/unlocks';
import { CHAPTERS, STAGES, STAGE, bitsOf, chapterStages, isOpen, nextStage, totalStars, type Stage } from '../data/journey';
import { WW, WH, ROUTE, STAGE_AT, ISLANDS, pointAt, projectOnRoute } from '../data/world';
import { renderWorld } from '../ui/worldmap';

const T = 24; // pixels de tela por tile (8 px de arte × 3)
const POS_KEY = 'xadrez-tutor:map-t';
const SEEN_KEY = 'xadrez-tutor:map-next';
const HINT_KEY = 'xadrez-tutor:map-hint';

const FLAG = ['.PFFFF..', '.PFFFFF.', '.PFFFF..', '.P......', '.P......', '.P......', 'SSSSS...', '.sss....'];
const BOSS_FLAG = ['..Y.Y.Y...', '..YYYYY...', '..PFFFFF..', '..PFFFFFF.', '..PFFFFF..', '..P.......', '..P.......', '..P.......', '.SSSSSS...', '..ssss....'];
const MARK = ['X...X', '.X.X.', '..X..', '.X.X.', 'X...X'];

const toScreen = (p: [number, number]) => [(p[0] + 0.5) * T, (p[1] + 0.5) * T] as const;
const readNum = (k: string) => { const v = Number(localStorage.getItem(k)); return Number.isFinite(v) ? v : NaN; };

export function WorldMap({ s, onOpen }: { s: State; onOpen: (st: Stage) => void }) {
  const vpRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const meRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLDivElement>(null);

  const next = nextStage(s);
  const maxT = next ? ROUTE.stageT[next.id] : ROUTE.len;
  const lockedChs = CHAPTERS.filter((ch) => !isOpen(s, chapterStages(ch.n)[0])).map((ch) => ch.n);
  const lockedKey = lockedChs.join(',');
  const frames = useMemo(() => ([0, 1] as const).map((f) => {
    const cv = document.createElement('canvas');
    renderWorld(cv, { locked: new Set(lockedChs), frame: f });
    return cv.toDataURL();
  }), [lockedKey]);

  // ---- posição do Clawd na estrada (distância t, em tiles)
  const saved = readNum(POS_KEY);
  const tRef = useRef(Number.isFinite(saved) ? Math.min(saved, maxT) : 0);
  const target = useRef(tRef.current);
  const cam = useRef({ x: 0, y: 0, follow: true });
  const [moving, setMoving] = useState(false);
  const [facing, setFacing] = useState<1 | -1>(1);
  const [at, setAt] = useState<string | null>(null);
  const [hint, setHint] = useState(() => !localStorage.getItem(HINT_KEY));
  const [here, setHere] = useState(1); // capítulo onde o Clawd está

  const stageAtT = (t: number) => STAGES.find((st) => Math.abs(ROUTE.stageT[st.id] - t) < 0.6 && isOpen(s, st))?.id ?? null;
  const walkTo = (t: number) => {
    target.current = Math.max(0, Math.min(maxT, t));
    cam.current.follow = true;
    const [x, y] = toScreen(pointAt(ROUTE, target.current));
    if (markRef.current) { markRef.current.style.transform = `translate(${x - 7}px, ${y - 7}px)`; markRef.current.classList.remove('on'); void markRef.current.offsetWidth; markRef.current.classList.add('on'); }
  };
  const walkToStage = (id: string) => walkTo(ROUTE.stageT[id]);

  // primeira visita, ou uma fase nova liberada: o Clawd vai sozinho até ela
  useEffect(() => {
    if (!next) return;
    if (localStorage.getItem(SEEN_KEY) === next.id && Number.isFinite(saved)) return;
    const id = setTimeout(() => { localStorage.setItem(SEEN_KEY, next.id); walkToStage(next.id); }, 700);
    return () => clearTimeout(id);
  }, [next?.id]);

  // ---- laço de animação: anda, vira, move a câmera (direto no DOM, sem redesenhar a tela)
  useEffect(() => {
    let raf = 0, last = performance.now(), wasMoving = false, lastFace: 1 | -1 = 1, lastAt: string | null = null, lastCh = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const t0 = tRef.current, dist = target.current - t0;
      const speed = Math.max(7, Math.min(18, Math.abs(dist) / 2));
      let t = t0;
      if (Math.abs(dist) > 0.01) t = t0 + Math.sign(dist) * Math.min(Math.abs(dist), speed * dt);
      tRef.current = t;
      const p = pointAt(ROUTE, t), p0 = pointAt(ROUTE, t0);
      const [x, y] = toScreen(p);
      const isMoving = Math.abs(target.current - t) > 0.01;
      if (Math.abs(p[0] - p0[0]) > 0.001) { const f = p[0] > p0[0] ? 1 : -1; if (f !== lastFace) { lastFace = f; setFacing(f); } }
      if (isMoving !== wasMoving) {
        wasMoving = isMoving; setMoving(isMoving);
        if (!isMoving) localStorage.setItem(POS_KEY, String(t));
      }
      const a = isMoving ? null : stageAtT(t);
      if (a !== lastAt) { lastAt = a; setAt(a); }
      const nearest = STAGES.reduce((b, st) => (Math.abs(ROUTE.stageT[st.id] - t) < Math.abs(ROUTE.stageT[b.id] - t) ? st : b), STAGES[0]);
      if (nearest.ch !== lastCh) { lastCh = nearest.ch; setHere(nearest.ch); }
      if (meRef.current) meRef.current.style.transform = `translate(${x}px, ${y}px)`;
      const vp = vpRef.current;
      if (vp && worldRef.current) {
        const vw = vp.clientWidth, vh = vp.clientHeight, W = WW * T, H = WH * T;
        const c = cam.current;
        if (c.follow) {
          const tx = x - vw / 2, ty = y - vh * 0.55;
          c.x += (tx - c.x) * Math.min(1, dt * 6); c.y += (ty - c.y) * Math.min(1, dt * 6);
        }
        c.x = Math.max(Math.min(0, (W - vw) / 2), Math.min(Math.max(0, W - vw), c.x));
        c.y = Math.max(0, Math.min(Math.max(0, H - vh), c.y));
        worldRef.current.style.transform = `translate(${-Math.round(c.x)}px, ${-Math.round(c.y)}px)`;
      }
      raf = requestAnimationFrame(loop);
    };
    // começa com a câmera já no Clawd
    const vp = vpRef.current;
    if (vp) { const [x, y] = toScreen(pointAt(ROUTE, tRef.current)); cam.current.x = x - vp.clientWidth / 2; cam.current.y = y - vp.clientHeight * 0.55; }
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [maxT]);

  // ---- arrastar para olhar o mapa; tocar para andar
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean; id: number } | null>(null);
  const onDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    drag.current = { x: e.clientX, y: e.clientY, cx: cam.current.x, cy: cam.current.y, moved: false, id: e.pointerId };
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) > 6) { d.moved = true; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }
    if (d.moved) { cam.current.follow = false; cam.current.x = d.cx - dx; cam.current.y = d.cy - dy; }
  };
  const onUp = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved || d.id !== e.pointerId) return;
    const r = vpRef.current!.getBoundingClientRect();
    const wx = (e.clientX - r.left + cam.current.x) / T - 0.5, wy = (e.clientY - r.top + cam.current.y) / T - 0.5;
    walkTo(projectOnRoute(ROUTE, wx, wy, maxT));
    if (hint) { setHint(false); localStorage.setItem(HINT_KEY, '1'); }
  };

  // ---- teclado: setas vão de fase em fase; Enter entra
  const reachable = STAGES.filter((st) => ROUTE.stageT[st.id] <= maxT + 0.01);
  const onKey = (e: KeyboardEvent) => {
    const t = target.current;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { const n = reachable.find((st) => ROUTE.stageT[st.id] > t + 0.5); if (n) walkToStage(n.id); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { const p = [...reachable].reverse().find((st) => ROUTE.stageT[st.id] < t - 0.5); walkTo(p ? ROUTE.stageT[p.id] : 0); e.preventDefault(); }
    else if ((e.key === 'Enter' || e.key === ' ') && at) { onOpen(STAGE[at]); e.preventDefault(); }
  };

  const atStage = at ? STAGE[at] : null;
  const ch = CHAPTERS[here - 1];
  return (
    <div class="wm" style={{ '--ch': ch.color } as any}>
      <div class="wm-vp" ref={vpRef} tabIndex={0} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }} onKeyDown={onKey}
        aria-label="Mapa da Jornada: toque para andar, setas para ir de fase em fase, Enter para entrar">
        <div class="wm-world" ref={worldRef} style={{ width: WW * T, height: WH * T }}>
          <img class="wm-ground" src={frames[0]} alt="" draggable={false} />
          <img class="wm-ground wm-frame-b" src={frames[1]} alt="" draggable={false} />
          {ISLANDS.filter((isl) => lockedChs.includes(isl.ch)).map((isl) => (
            <div key={isl.ch} class="wm-locked" style={{ left: (isl.cx + 0.5) * T, top: (isl.cy + 0.5) * T }}>
              🔒 {CHAPTERS[isl.ch - 1].name}<small>vença o chefão de antes</small>
            </div>
          ))}
          {STAGES.filter((st) => !lockedChs.includes(st.ch)).map((st) => {
            const [x, y] = toScreen(STAGE_AT[st.id]);
            const bits = bitsOf(s, st.id), open = isOpen(s, st), cur = next?.id === st.id;
            const color = open ? CHAPTERS[st.ch - 1].color : '#9A968C';
            return (
              <button key={st.id} class={`wm-stage${st.boss ? ' boss' : ''}${open ? '' : ' locked'}${bits & 1 ? ' done' : ''}${cur ? ' cur' : ''}`} style={{ left: x, top: y }}
                onClick={() => (open ? walkToStage(st.id) : undefined)} aria-label={`Fase ${st.id}: ${st.name}${open ? '' : ' (trancada)'}`} tabIndex={-1}>
                <Pixels rows={st.boss ? BOSS_FLAG : FLAG} palette={{ P: '#5A4A3E', F: bits & 1 ? '#E7B33C' : color, Y: '#E7B33C', S: '#B9B2A6', s: 'rgba(0,0,0,.25)' }} class="wm-flag" />
                <span class="wm-num">{st.id}</span>
                {open && <span class="wm-stars">{[1, 2, 4].map((b) => <i key={b} class={bits & b ? 'on' : ''}>★</i>)}</span>}
                {cur && <span class="wm-arrow">▼</span>}
              </button>
            );
          })}
          <div class="wm-mark" ref={markRef}><Pixels rows={MARK} palette={{ X: '#FFFFFF' }} /></div>
          <div class="wm-me" ref={meRef}>
            <div class="wm-shadow" />
            <div class="wm-sprite" style={{ transform: `scaleX(${facing})` }}>
              <Clawd color={s.online.color} acc={shownAcc(s.online.acc, s)} mood="happy" anim={moving ? 'walk' : undefined} fit="auto" />
            </div>
            {atStage && !moving && (
              <div class="wm-pop" onPointerDown={(e) => e.stopPropagation()}>
                <div class="wm-pop-t"><b>{atStage.id}</b> {atStage.name}</div>
                <div class="wm-pop-s">{[1, 2, 4].map((b) => <i key={b} class={bitsOf(s, atStage.id) & b ? 'on' : ''}>★</i>)}</div>
                <button class="btn primary sm" onClick={() => onOpen(atStage)}>{bitsOf(s, atStage.id) & 1 ? 'Entrar de novo' : 'Entrar'}</button>
              </div>
            )}
          </div>
        </div>
        <div class="wm-hud">
          <div class="wm-place"><small>Capítulo {ch.n}</small><b>{ch.name}</b></div>
          <div class="wm-star">★ <b>{totalStars(s)}</b><small>/{STAGES.length * 3}</small></div>
        </div>
        {hint && <div class="wm-hint">toque no mapa para andar · arraste para olhar</div>}
        <button class="wm-center btn sm" onClick={() => { cam.current.follow = true; }} title="Voltar para o Clawd">◎</button>
      </div>
    </div>
  );
}
