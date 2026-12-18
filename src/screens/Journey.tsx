import { useState } from 'preact/hooks';
import { Px } from '../ui/px';
import { useStore, type State } from '../store';
import { botById } from '../data/bots';
import { Clawd } from '../ui/pixel';
import { Modal, go, toast, Seg } from '../ui/common';
import { finishGame } from '../chess/session';
import { CoinIcon } from '../ui/Coins';
import { PlayTabs } from './Online';
import { WorldMap } from './WorldMap';
import {
  CHAPTERS, STAGES, STAR_COINS, bitsOf, chapterDone, chapterStages, goalText, isOpen, nextStage, starCount, starTexts, startStage, totalStars,
  type Chapter, type Stage,
} from '../data/journey';

// desenhos de cada lugar do mapa (pixel art; cada letra é uma cor)
const PAL: Record<string, string> = {
  R: '#C8643F', W: '#F3E9D8', B: '#6A9BCC', D: '#7A4E2D', G: '#788C5D', g: '#5E7348', T: '#7A4E2D', S: '#B9B2A6', s: '#8E877C', F: '#D97757', Y: '#E7B33C',
  K: '#2A1E22', k: '#45323A', L: '#FF6A2B', l: '#FFB03B', E: '#E2472B',
};
const PLACES: Record<string, string[]> = {
  vila: [
    '......RR......',
    '.....RRRR.....',
    '....RRRRRR....',
    '...RRRRRRRR...',
    '..RRRRRRRRRR..',
    '.RRRRRRRRRRRR.',
    '..WWWWWWWWWW..',
    '..WBBWWWWDDW..',
    '..WBBWWWWDDW..',
    '..WWWWWWWDDW..',
    'GGGGGGGGGGGGGG',
  ],
  floresta: [
    '...g.......g..',
    '..ggg.....ggg.',
    '.ggggg...ggggg',
    '..ggg.....ggg.',
    '.ggggg...ggggg',
    'ggggggg.gggggg',
    '...T.......T..',
    '...T..Y....T..',
    '...T.YYY...T..',
    '...T..Y....T..',
    'GGGGGGGGGGGGGG',
  ],
  castelo: [
    'F.............',
    'S.S.......S.S.',
    'SSS.S.S.S.SSS.',
    'SSSSSSSSSSSSS.',
    'SBSSSSSSSSSBS.',
    'SSSSSsssSSSSS.',
    'SSSSsDDDsSSSS.',
    'SSSSsDDDsSSSS.',
    'SSSSsDDDsSSSS.',
    'SSSSSSSSSSSSS.',
    'GGGGGGGGGGGGGG',
  ],
  vulcao: [
    '......l.L.....',
    '.....LlLlL....',
    '....kKLLKk....',
    '....kKKKKk....',
    '...kKKELKKk...',
    '...kKKKKKKk...',
    '..kKKKKKEKKk..',
    '..kKLKKKKKKk..',
    '.kKKKKKKKLKKk.',
    'kKKKKEKKKKKKKk',
    'LLKKKKKLLKKKLL',
  ],
  torre: [
    '.......FF.....',
    '.......FFF....',
    '.......s......',
    '.....SSSSS....',
    '.....S.S.S....',
    '.....SSSSS....',
    '......SBS.....',
    '......SSS.....',
    '......SBS.....',
    '.....SSSSS....',
    'GGGGGGGGGGGGGG',
  ],
};

function Place({ place }: { place: string }) {
  const rows = PLACES[place] ?? PLACES.vila;
  return (
    <svg class="jr-place" viewBox={`0 0 ${rows[0].length} ${rows.length}`} shape-rendering="crispEdges" aria-hidden="true">
      {rows.flatMap((r, y) => [...r].map((c, x) => (PAL[c] ? <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={PAL[c]} /> : null)))}
    </svg>
  );
}

// trilha: posições dos nós (num quadro de 400 de largura)
const W = 400, ROW = 100, X = [200, 300, 250, 110, 90, 200];
const nodeY = (i: number) => 60 + i * ROW + (i === 5 ? 14 : 0);

function Stars({ bits, size }: { bits: number; size?: 'lg' }) {
  return <span class={`jr-st${size ? ' ' + size : ''}`}>{[1, 2, 4].map((b) => <i key={b} class={bits & b ? 'on' : ''}>★</i>)}</span>;
}

function Trail({ ch, s, onPick }: { ch: Chapter; s: State; onPick: (st: Stage) => void }) {
  const stages = chapterStages(ch.n);
  const H = nodeY(stages.length - 1) + 70;
  const next = nextStage(s);
  // caminho suave de um nó ao próximo; o trecho já percorrido fica colorido
  const seg = (i: number) => {
    const x0 = X[i], y0 = nodeY(i), x1 = X[i + 1], y1 = nodeY(i + 1), my = (y0 + y1) / 2;
    return `M${x0} ${y0} C${x0} ${my} ${x1} ${my} ${x1} ${y1}`;
  };
  return (
    <div class="jr-trail" style={{ aspectRatio: `${W} / ${H}` }}>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {stages.slice(0, -1).map((st, i) => (
          <path key={st.id} d={seg(i)} class={bitsOf(s, st.id) & 1 ? 'done' : ''} style={{ stroke: bitsOf(s, st.id) & 1 ? ch.color : undefined }} />
        ))}
      </svg>
      {stages.map((st, i) => {
        const bits = bitsOf(s, st.id);
        const open = isOpen(s, st);
        const bot = botById(st.bot);
        const cur = next?.id === st.id;
        return (
          <button
            key={st.id}
            class={`jr-node${st.boss ? ' boss' : ''}${open ? '' : ' locked'}${bits & 1 ? ' done' : ''}${cur ? ' cur' : ''}${X[i] > W / 2 ? ' right' : ''}`}
            style={{ left: `${(X[i] / W) * 100}%`, top: `${(nodeY(i) / H) * 100}%`, '--ch': ch.color } as any}
            onClick={() => onPick(st)}
            aria-label={`Fase ${st.id}: ${st.name}${open ? '' : ' (bloqueada)'}`}
          >
            <span class="jr-disc">
              {open ? <span class="jr-av"><Clawd color={bot.color} acc={bot.acc} face={bot.face} mood={bits & 1 ? 'sad' : cur ? 'happy' : 'idle'} /></span> : <span class="jr-lock"><Px n="lock" /></span>}
              {st.boss && <span class="jr-crown"><Px n="crown" /></span>}
            </span>
            <span class="jr-label"><b>{st.id}</b> {st.name}</span>
            {open && <Stars bits={bits} />}
            {cur && <span class="jr-go">jogar!</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Começa a fase (abandonando, com confirmação, uma partida que esteja em andamento). */
function playStage(id: string, s: State): boolean {
  const cur = s.current;
  if (cur) {
    if (!confirm('Abandonar a partida em andamento? (conta como derrota se for valendo)')) return false;
    finishGame(cur, cur.color === 'w' ? '0-1' : '1-0', 'abandono');
    toast(`Partida contra ${botById(cur.botId).name} abandonada.`);
  }
  startStage(id);
  go('partida');
  return true;
}

function StageModal({ st, s, onClose }: { st: Stage; s: State; onClose: () => void }) {
  const bot = botById(st.bot);
  const bits = bitsOf(s, st.id);
  const open = isOpen(s, st);
  const txt = starTexts(st);
  const prize = [st.coins, STAR_COINS[2], STAR_COINS[4]];
  return (
    <Modal onClose={onClose}>
      <div class="jr-modal">
        <div class="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <span class="jr-modal-av"><Clawd color={bot.color} acc={bot.acc} face={bot.face} mood="happy" /></span>
          <div class="grow">
            <div class="small muted">Fase {st.id}{st.boss ? ' · chefão' : ''}</div>
            <h3 style={{ margin: '2px 0 6px' }}>{st.name}</h3>
            <div class="jr-say"><b>{bot.name}</b> <span class="muted mono small">{bot.elo}</span><br />“{st.story}”</div>
          </div>
        </div>
        <div class="jr-rules">
          <span class="chip"><Px n="target" />{goalText(st)}</span>
          <span class="chip">{st.color === 'w' ? '♔ você de brancas' : '♚ você de pretas'}</span>
          {st.fen && st.goal === 'win' && <span class="chip">♟ posição especial</span>}
          {st.clock && <span class="chip"><Px n="clock" />{st.clock[0]} min + {st.clock[1]}s</span>}
          {st.fog && <span class="chip"><Px n="fog" />peças dele na neblina</span>}
        </div>
        <ul class="jr-goals">
          {txt.map((t, i) => (
            <li key={i} class={bits & (1 << i) ? 'won' : ''}>
              <i>★</i><span class="grow">{t}</span>
              <span class="mono small">{bits & (1 << i) ? '✓' : <><CoinIcon /> {prize[i]}</>}</span>
            </li>
          ))}
        </ul>
        <p class="small muted" style={{ margin: '10px 0 14px' }}>O Clawd te acompanha como no treino (avisa antes de erros). Dica e “voltar lance” estão liberados, mas custam a 3ª estrela.</p>
        {open
          ? <button class="btn primary lg" style={{ width: '100%' }} onClick={() => { if (playStage(st.id, s)) onClose(); }}>{bits & 1 ? 'Jogar de novo' : 'Jogar fase'}</button>
          : <div class="jr-locked-note"><Px n="lock" /> Vença a fase anterior para liberar.</div>}
      </div>
    </Modal>
  );
}

export function Journey({ view }: { view?: string }) {
  const s = useStore();
  const list = view === 'lista';
  const [pick, setPick] = useState<Stage | null>(null);
  const stars = totalStars(s);
  const max = STAGES.length * 3;
  const next = nextStage(s);
  const earned = Object.entries(s.coinClaims ?? {}).reduce((t, [k, n]) => t + (/^jc?:/.test(k) ? n || 0 : 0), 0);
  return (
    <div class="journey">
      <PlayTabs active="jornada" />
      <div class="jr-top">
        <h1>Jornada</h1>
        <span class="jr-big">★ <b class="mono">{stars}</b><small>/{max}</small></span>
        <span class="jr-big"><CoinIcon /> <b class="mono">{earned}</b><small> ganhas</small></span>
        <span class="grow" />
        <Seg<string> value={list ? 'lista' : 'mapa'} onChange={(v) => go(v === 'lista' ? 'jornada/lista' : 'jornada')} options={[{ v: 'mapa', label: 'Mapa' }, { v: 'lista', label: 'Lista' }]} />
      </div>
      {!list && <WorldMap s={s} onOpen={setPick} />}
      {list && <section class="jr-hero card">
        <div class="grow">
          <h1>Jornada</h1>
          <p class="muted">Quatro lugares, {STAGES.length} fases e um chefão no fim de cada capítulo. Cada fase tem uma regrinha diferente e até 3 estrelas.</p>
          <div class="jr-meter">
            <span class="jr-big">★ <b class="mono">{stars}</b><small>/{max}</small></span>
            <span class="jr-big"><CoinIcon /> <b class="mono">{earned}</b><small> ganhas aqui</small></span>
          </div>
          <div class="progress" style={{ marginTop: 10 }}><i style={{ width: `${(stars / max) * 100}%` }} /></div>
        </div>
        {next ? (
          <button class="btn primary lg" onClick={() => setPick(next)}>▶ Fase {next.id}: {next.name}</button>
        ) : <div class="jr-done"><Px n="trophy" /> Jornada completa!</div>}
      </section>}

      {list && CHAPTERS.map((ch) => {
        const stages = chapterStages(ch.n);
        const open = isOpen(s, stages[0]);
        const got = stages.reduce((t, st) => t + starCount(bitsOf(s, st.id)), 0);
        const done = chapterDone(s, ch.n);
        return (
          <section key={ch.n} class={`jr-chapter${open ? '' : ' locked'}`} style={{ '--ch': ch.color } as any}>
            <header class="jr-ch-head">
              <Place place={ch.place} />
              <div class="grow">
                <div class="small jr-ch-n">Capítulo {ch.n}</div>
                <h2>{ch.name}</h2>
                <p class="small">{open ? ch.intro : 'Vença o chefão do capítulo anterior para chegar aqui.'}</p>
              </div>
              <div class="jr-ch-score">
                <span class="mono">★ {got}/{stages.length * 3}</span>
                <span class="small">{done ? '✓ completo' : <>bônus <CoinIcon /> {ch.bonus}</>}</span>
              </div>
            </header>
            <Trail ch={ch} s={s} onPick={setPick} />
          </section>
        );
      })}
      {pick && <StageModal st={pick} s={s} onClose={() => setPick(null)} />}
    </div>
  );
}
