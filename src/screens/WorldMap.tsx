// Mapa-mundo da Jornada: o seu Clawd anda livre pelas ilhas liberadas (toque no mapa, setas/WASD
// ou o direcional no celular). Ao chegar perto de uma fase, aparece o cartão para entrar nela.
// Dá para arrastar o mapa e dar zoom (rodinha do mouse, pinça no celular ou os botões + e −).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Px } from '../ui/px';
import type { State } from '../store';
import { Clawd, Pixels } from '../ui/pixel';
import { shownAcc } from '../data/unlocks';
import { botById } from '../data/bots';
import { CHAPTERS, STAGES, STAGE, bitsOf, chapterStages, isOpen, nextStage, totalStars, type Stage } from '../data/journey';
import { WW, WH, ROUTE, STAGE_AT, START_AT, ISLANDS, islandAt, pointAt, walkGrid, findPath, type Walk } from '../data/world';
import { renderWorld } from '../ui/worldmap';

const T = 24; // pixels do mundo por tile (8 px de arte × 3); o zoom multiplica isso
const POS_KEY = 'xadrez-tutor:map-pos';
const OLD_POS_KEY = 'xadrez-tutor:map-t'; // versão antiga: distância na estrada
const ZOOM_KEY = 'xadrez-tutor:map-z';
const SEEN_KEY = 'xadrez-tutor:map-next';
const HINT_KEY = 'xadrez-tutor:map-hint2';
const Z0 = 1.35, ZMAX = 3;
const SPRITE_H = 56; // altura do Clawd no mapa (px do mundo)
const NEAR = 1.8; // distância (tiles) para o cartão da fase aparecer

const FLAG = ['.PFFFF..', '.PFFFFF.', '.PFFFF..', '.P......', '.P......', '.P......', 'SSSSS...', '.sss....'];
const BOSS_FLAG = ['..Y.Y.Y...', '..YYYYY...', '..PFFFFF..', '..PFFFFFF.', '..PFFFFF..', '..P.......', '..P.......', '..P.......', '.SSSSSS...', '..ssss....'];
const MARK = ['X...X', '.X.X.', '..X..', '.X.X.', 'X...X'];

const toWorld = (p: readonly [number, number]) => [(p[0] + 0.5) * T, (p[1] + 0.5) * T] as const;
const dist = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const labelScale = (z: number) => (z < 1 ? z ** -0.6 : 1); // afastado, as plaquinhas não somem

function loadPos(w: Walk): [number, number] | null {
  try {
    const v = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null');
    if (Array.isArray(v) && w.at(v[0], v[1])) return [v[0], v[1]];
  } catch { /* posição estragada: começa de novo */ }
  const old = localStorage.getItem(OLD_POS_KEY);
  if (old != null && Number.isFinite(Number(old))) { const p = pointAt(ROUTE, Number(old)); if (w.at(p[0], p[1])) return p; }
  return null;
}

/** Onde o Clawd para ao ir até uma fase: ao lado da bandeira (o chefão fica do lado direito), para não tampar a placa. */
const standAt = (w: Walk, id: string): [number, number] => {
  const [x, y] = STAGE_AT[id];
  for (const [dx, dy] of [[-1.6, 0.45], [1.6, 0.45], [0, 1.4]]) if (w.at(x + dx, y + dy)) return [x + dx, y + dy];
  return [x, y];
};

export function WorldMap({ s, onOpen }: { s: State; onOpen: (st: Stage) => void }) {
  const vpRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const meRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const next = nextStage(s);
  const lockedChs = CHAPTERS.filter((ch) => !isOpen(s, chapterStages(ch.n)[0])).map((ch) => ch.n);
  const lockedKey = lockedChs.join(',');
  const frames = useMemo(() => ([0, 1] as const).map((f) => {
    const cv = document.createElement('canvas');
    renderWorld(cv, { locked: new Set(lockedChs), frame: f });
    return cv.toDataURL();
  }), [lockedKey]);
  const walk = useMemo(() => walkGrid(new Set(CHAPTERS.map((c) => c.n).filter((n) => !lockedChs.includes(n)))), [lockedKey]);
  const walkRef = useRef(walk);
  walkRef.current = walk;
  const lockedRef = useRef(lockedChs);
  lockedRef.current = lockedChs;

  // ---- estado do Clawd (posição em tiles), do caminho e da câmera; tudo em refs, o laço mexe direto no DOM
  const firstPos = useMemo(() => loadPos(walk), []);
  const pos = useRef<[number, number]>(firstPos ?? [START_AT[0], START_AT[1]]);
  const path = useRef<[number, number][]>([]);
  const held = useRef(new Set<string>());
  const cam = useRef({ x: 0, y: 0, follow: true });
  const zoom = useRef(Math.min(ZMAX, Number(localStorage.getItem(ZOOM_KEY)) || Z0));
  const [moving, setMoving] = useState(false);
  const [facing, setFacing] = useState<1 | -1>(1);
  const [at, setAt] = useState<string | null>(null);
  const [hint, setHint] = useState(() => !localStorage.getItem(HINT_KEY));
  const [here, setHere] = useState(() => islandAt(Math.round(pos.current[0]), Math.round(pos.current[1]), true)?.ch ?? 1);
  const atRef = useRef<string | null>(null);
  atRef.current = at;
  const hintRef = useRef(hint);
  hintRef.current = hint;

  const hideHint = () => { if (hintRef.current) { setHint(false); localStorage.setItem(HINT_KEY, '1'); } };
  const flashMark = (p: [number, number]) => {
    const m = markRef.current;
    if (!m) return;
    const [x, y] = toWorld(p);
    m.style.transform = `translate(${x - 7}px, ${y - 7}px)`;
    m.classList.remove('on'); void m.offsetWidth; m.classList.add('on');
  };
  const walkTo = (p: [number, number]) => {
    path.current = findPath(walkRef.current, pos.current, p);
    cam.current.follow = true;
    if (path.current.length) flashMark(path.current[path.current.length - 1]);
  };
  const walkToStage = (id: string) => walkTo(standAt(walkRef.current, id));

  // ---- zoom
  const minZoom = () => { const vp = vpRef.current; return vp ? Math.max(0.4, Math.min(1, vp.clientWidth / (WW * T))) : 0.6; };
  const applyZoom = () => {
    const z = zoom.current;
    worldRef.current?.style.setProperty('--lz', labelScale(z).toFixed(3));
    localStorage.setItem(ZOOM_KEY, z.toFixed(3));
  };
  /** Muda o zoom mantendo parado o ponto da tela (sx, sy): o do mouse ou o meio da pinça. */
  const zoomAt = (sx: number, sy: number, nz: number) => {
    const z = zoom.current;
    nz = Math.max(minZoom(), Math.min(ZMAX, nz));
    if (nz === z) return;
    const c = cam.current;
    const wx = sx / z + c.x, wy = sy / z + c.y;
    c.x = wx - sx / nz; c.y = wy - sy / nz;
    zoom.current = nz;
    applyZoom();
  };
  const zoomCenter = (k: number) => {
    const vp = vpRef.current;
    if (!vp) return;
    zoomAt(vp.clientWidth / 2, vp.clientHeight / 2, zoom.current * k);
  };

  // primeira visita, ou uma fase nova liberada: o Clawd vai sozinho até ela
  useEffect(() => {
    if (!next) return;
    if (localStorage.getItem(SEEN_KEY) === next.id && firstPos) return;
    const id = setTimeout(() => { localStorage.setItem(SEEN_KEY, next.id); walkToStage(next.id); }, 700);
    return () => clearTimeout(id);
  }, [next?.id]);

  // ---- laço de animação: anda, vira, move a câmera (direto no DOM, sem redesenhar a tela)
  useEffect(() => {
    let raf = 0, last = performance.now(), wasMoving = false, lastFace: 1 | -1 = 1, lastAt: string | null = atRef.current, lastCh = here;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const w = walkRef.current;
      let [x, y] = pos.current;
      const x0 = x, y0 = y;
      // setas / WASD / direcional: anda livre, deslizando nas bordas
      const h = held.current;
      const kx = (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0), ky = (h.has('down') ? 1 : 0) - (h.has('up') ? 1 : 0);
      if (kx || ky) {
        path.current = [];
        const L = Math.hypot(kx, ky), sp = 6 * dt;
        const nx = x + (kx / L) * sp, ny = y + (ky / L) * sp;
        if (w.at(nx, y)) x = nx;
        if (w.at(x, ny)) y = ny;
        cam.current.follow = true;
      } else if (path.current.length) {
        const left = path.current.reduce((acc, p, i) => acc + dist(p, i ? path.current[i - 1] : [x, y]), 0);
        let budget = Math.min(14, 7 + left / 4) * dt;
        while (budget > 0 && path.current.length) {
          const [tx, ty] = path.current[0];
          const d = Math.hypot(tx - x, ty - y);
          if (d <= budget) { x = tx; y = ty; budget -= d; path.current.shift(); }
          else { x += ((tx - x) / d) * budget; y += ((ty - y) / d) * budget; budget = 0; }
        }
      }
      pos.current = [x, y];
      const isMoving = Math.hypot(x - x0, y - y0) > 1e-4;
      if (Math.abs(x - x0) > 1e-3) { const f = x > x0 ? 1 : -1; if (f !== lastFace) { lastFace = f; setFacing(f); } }
      if (isMoving !== wasMoving) {
        wasMoving = isMoving; setMoving(isMoving);
        if (!isMoving) localStorage.setItem(POS_KEY, JSON.stringify([+x.toFixed(2), +y.toFixed(2)]));
      }
      // perto de uma fase (das ilhas liberadas)?
      let a: string | null = null;
      if (!isMoving) {
        let bd = NEAR;
        for (const st of STAGES) {
          if (lockedRef.current.includes(st.ch)) continue;
          const d = dist(STAGE_AT[st.id], [x, y]);
          if (d < bd) { bd = d; a = st.id; }
        }
      }
      if (a !== lastAt) { lastAt = a; setAt(a); }
      const ch = islandAt(Math.round(x), Math.round(y), true)?.ch;
      if (ch && ch !== lastCh) { lastCh = ch; setHere(ch); }

      const [sx, sy] = toWorld([x, y]);
      if (meRef.current) meRef.current.style.transform = `translate(${sx}px, ${sy}px)`;
      const vp = vpRef.current;
      if (vp && worldRef.current) {
        const z = zoom.current;
        const vw = vp.clientWidth / z, vh = vp.clientHeight / z, W = WW * T, H = WH * T;
        const c = cam.current;
        if (c.follow) {
          const tx = sx - vw / 2, ty = sy - vh * 0.55;
          c.x += (tx - c.x) * Math.min(1, dt * 6); c.y += (ty - c.y) * Math.min(1, dt * 6);
        }
        c.x = W <= vw ? (W - vw) / 2 : Math.max(0, Math.min(W - vw, c.x));
        c.y = H <= vh ? (H - vh) / 2 : Math.max(0, Math.min(H - vh, c.y));
        worldRef.current.style.transform = `translate(${-Math.round(c.x * z)}px, ${-Math.round(c.y * z)}px) scale(${z})`;
        // o cartão da fase fica fora do mundo (não encolhe com o zoom), em cima da cabeça do Clawd
        if (popRef.current) popRef.current.style.transform = `translate(${Math.round((sx - c.x) * z)}px, ${Math.round((sy - c.y) * z - SPRITE_H * z * labelScale(z) - 4)}px)`;
      }
      raf = requestAnimationFrame(loop);
    };
    // começa com a câmera já no Clawd
    const vp = vpRef.current;
    if (vp) {
      const z = zoom.current = Math.max(minZoom(), zoom.current);
      const [x, y] = toWorld(pos.current);
      cam.current.x = x - vp.clientWidth / z / 2; cam.current.y = y - (vp.clientHeight / z) * 0.55;
    }
    applyZoom();
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ---- teclado: setas/WASD andam; Enter ou espaço entram na fase. Escuta a janela toda enquanto o mapa está aberto.
  const openRef = useRef(onOpen);
  openRef.current = onOpen;
  useEffect(() => {
    const dir: Record<string, string> = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    const busy = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t?.closest?.('input, textarea, select, [contenteditable]') || !!document.querySelector('.modal-back');
    };
    const down = (e: KeyboardEvent) => {
      if (busy(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const d = dir[e.key.toLowerCase()];
      if (d) { held.current.add(d); e.preventDefault(); hideHint(); return; }
      if ((e.key === 'Enter' || e.key === ' ') && atRef.current && isOpen(s, STAGE[atRef.current]) && !(e.target as HTMLElement)?.closest?.('button')) { openRef.current(STAGE[atRef.current]); e.preventDefault(); }
      if (e.key === '+' || e.key === '=') zoomCenter(1.2);
      if (e.key === '-') zoomCenter(1 / 1.2);
    };
    const up = (e: KeyboardEvent) => { const d = dir[e.key.toLowerCase()]; if (d) held.current.delete(d); };
    const clear = () => held.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); };
  }, [s]);

  // ---- rodinha do mouse: zoom no ponto do mouse
  useEffect(() => {
    const vp = vpRef.current;
    if (!vp) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = vp.getBoundingClientRect();
      cam.current.follow = false;
      zoomAt(e.clientX - r.left, e.clientY - r.top, zoom.current * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018)));
    };
    vp.addEventListener('wheel', wheel, { passive: false });
    return () => vp.removeEventListener('wheel', wheel);
  }, []);

  // ---- dedos/mouse: arrastar olha o mapa, pinça dá zoom, toque anda
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gest = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean; pinch?: { d: number; z: number } } | null>(null);
  const local = (e: PointerEvent) => { const r = vpRef.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pinchInfo = () => {
    const [a, b] = [...ptrs.current.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  };
  const onDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, a, .wm-pop')) return;
    const p = local(e);
    ptrs.current.set(e.pointerId, p);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    if (ptrs.current.size === 1) gest.current = { x: p.x, y: p.y, cx: cam.current.x, cy: cam.current.y, moved: false };
    else if (ptrs.current.size === 2) {
      const pi = pinchInfo();
      gest.current = { x: pi.mx, y: pi.my, cx: cam.current.x, cy: cam.current.y, moved: true, pinch: { d: pi.d, z: zoom.current } };
      cam.current.follow = false;
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, local(e));
    const g = gest.current;
    if (!g) return;
    if (g.pinch && ptrs.current.size >= 2) {
      const pi = pinchInfo();
      zoomAt(pi.mx, pi.my, g.pinch.z * (pi.d / g.pinch.d));
      // e arrasta junto com o meio da pinça
      const z = zoom.current;
      cam.current.x -= (pi.mx - g.x) / z; cam.current.y -= (pi.my - g.y) / z;
      g.x = pi.mx; g.y = pi.my;
      return;
    }
    const p = local(e);
    const dx = p.x - g.x, dy = p.y - g.y;
    if (!g.moved && Math.hypot(dx, dy) > 6) g.moved = true;
    if (g.moved && !g.pinch) {
      cam.current.follow = false;
      cam.current.x = g.cx - dx / zoom.current; cam.current.y = g.cy - dy / zoom.current;
    }
  };
  const onUp = (e: PointerEvent) => {
    if (!ptrs.current.has(e.pointerId)) return;
    const p = local(e);
    ptrs.current.delete(e.pointerId);
    const g = gest.current;
    if (ptrs.current.size === 1 && g?.pinch) {
      // tirou um dedo da pinça: continua arrastando com o outro, sem andar
      const [rest] = [...ptrs.current.values()];
      gest.current = { x: rest.x, y: rest.y, cx: cam.current.x, cy: cam.current.y, moved: true };
      return;
    }
    if (ptrs.current.size) return;
    gest.current = null;
    if (!g || g.moved || e.type === 'pointercancel') return;
    const z = zoom.current;
    walkTo([(p.x / z + cam.current.x) / T - 0.5, (p.y / z + cam.current.y) / T - 0.5]);
    hideHint();
  };

  // ---- direcional na tela (celular)
  const pad = (d: string) => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); held.current.add(d); hideHint(); },
    onPointerUp: () => held.current.delete(d),
    onPointerCancel: () => held.current.delete(d),
    onLostPointerCapture: () => held.current.delete(d),
  });

  const atStage = at ? STAGE[at] : null;
  const atOpen = atStage ? isOpen(s, atStage) : false;
  const before = atStage ? STAGES[STAGES.indexOf(atStage) - 1] : undefined;
  const ch = CHAPTERS[here - 1];
  const [px0, py0] = toWorld(pos.current);
  return (
    <div class={`wm${here === 4 ? ' hell' : ''}`} style={{ '--ch': ch.color } as any}>
      <div class="wm-vp" ref={vpRef} tabIndex={0} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        aria-label="Mapa da Jornada: toque para andar, setas ou WASD para andar livre, Enter para entrar na fase, rodinha ou pinça para dar zoom">
        <div class="wm-world" ref={worldRef} style={{ width: WW * T, height: WH * T }}>
          <img class="wm-ground" src={frames[0]} alt="" draggable={false} />
          <img class="wm-ground wm-frame-b" src={frames[1]} alt="" draggable={false} />
          {ISLANDS.filter((isl) => lockedChs.includes(isl.ch)).map((isl) => (
            <div key={isl.ch} class={`wm-locked ch${isl.ch}`} style={{ left: (isl.cx + 0.5) * T, top: (isl.cy + 0.5) * T }}>
              <Px n="lock" /> {CHAPTERS[isl.ch - 1].name}<small>vença o chefão de antes</small>
            </div>
          ))}
          {STAGES.filter((st) => st.boss && !lockedChs.includes(st.ch)).map((st) => {
            const [x, y] = toWorld(STAGE_AT[st.id]);
            const boss = botById(st.bot);
            return (
              <div key={st.id + 'b'} class={`wm-boss${st.ch === 4 ? ' king' : ''}`} style={{ left: x + T * 0.9, top: y + T * 0.2 }} aria-hidden="true">
                <Clawd color={boss.color} acc={boss.acc} face={boss.face} mood={bitsOf(s, st.id) & 1 ? 'sad' : 'idle'} />
              </div>
            );
          })}
          {STAGES.filter((st) => !lockedChs.includes(st.ch)).map((st) => {
            const [x, y] = toWorld(STAGE_AT[st.id]);
            const bits = bitsOf(s, st.id), open = isOpen(s, st), cur = next?.id === st.id;
            const color = open ? CHAPTERS[st.ch - 1].color : '#9A968C';
            return (
              <button key={st.id} class={`wm-stage${st.boss ? ' boss' : ''}${open ? '' : ' locked'}${bits & 1 ? ' done' : ''}${cur ? ' cur' : ''}`} style={{ left: x, top: y }}
                onClick={() => walkToStage(st.id)} aria-label={`Fase ${st.id}: ${st.name}${open ? '' : ' (trancada)'}`} tabIndex={-1}>
                <Pixels rows={st.boss ? BOSS_FLAG : FLAG} palette={{ P: '#5A4A3E', F: bits & 1 ? '#E7B33C' : color, Y: '#E7B33C', S: '#B9B2A6', s: 'rgba(0,0,0,.25)' }} class="wm-flag" />
                <span class="wm-num">{st.id}</span>
                {open && <span class="wm-stars">{[1, 2, 4].map((b) => <i key={b} class={bits & b ? 'on' : ''}>★</i>)}</span>}
                {cur && <span class="wm-arrow">▼</span>}
              </button>
            );
          })}
          <div class="wm-mark" ref={markRef}><Pixels rows={MARK} palette={{ X: '#FFFFFF' }} /></div>
          <div class="wm-me" ref={meRef} style={{ transform: `translate(${px0}px, ${py0}px)` }}>
            <div class="wm-body">
              <div class="wm-shadow" />
              <div class="wm-sprite" style={{ transform: `scaleX(${facing})` }}>
                <Clawd color={s.online.color} acc={shownAcc(s.online.acc, s)} mood="happy" anim={moving ? 'walk' : undefined} fit="auto" />
              </div>
            </div>
          </div>
        </div>
        {atStage && !moving && (
          <div class="wm-popwrap" ref={popRef}>
            <div class="wm-pop" onPointerDown={(e) => e.stopPropagation()}>
              <div class="wm-pop-t"><b>{atStage.id}</b> {atStage.name}</div>
              {atOpen ? <>
                <div class="wm-pop-s">{[1, 2, 4].map((b) => <i key={b} class={bitsOf(s, atStage.id) & b ? 'on' : ''}>★</i>)}</div>
                <button class="btn primary sm" onClick={() => onOpen(atStage)}>{bitsOf(s, atStage.id) & 1 ? 'Entrar de novo' : 'Entrar'}</button>
              </> : <div class="wm-pop-lock"><Px n="lock" /> vença a {before?.id ?? 'fase anterior'} antes</div>}
            </div>
          </div>
        )}
        <div class="wm-hud">
          <div class="wm-place"><small>Capítulo {ch.n}</small><b>{ch.name}</b></div>
          <div class="wm-star">★ <b>{totalStars(s)}</b><small>/{STAGES.length * 3}</small></div>
        </div>
        {hint && !(atStage && !moving) && <div class="wm-hint">toque no mapa ou use as setas para andar · pinça ou rodinha dá zoom</div>}
        <div class="wm-zoom">
          <button class="btn sm" onClick={() => zoomCenter(1.25)} title="Aproximar" aria-label="Aproximar">+</button>
          <button class="btn sm" onClick={() => zoomCenter(1 / 1.25)} title="Afastar" aria-label="Afastar">−</button>
          <button class="btn sm" onClick={() => { cam.current.follow = true; }} title="Voltar para o Clawd" aria-label="Voltar para o Clawd">◎</button>
        </div>
        <div class="wm-pad" aria-hidden="true">
          <button class="up" {...pad('up')}>▲</button>
          <button class="left" {...pad('left')}>◀</button>
          <button class="right" {...pad('right')}>▶</button>
          <button class="down" {...pad('down')}>▼</button>
        </div>
      </div>
    </div>
  );
}
