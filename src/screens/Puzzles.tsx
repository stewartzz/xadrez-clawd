import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import { useStore, update, getState, glicko, bumpActivity, type MistakeCard } from '../store';
import { loadPuzzles, pickPuzzle, type Puzzle } from '../data/puzzles';
import { THEMES, THEME_MENU, themeName } from '../data/themes';
import { Board, type Arrow } from '../ui/Board';
import { Tutor, type TutorMsg } from '../ui/Tutor';
import { Clawd } from '../ui/pixel';
import { Icon, go, Seg, useInterval, fmtClock } from '../ui/common';
import { usePuzzle } from '../ui/usePuzzle';
import { mv, pvText, explainMistake, classify, bestHint, type PosEval } from '../tutor/explain';
import { tutorEngine } from '../engine/engine';
import { playUci, colorName } from '../chess/util';
import { sfx } from '../ui/sound';
import { say, mistakeLine } from '../tutor/persona';
import { AskTutor } from '../ui/AskTutor';
import { positionFacts } from '../tutor/facts';

const BOX_DAYS = [1, 3, 7, 16, 35, 90];
/** fala da personalidade, se houver */
const opt = (x?: string) => (x ? [x] : []);

export function Puzzles({ mode, arg }: { mode?: string; arg?: string }) {
  const s = useStore();
  const [all, setAll] = useState<Puzzle[] | null>(null);
  useEffect(() => { loadPuzzles().then(setAll); }, []);
  if (mode === 'erros') return <MistakeTrainer />;
  if (!all) return <div class="empty" style={{ marginTop: 40 }}>Carregando puzzles...</div>;
  if (!all.length) return <div class="empty" style={{ marginTop: 40 }}>Nenhum puzzle encontrado.</div>;
  if (mode === 'corrida') return <Rush all={all} />;
  if (mode === 'temas') return <ThemePicker all={all} />;
  return <PuzzleTrainer all={all} theme={mode === 'tema' ? arg : undefined} key={mode + (arg ?? '')} />;
}

function ThemePicker({ all }: { all: Puzzle[] }) {
  const s = useStore();
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of all) for (const t of p.themes) m.set(t, (m.get(t) ?? 0) + 1);
    return m;
  }, [all]);
  return (
    <div>
      <button class="back-link" onClick={() => go('puzzles')}>← puzzles</button>
      <h1>Treinar por tema</h1>
      <p class="muted" style={{ margin: '6px 0 18px' }}>Escolha um padrão tático e repita até ele virar reflexo.</p>
      <div class="lesson-grid">
        {THEME_MENU.filter((t) => (counts.get(t) ?? 0) >= 5).map((t) => (
          <button key={t} class="lesson-card" onClick={() => go('puzzles/tema/' + t)}>
            <span class="li" style={{ color: 'var(--clay)' }}><Icon name="target" /></span>
            <span><b>{themeName(t)}</b><small>{counts.get(t)} puzzles{THEMES[t]?.tip ? ' · ' + THEMES[t].tip!.slice(0, 48) + (THEMES[t].tip!.length > 48 ? '…' : '') : ''}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}

function solutionText(pz: Puzzle) {
  const c = new Chess(pz.fen); playUci(c, pz.moves[0]);
  return pvText(c.fen(), pz.moves.slice(1), 9);
}

function PuzzleTrainer({ all, theme }: { all: Puzzle[]; theme?: string }) {
  const s = useStore();
  const seen = useMemo(() => new Set(s.puzzleHistory.slice(-1500).map((h) => h.id)), []);
  const [pz, setPz] = useState<Puzzle | null>(() => pickPuzzle(all, s.puzzleRating, { theme, exclude: seen }));
  const [n, setN] = useState(0);
  const P = usePuzzle(pz ? { fen: pz.fen, moves: pz.moves, opponentFirst: true } : null, (pz?.id ?? '') + ':' + n);
  const [msg, setMsg] = useState<TutorMsg | null>(null);
  const [rated, setRated] = useState<{ done: boolean; delta?: number; hinted: boolean }>({ done: false, hinted: false });
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [pulse, setPulse] = useState<string[]>([]);

  useEffect(() => {
    if (!pz) return;
    setRated({ done: false, hinted: false }); setArrows([]); setPulse([]);
    const side = colorName(P.solver);
    setMsg({ file: 'puzzle.ts', mood: 'think', lines: [...(n === 0 ? opt(say('greet')) : []), `> sua vez: jogue com as *${side}*.`, theme ? `// tema: ${themeName(theme)}` : '// encontre o melhor lance.', `// rating do puzzle: ${pz.rating}`] });
  }, [pz?.id, n]);

  function rate(ok: boolean) {
    if (!pz || rated.done) return;
    let delta = 0;
    if (!rated.hinted) {
      const st = getState();
      const g = glicko(st.puzzleRating, st.puzzleRd, pz.rating, 80, ok ? 1 : 0, 60);
      delta = g.r - st.puzzleRating;
      update((x) => {
        x.puzzleRating = g.r; x.puzzleRd = g.rd;
        x.puzzleHistory.push({ id: pz.id, ok, rating: pz.rating, date: Date.now(), my: g.r, th: pz.themes.filter((t) => THEME_MENU.includes(t)) });
        x.puzzleStreak = ok ? x.puzzleStreak + 1 : 0;
        x.puzzleBestStreak = Math.max(x.puzzleBestStreak, x.puzzleStreak);
      });
    } else update((x) => { x.puzzleHistory.push({ id: pz.id, ok: false, rating: pz.rating, date: Date.now(), my: x.puzzleRating, hint: true, th: pz.themes.filter((t) => THEME_MENU.includes(t)) }); });
    bumpActivity('puzzles');
    setRated({ ...rated, done: true, delta });
  }

  async function onMove(uci: string) {
    if (!pz) return;
    const before = P.fen;
    const r = P.attempt(uci);
    if (r === 'ok') { setArrows([]); setPulse([]); setMsg({ file: 'puzzle.ts', mood: 'happy', lines: [`+ ${mv(before, uci)} isso! continue...`] }); }
    else if (r === 'solved') {
      sfx.good(); rate(true); setArrows([]); setPulse([]);
      const tips = pz.themes.map((t) => THEMES[t]).filter((t) => t?.tip).slice(0, 1);
      setMsg({ file: 'resolvido.ts', mood: 'cheer', anim: 'yay', lines: [`+ ${mv(before, uci)} resolvido!`, ...opt(say('praise')), `// temas: ${pz.themes.filter((t) => THEMES[t] && !['short', 'long', 'oneMove', 'veryLong', 'advantage', 'crushing', 'middlegame', 'opening', 'endgame', 'master'].includes(t)).map(themeName).join(', ') || '—'}`, ...tips.map((t) => `// ${t!.name.toLowerCase()}: ${t!.tip}`)], actions: [{ label: 'próximo →', onClick: next }] });
    } else if (r === 'wrong') {
      sfx.bad(); rate(false);
      const scold = say('mistake', mv(before, uci)) ?? `! ${mv(before, uci)} não é a solução.`;
      setMsg({ file: 'puzzle.ts', mood: 'sad', lines: [scold, '// deixa eu ver por quê...'] });
      // refutação com o motor
      const c = new Chess(before); playUci(c, uci);
      const after = await tutorEngine().search(c.fen(), { depth: 11 }, 'pz');
      const exp = pz.moves[P.idx];
      const pe: PosEval = { cp: 300, mate: null, best: exp, pv: pz.moves.slice(P.idx) };
      const ex = explainMistake(before, uci, pe, { cp: after.lines[0]?.cp ?? 0, mate: after.lines[0]?.mate ?? null, best: after.best, pv: after.lines[0]?.pv ?? [] });
      setArrows(ex.arrows.filter((a) => a.color === 'red'));
      setMsg({ file: 'puzzle.ts', mood: 'sad', anim: 'error', lines: [scold, '// não é a solução.', ...ex.lines.filter((l) => !l.startsWith('> melhor') && !l.startsWith('! Você podia') && !l.startsWith('// linha: ' + pvText(before, pz.moves.slice(P.idx), 5))).slice(0, 2)], actions: [{ label: 'tentar de novo', onClick: () => { P.retry(); setArrows([]); setMsg({ file: 'puzzle.ts', mood: 'think', lines: [say('takeback') ?? '> de novo!', '// (agora sem pontos)'] }); } }, { label: 'ver solução', kind: 'ghost', onClick: showSol }] });
    }
  }

  function showSol() { setArrows([]); P.showSolution(); setMsg({ file: 'solucao.ts', mood: 'idle', lines: [`> solução: ${pvText(P.wrong?.fenBefore ?? P.fen, pz!.moves.slice(P.idx), 9)}`], actions: [{ label: 'próximo →', onClick: next }] }); if (!rated.done) rate(false); }

  function hint() {
    if (!pz || P.status !== 'play' || !P.expectedNow) return;
    setRated((r) => ({ ...r, hinted: true }));
    const from = P.expectedNow.slice(0, 2);
    if (pulse.length === 0) {
      setPulse([from]);
      setMsg({ file: 'dica.ts', mood: 'think', lines: [...opt(say('hint')), `> olhe para a peça em ${from}.${bestHint(P.fen, P.expectedNow) ? '' : ''}`, '// (com dica o puzzle não conta pontos)'] });
    } else {
      setArrows([{ from, to: P.expectedNow.slice(2, 4), color: 'sky' }]);
      setMsg({ file: 'dica.ts', mood: 'happy', lines: [`> jogue ${mv(P.fen, P.expectedNow)}${bestHint(P.fen, P.expectedNow)}`] });
    }
  }

  function next() {
    const st = getState();
    const ex = new Set(st.puzzleHistory.slice(-1500).map((h) => h.id));
    setPz(pickPuzzle(all, st.puzzleRating, { theme, exclude: ex }));
    setN((x) => x + 1);
  }

  if (!pz) return <div class="empty">Sem puzzles para este tema. <a href="#/puzzles">Voltar</a></div>;
  const recent = s.puzzleHistory.slice(-10);
  return (
    <div class="game-layout">
      <div class="board-col">
        <div class="puzzle-info">
          <span class={`turn-dot ${P.solver}`} />
          <b>{P.status === 'intro' ? 'Observe o lance do adversário...' : `Jogue com as ${colorName(P.solver)}`}</b>
          {theme && <span class="chip clay">{themeName(theme)}</span>}
        </div>
        <Board fen={P.fen} orientation={P.solver} movable={P.status === 'play' ? P.solver : 'none'} onMove={onMove} lastMove={P.last} arrows={arrows} pulse={pulse}
          marks={P.status === 'wrong' && P.last ? { [P.last.slice(2, 4)]: 'mark-bad' } : P.status === 'solved' && P.last ? { [P.last.slice(2, 4)]: 'mark-good' } : {}} />
      </div>
      <div class="side-col">
        <div class="card">
          <div class="row" style={{ justifyContent: 'space-between' }}>
            <div><div class="small muted">Seu rating de puzzles</div><div class="mono" style={{ fontSize: 30, fontWeight: 600 }}>{s.puzzleRating}{rated.done && rated.delta != null && !rated.hinted && <span style={{ fontSize: 16, marginLeft: 8, color: rated.delta >= 0 ? 'var(--olive)' : 'var(--red)' }}>{rated.delta >= 0 ? '+' : ''}{rated.delta}</span>}</div></div>
            <div class="center"><div class="streak">{s.puzzleStreak}×</div><span class="small muted">sequência</span></div>
          </div>
          <div class="row" style={{ gap: 4, marginTop: 10 }}>
            {recent.map((h, i) => <span key={i} title={String(h.rating)} style={{ width: 14, height: 14, background: h.ok ? 'var(--olive)' : 'var(--red)', display: 'inline-block' }} />)}
          </div>
        </div>
        <Tutor msg={msg} />
        <div class="toolbar">
          <button class="btn sm" onClick={hint} disabled={P.status !== 'play'}><Icon name="bulb" /> Dica</button>
          <button class="btn sm" onClick={showSol} disabled={P.status === 'solved' || P.status === 'shown'}><Icon name="eye" /> Solução</button>
          <button class="btn sm primary" onClick={next}>Próximo <Icon name="next" /></button>
        </div>
        <div class="grid c2">
          <button class="btn" onClick={() => go('puzzles/temas')}><Icon name="target" /> Por tema</button>
          <button class="btn" onClick={() => go('puzzles/corrida')}><Icon name="bolt" /> Corrida 3 min</button>
          <button class="btn" onClick={() => go('puzzles/erros')}><Icon name="retry" /> Meus erros ({s.mistakes.filter((m) => m.due <= Date.now()).length})</button>
          {theme ? <button class="btn" onClick={() => go('puzzles')}>Todos os temas</button> : <button class="btn" onClick={() => go('aprender')}><Icon name="learn" /> Aulas de tática</button>}
        </div>
        <AskTutor suggestions={P.status === 'play' || P.status === 'intro' ? ['Me dá uma pista?', 'O que eu devo procurar aqui?'] : ['Por que essa é a solução?', 'Por que o meu lance não funciona?']}
          facts={async () => `Puzzle tático (rating ${pz.rating}). Temas: ${pz.themes.map(themeName).join(', ')}.\n` + (P.status === 'solved' || P.status === 'shown' ? `Solução: ${solutionText(pz)}.\n` : '') + '\n' + await positionFacts(P.fen, P.solver, { engine: P.status !== 'play', title: 'POSIÇÃO DO PUZZLE' + (P.status === 'play' ? ' (o aluno ainda está resolvendo: NÃO diga o lance da solução, dê só uma pista)' : '') })} />
        <p class="small muted">Puzzle #{pz.id} · rating {pz.rating}{P.status === 'solved' || P.status === 'shown' || P.status === 'wrong' ? ' · ' + pz.themes.map(themeName).slice(0, 4).join(', ') : ''}</p>
      </div>
    </div>
  );
}

// ---------------- Corrida ----------------
function Rush({ all }: { all: Puzzle[] }) {
  const s = useStore();
  const [phase, setPhase] = useState<'ready' | 'run' | 'over'>('ready');
  const [time, setTime] = useState(180000);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [pz, setPz] = useState<Puzzle | null>(null);
  const [n, setN] = useState(0);
  const used = useRef(new Set<string>());
  const P = usePuzzle(pz ? { fen: pz.fen, moves: pz.moves, opponentFirst: true } : null, (pz?.id ?? '') + ':' + n);
  const last = useRef(performance.now());

  function nextPz(sc: number) {
    const target = 500 + sc * 60;
    const p = pickPuzzle(all, target, { exclude: used.current });
    if (p) used.current.add(p.id);
    setPz(p); setN((x) => x + 1);
  }
  function start() { setScore(0); setLives(3); setTime(180000); used.current.clear(); nextPz(0); setPhase('run'); last.current = performance.now(); sfx.start(); }
  function end(sc: number) {
    setPhase('over');
    update((x) => { x.rushBest = Math.max(x.rushBest, sc); });
    bumpActivity('puzzles', sc);
    sfx.win();
  }
  useInterval(() => {
    const now = performance.now(); const dt = now - last.current; last.current = now;
    setTime((t) => { const nt = t - dt; if (nt <= 0) { end(score); return 0; } return nt; });
  }, phase === 'run' ? 100 : null);

  function onMove(uci: string) {
    const r = P.attempt(uci);
    if (r === 'solved') { sfx.good(); const sc = score + 1; setScore(sc); setTimeout(() => nextPz(sc), 300); }
    else if (r === 'wrong') {
      sfx.bad();
      const l = lives - 1; setLives(l);
      if (l <= 0) setTimeout(() => end(score), 400); else setTimeout(() => nextPz(score), 600);
    }
  }

  return (
    <div class="game-layout">
      <div class="board-col">
        {phase === 'run' && pz ? (
          <>
            <div class="puzzle-info"><b>Jogue com as {colorName(P.solver)}</b><span class="chip">{pz.rating}</span></div>
            <Board fen={P.fen} orientation={P.solver} movable={P.status === 'play' ? P.solver : 'none'} onMove={onMove} lastMove={P.last} />
          </>
        ) : (
          <div class="card center" style={{ padding: 40 }}>
            <div style={{ width: 110, height: 110, margin: '0 auto' }}><Clawd mood={phase === 'over' ? 'cheer' : 'happy'} /></div>
            <h2 style={{ marginTop: 10 }}>{phase === 'over' ? `${score} puzzles!` : 'Corrida de puzzles'}</h2>
            <p class="muted" style={{ margin: '8px 0 18px' }}>{phase === 'over' ? `Seu recorde: ${Math.max(s.rushBest, score)}` : '3 minutos, 3 vidas. Os puzzles começam fáceis e ficam cada vez mais difíceis. Treina velocidade e reconhecimento de padrões.'}</p>
            <button class="btn primary lg" onClick={start}>{phase === 'over' ? 'Jogar de novo' : 'Começar'}</button>
          </div>
        )}
      </div>
      <div class="side-col">
        <button class="back-link" onClick={() => go('puzzles')}>← puzzles</button>
        <div class="card row" style={{ justifyContent: 'space-around' }}>
          <div class="center"><div class="mono" style={{ fontSize: 34, fontWeight: 600 }}>{fmtClock(time)}</div><span class="small muted">tempo</span></div>
          <div class="center"><div class="mono" style={{ fontSize: 34, fontWeight: 600, color: 'var(--clay-d)' }}>{score}</div><span class="small muted">pontos</span></div>
          <div class="center"><div style={{ display: 'flex', gap: 4, color: 'var(--red)', height: 34, alignItems: 'center' }}>{[0, 1, 2].map((i) => <span key={i} style={{ width: 22, opacity: i < lives ? 1 : 0.2 }}><Icon name="heart" /></span>)}</div><span class="small muted">vidas</span></div>
        </div>
        <Tutor msg={{ file: 'corrida.ts', mood: phase === 'run' ? 'think' : 'happy', lines: phase === 'run' ? ['> rápido, mas sem pressa demais!', '// xeques, capturas, ameaças.'] : [`> recorde: ${s.rushBest}`, '// a corrida treina o olho tático.'], instant: phase === 'run' }} />
      </div>
    </div>
  );
}

// ---------------- Meus erros (repetição espaçada) ----------------
function MistakeTrainer() {
  const s = useStore();
  const due = s.mistakes.filter((m) => m.due <= Date.now()).sort((a, b) => a.due - b.due);
  const [card, setCard] = useState<MistakeCard | null>(due[0] ?? null);
  const [fen, setFen] = useState(card?.fen ?? '');
  const [state, setState] = useState<'try' | 'ok' | 'no' | 'busy'>('try');
  const [msg, setMsg] = useState<TutorMsg | null>(null);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [last, setLast] = useState<string | null>(null);

  useEffect(() => {
    if (!card) return;
    setFen(card.fen); setState('try'); setArrows([]); setLast(null);
    const c = new Chess(card.fen);
    setMsg({ file: 'meus_erros.ts', mood: 'think', lines: ['> posição de uma partida sua.', mistakeLine('mistake', 0, false, mv(card.fen, card.played)), `// você jogou isso aqui na partida.`, `? qual é o melhor lance para as ${colorName(c.turn())}?`] });
  }, [card?.id]);

  function schedule(ok: boolean) {
    if (!card) return;
    update((x) => {
      const m = x.mistakes.find((y) => y.id === card.id); if (!m) return;
      if (ok) { m.box = Math.min(BOX_DAYS.length - 1, m.box + 1); m.due = Date.now() + BOX_DAYS[m.box] * 86400e3; if (m.box >= BOX_DAYS.length - 1) x.mistakes = x.mistakes.filter((y) => y.id !== card.id); }
      else { m.box = 0; m.due = Date.now() + 10 * 60e3; }
    });
    bumpActivity('puzzles');
    bumpActivity('reviews');
  }

  async function onMove(uci: string) {
    if (!card || state !== 'try') return;
    const c = new Chess(card.fen); const m = playUci(c, uci); if (!m) return;
    setFen(c.fen()); setLast(uci); setState('busy');
    let ok = uci === card.best;
    if (!ok) {
      const [b, a] = await Promise.all([tutorEngine().search(card.fen, { depth: 12 }, 'mist'), tutorEngine().search(c.fen(), { depth: 12 }, 'mist')]);
      const before: PosEval = { cp: b.lines[0]?.cp ?? 0, mate: b.lines[0]?.mate ?? null, best: b.best, pv: b.lines[0]?.pv ?? [] };
      const after: PosEval = { cp: a.lines[0]?.cp ?? 0, mate: a.lines[0]?.mate ?? null, best: a.best, pv: a.lines[0]?.pv ?? [] };
      const cl = classify(card.fen, uci, before, after);
      ok = cl.drop < 6;
      if (!ok) {
        const ex = explainMistake(card.fen, uci, before, after);
        setArrows(ex.arrows);
        setMsg({ file: 'meus_erros.ts', mood: 'sad', lines: [say('mistake', mv(card.fen, uci)) ?? `! ${mv(card.fen, uci)} ainda não.`, ...ex.lines.slice(0, 3)], actions: [{ label: 'próximo →', onClick: nextCard }] });
        setState('no'); schedule(false); sfx.bad();
        return;
      }
    }
    sfx.good(); setState('ok'); schedule(true);
    setMsg({ file: 'meus_erros.ts', mood: 'cheer', anim: 'yay', lines: [`+ ${mv(card.fen, uci)}! agora sim.`, ...opt(say('praise')), uci !== card.best ? `// o motor sugere ${mv(card.fen, card.best)}${bestHint(card.fen, card.best)}` : `// ${bestHint(card.fen, card.best).replace(' — ', '') || 'o melhor lance da posição.'}`, '// essa posição volta daqui a alguns dias.'], actions: [{ label: 'próximo →', onClick: nextCard }] });
  }

  function nextCard() {
    const st = getState();
    const d = st.mistakes.filter((m) => m.due <= Date.now() && m.id !== card?.id).sort((a, b) => a.due - b.due);
    setCard(d[0] ?? null);
  }

  if (!card) {
    return (
      <div style={{ maxWidth: 640, margin: '6vh auto' }}>
        <button class="back-link" onClick={() => go('puzzles')}>← puzzles</button>
        <Tutor msg={{ file: 'meus_erros.ts', mood: 'happy', lines: [s.mistakes.length ? '+ nenhum erro para revisar agora!' : '> ainda não tenho erros seus.', '// quando você analisa uma partida, eu guardo', '// seus erros e trago de volta aqui (repetição', '// espaçada: 1, 3, 7, 16 dias...).'] }} />
        <div class="row" style={{ marginTop: 18, paddingLeft: 90, gap: 8 }}>
          <button class="btn primary" onClick={() => go('jogar')}>Jogar uma partida</button>
          <button class="btn" onClick={() => go('puzzles')}>Puzzles</button>
        </div>
      </div>
    );
  }
  const turn = card.fen.split(' ')[1] as 'w' | 'b';
  return (
    <div class="game-layout">
      <div class="board-col">
        <div class="puzzle-info"><b>Jogue com as {colorName(turn)}</b><span class="chip clay">seus erros · {due.length} para revisar</span></div>
        <Board fen={fen} orientation={turn} movable={state === 'try' ? turn : 'none'} onMove={onMove} lastMove={last} arrows={arrows} />
      </div>
      <div class="side-col">
        <button class="back-link" onClick={() => go('puzzles')}>← puzzles</button>
        <Tutor msg={msg} />
        <div class="toolbar">
          <button class="btn sm" onClick={() => { setFen(card.fen); setState('try'); setArrows([]); setLast(null); }} disabled={state === 'try' || state === 'busy'}><Icon name="retry" /> De novo</button>
          <button class="btn sm" onClick={() => { setArrows([{ from: card.best.slice(0, 2), to: card.best.slice(2, 4), color: 'olive' }]); if (state === 'try') { schedule(false); setState('no'); } }}><Icon name="eye" /> Resposta</button>
          <button class="btn sm primary" onClick={nextCard}>Próximo <Icon name="next" /></button>
          <button class="btn sm ghost" onClick={() => go(`analise/${card.gameId}/${card.ply + 1}`)}>Ver partida</button>
        </div>
        <AskTutor suggestions={state === 'try' ? ['Me dá uma pista?', `Por que ${mv(card.fen, card.played)} foi um erro?`] : ['Por que esse é o melhor lance?', 'Como eu evito esse erro na partida?']}
          facts={async () => `Revisão de um erro de uma partida do aluno. Na partida ele jogou ${mv(card.fen, card.played)}, que foi um erro.` + (state !== 'try' ? ` O melhor lance é ${mv(card.fen, card.best)}.` : '') + '\n\n' + await positionFacts(card.fen, turn, { engine: state !== 'try', title: 'POSIÇÃO DO ERRO' + (state === 'try' ? ' (o aluno ainda está tentando achar o melhor lance: NÃO diga o lance, dê só uma pista)' : '') })} />
      </div>
    </div>
  );
}
