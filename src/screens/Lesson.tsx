import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import { useStore, update, bumpActivity } from '../store';
import { lessonById, chapterOf, ALL_LESSONS, type Step, type Lesson } from '../data/lessons';
import { Board, type Arrow } from '../ui/Board';
import { Tutor, type TutorMsg } from '../ui/Tutor';
import { Clawd, PixelStar } from '../ui/pixel';
import { go, Icon } from '../ui/common';
import { usePuzzle } from '../ui/usePuzzle';
import { looseChess, withTurn, playUci, fmt, uciToSan, material, moveText } from '../chess/util';
import { botEngine, tutorEngine, lineScore } from '../engine/engine';
import { mv } from '../tutor/explain';
import { sfx, moveSound } from '../ui/sound';
import { themeName } from '../data/themes';

export function LessonPlayer({ id }: { id?: string }) {
  const lesson = id ? lessonById(id) : undefined;
  if (!lesson) return <div class="empty">Aula não encontrada. <a href="#/aprender">Voltar</a></div>;
  return <LessonInner key={lesson.id} lesson={lesson} />;
}

function LessonInner({ lesson }: { lesson: Lesson }) {
  const s = useStore();
  const [i, setI] = useState(0);
  const [errors, setErrors] = useState(0);
  const [finished, setFinished] = useState<number | null>(null);
  const step = lesson.steps[i];
  const chapter = chapterOf(lesson.id);
  const idx = ALL_LESSONS.indexOf(lesson);
  const nextL = ALL_LESSONS[idx + 1];

  function next() {
    if (i + 1 < lesson.steps.length) { setI(i + 1); return; }
    const stars = errors === 0 ? 3 : errors <= 2 ? 2 : 1;
    update((st) => { st.lessons[lesson.id] = Math.max(st.lessons[lesson.id] ?? 0, stars); });
    bumpActivity('lessons');
    sfx.win();
    setFinished(stars);
  }
  const err = () => setErrors((e) => e + 1);

  if (finished != null) {
    return (
      <div style={{ maxWidth: 640, margin: '6vh auto', textAlign: 'center' }}>
        <div style={{ width: 120, height: 120, margin: '0 auto' }}><Clawd mood="cheer" /></div>
        <h1 style={{ marginTop: 10 }}>Aula concluída!</h1>
        <div class="row" style={{ justifyContent: 'center', gap: 8, margin: '14px 0' }}>{[1, 2, 3].map((k) => <span key={k} style={{ width: 40, height: 40 }}><PixelStar filled={finished >= k} /></span>)}</div>
        <p class="muted">{finished === 3 ? 'Perfeito, sem erros!' : finished === 2 ? 'Muito bem! Poucos erros.' : 'Concluída! Repita depois para fixar.'}</p>
        <div class="row wrap" style={{ justifyContent: 'center', marginTop: 22, gap: 8 }}>
          {lesson.theme && <button class="btn primary" onClick={() => go('puzzles/tema/' + lesson.theme)}>Praticar: {themeName(lesson.theme)}</button>}
          {nextL && <button class={`btn${lesson.theme ? '' : ' primary'}`} onClick={() => go('licao/' + nextL.id)}>Próxima: {nextL.title}</button>}
          <button class="btn" onClick={() => { setI(0); setErrors(0); setFinished(null); }}>Repetir</button>
          <button class="btn ghost" onClick={() => go('aprender')}>Trilha</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div class="row" style={{ marginBottom: 12, gap: 12 }}>
        <button class="back-link" style={{ margin: 0 }} onClick={() => go('aprender')}>← trilha</button>
        <div class="grow">
          <div class="small muted">{chapter?.title}</div>
          <b class="serif" style={{ fontSize: 20 }}>{lesson.title}</b>
        </div>
        <div class="pixel-progress" style={{ width: 'min(260px, 40%)' }}>{lesson.steps.map((_, k) => <i key={k} class={k <= i ? 'on' : ''} />)}</div>
      </div>
      <StepView key={`${lesson.id}:${i}`} step={step} onDone={next} onError={err} last={i === lesson.steps.length - 1} />
    </div>
  );
}

// ---------------------------------------------------------------
function StepView({ step, onDone, onError, last }: { step: Step; onDone: () => void; onError: () => void; last: boolean }) {
  switch (step.t) {
    case 'text': return <TextStep step={step} onDone={onDone} last={last} />;
    case 'quiz': return <QuizStep step={step} onDone={onDone} onError={onError} />;
    case 'stars': return <StarsStep step={step} onDone={onDone} onError={onError} />;
    case 'capture': return <StarsStep step={{ ...step, stars: [] }} capture onDone={onDone} onError={onError} />;
    case 'puzzle': return <PuzzleStep step={step} onDone={onDone} onError={onError} />;
    case 'play': return <PlayStep step={step} onDone={onDone} onError={onError} />;
    case 'line': return <LineStep step={step} onDone={onDone} onError={onError} />;
  }
}

function Layout({ board, msg, below, text }: { board: preact.ComponentChildren | null; msg: TutorMsg | null; below?: preact.ComponentChildren; text?: string }) {
  return (
    <div class="game-layout">
      <div class="board-col">{board ?? <div class="card center" style={{ padding: 30 }}><div style={{ width: 160, height: 160, margin: '0 auto' }}><Clawd mood="happy" /></div></div>}</div>
      <div class="side-col">
        <Tutor msg={msg} />
        {text && <div class="card flat lesson-text" dangerouslySetInnerHTML={{ __html: text }} />}
        {below}
      </div>
    </div>
  );
}

function TextStep({ step, onDone, last }: { step: Extract<Step, { t: 'text' }>; onDone: () => void; last: boolean }) {
  const msg = useMemo<TutorMsg>(() => ({ file: 'aula.ts', mood: 'happy', lines: step.say }), [step]);
  return (
    <Layout msg={msg} text={step.text}
      board={step.fen ? <Board fen={step.fen} loose orientation={step.flip ? 'b' : 'w'} arrows={step.arrows} marks={step.marks} /> : null}
      below={<button class="btn primary lg" onClick={onDone}>{last ? 'Concluir aula' : 'Continuar →'}</button>} />
  );
}

function QuizStep({ step, onDone, onError }: { step: Extract<Step, { t: 'quiz' }>; onDone: () => void; onError: () => void }) {
  const [wrong, setWrong] = useState<number[]>([]);
  const [ok, setOk] = useState(false);
  const msg: TutorMsg = ok ? { file: 'quiz.ts', mood: 'cheer', lines: step.explain } : wrong.length ? { file: 'quiz.ts', mood: 'sad', lines: ['! não é isso. tente outra opção.', ...step.say] } : { file: 'quiz.ts', mood: 'think', lines: step.say };
  return (
    <Layout msg={msg}
      board={step.fen ? <Board fen={step.fen} loose orientation={step.flip ? 'b' : 'w'} arrows={step.arrows} marks={step.marks} /> : null}
      below={
        <div class="grid">
          {step.options.map((o, k) => (
            <button key={k} class={`btn block${ok && k === step.answer ? ' primary' : ''}`} style={{ justifyContent: 'flex-start', whiteSpace: 'normal', textAlign: 'left', opacity: wrong.includes(k) ? 0.45 : 1 }}
              disabled={ok || wrong.includes(k)}
              onClick={() => { if (k === step.answer) { setOk(true); sfx.good(); } else { setWrong([...wrong, k]); onError(); sfx.bad(); } }}>
              <span class="mono muted">{String.fromCharCode(65 + k)}</span> {o}
            </button>
          ))}
          {ok && <button class="btn primary lg" onClick={onDone}>Continuar →</button>}
        </div>
      } />
  );
}

// ---- estrelas e capturas (sem rei; o adversário não joga) ----
function parFor(fen: string, stars: string[], capture: boolean): number {
  const goal = (f: string, mask: number) => capture ? !/[pnbrqk]/.test(f.split(' ')[0]) : mask === 0;
  const start = { fen: withTurn(fen, 'w'), mask: (1 << stars.length) - 1 };
  const seen = new Set([start.fen.split(' ')[0] + ':' + start.mask]);
  let frontier = [start];
  for (let d = 1; d <= 12; d++) {
    const nf: typeof frontier = [];
    for (const st of frontier) {
      let moves;
      try { moves = looseChess(st.fen).moves({ verbose: true }); } catch { continue; }
      for (const m of moves) {
        const c = looseChess(st.fen); c.move(m);
        const f = withTurn(c.fen(), 'w');
        let mask = st.mask;
        const si = stars.indexOf(m.to); if (si >= 0) mask &= ~(1 << si);
        if (goal(f, mask)) return d;
        const k = f.split(' ')[0] + ':' + mask;
        if (!seen.has(k)) { seen.add(k); nf.push({ fen: f, mask }); }
      }
    }
    frontier = nf;
    if (frontier.length > 20000) break;
  }
  return 99;
}

function StarsStep({ step, onDone, onError, capture }: { step: { say: string[]; fen: string; stars: string[] }; onDone: () => void; onError: () => void; capture?: boolean }) {
  const [fen, setFen] = useState(withTurn(step.fen, 'w'));
  const [stars, setStars] = useState(step.stars);
  const [moves, setMoves] = useState(0);
  const [last, setLast] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const par = useMemo(() => parFor(step.fen, step.stars, !!capture), [step]);
  const reported = useRef(false);
  function onMove(uci: string) {
    if (done) return;
    const c = looseChess(fen);
    const m = playUci(c, uci);
    if (!m) return;
    if (m.captured) sfx.capture(); else sfx.move();
    const nf = withTurn(c.fen(), 'w');
    const ns = stars.filter((x) => x !== m.to);
    if (ns.length !== stars.length) sfx.star();
    setFen(nf); setStars(ns); setLast(uci); setMoves(moves + 1);
    const finished = capture ? !/[pnbrqk]/.test(nf.split(' ')[0]) : ns.length === 0;
    if (finished) {
      setDone(true); sfx.good();
      if (moves + 1 > par + 1 && !reported.current) { reported.current = true; onError(); }
    }
  }
  function reset() { setFen(withTurn(step.fen, 'w')); setStars(step.stars); setMoves(0); setLast(null); setDone(false); }
  const msg: TutorMsg = done
    ? { file: 'aula.ts', mood: 'cheer', lines: [moves <= par ? `+ perfeito! ${moves} lances (o mínimo).` : `+ conseguiu em ${moves} lances!`, ...(moves > par ? [`// dá para fazer em ${par}. quer tentar de novo?`] : [])] }
    : { file: 'aula.ts', mood: 'happy', lines: step.say };
  return (
    <Layout msg={msg}
      board={<Board fen={fen} loose movable={done ? 'none' : 'w'} onMove={onMove} stars={stars} lastMove={last} />}
      below={
        <>
          <div class="card flat row" style={{ justifyContent: 'space-between' }}>
            <span>Lances: <b class="mono">{moves}</b></span>
            <span class="muted small">mínimo: <b class="mono">{par}</b></span>
          </div>
          <div class="row" style={{ gap: 8 }}>
            <button class="btn" onClick={reset}><Icon name="retry" /> Recomeçar</button>
            {done && <button class="btn primary lg grow" onClick={onDone}>Continuar →</button>}
          </div>
        </>
      } />
  );
}

function PuzzleStep({ step, onDone, onError }: { step: Extract<Step, { t: 'puzzle' }>; onDone: () => void; onError: () => void }) {
  const P = usePuzzle({ fen: step.fen, moves: step.moves, opponentFirst: false, accept: step.accept, alt: step.alt }, step.fen + step.moves.join());
  const [msg, setMsg] = useState<TutorMsg>({ file: 'exercicio.ts', mood: 'think', lines: step.say });
  const [arrows, setArrows] = useState<Arrow[]>([]);
  function onMove(uci: string) {
    const before = P.fen;
    const r = P.attempt(uci);
    if (r === 'solved') { sfx.good(); setArrows([]); setMsg({ file: 'exercicio.ts', mood: 'cheer', lines: step.ok ?? [`+ ${mv(before, uci)} isso!`] }); }
    else if (r === 'ok') setMsg({ file: 'exercicio.ts', mood: 'happy', lines: [`+ ${mv(before, uci)} certo! continue...`] });
    else if (r === 'wrong') {
      sfx.bad(); onError();
      const c = new Chess(before); playUci(c, uci);
      const why = step.accept === 'mate' ? (c.isStalemate() ? '! isso é *afogamento*: empate!' : c.inCheck() ? '! é xeque, mas o rei ainda escapa.' : '! não é mate.') : step.accept === 'check' ? '! esse lance não dá xeque.' : `! ${mv(before, uci)} não é o lance certo.`;
      setMsg({ file: 'exercicio.ts', mood: 'sad', lines: [why, '// a peça volta sozinha: tente de novo!'] });
      setTimeout(() => P.retry(), 1200);
    }
  }
  return (
    <Layout msg={msg} text={step.text}
      board={<Board fen={P.fen} orientation={P.solver} movable={P.status === 'play' ? P.solver : 'none'} onMove={onMove} lastMove={P.last} arrows={arrows}
        marks={P.status === 'wrong' && P.last ? { [P.last.slice(2, 4)]: 'mark-bad' } : {}} />}
      below={
        <div class="row" style={{ gap: 8 }}>
          {P.status === 'wrong' && <button class="btn" onClick={() => P.retry()}><Icon name="retry" /> Tentar de novo</button>}
          {P.status !== 'solved' && <button class="btn" onClick={() => { if (P.expectedNow) { setArrows([{ from: P.expectedNow.slice(0, 2), to: P.expectedNow.slice(2, 4), color: 'sky' }]); onError(); } }}><Icon name="bulb" /> Dica</button>}
          {P.status === 'solved' && <button class="btn primary lg grow" onClick={onDone}>Continuar →</button>}
        </div>
      } />
  );
}

function PlayStep({ step, onDone, onError }: { step: Extract<Step, { t: 'play' }>; onDone: () => void; onError: () => void }) {
  const me = step.fen.split(' ')[1] as 'w' | 'b';
  const [fen, setFen] = useState(step.fen);
  const [last, setLast] = useState<string | null>(null);
  const [myMoves, setMyMoves] = useState(0);
  const [state, setState] = useState<'play' | 'busy' | 'ok' | 'fail'>('play');
  const [msg, setMsg] = useState<TutorMsg>({ file: 'treino.ts', mood: 'think', lines: [...step.say, `// limite: ${step.maxMoves} lances seus.`] });
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; botEngine().cancel('lesson'); }, []);

  function fail(lines: string[]) { setState('fail'); onError(); sfx.bad(); setMsg({ file: 'treino.ts', mood: 'sad', lines, actions: [{ label: 'tentar de novo', onClick: reset }] }); }
  function win() { setState('ok'); sfx.win(); setMsg({ file: 'treino.ts', mood: 'cheer', lines: step.ok ?? ['+ conseguiu!'] }); }
  function reset() { botEngine().cancel('lesson'); setFen(step.fen); setLast(null); setMyMoves(0); setState('play'); setMsg({ file: 'treino.ts', mood: 'think', lines: [...step.say, `// limite: ${step.maxMoves} lances seus.`] }); }

  async function onMove(uci: string) {
    if (state !== 'play') return;
    const c = new Chess(fen);
    const m = playUci(c, uci);
    if (!m) return;
    moveSound(m.san);
    const n = myMoves + 1;
    setFen(c.fen()); setLast(uci); setMyMoves(n);
    // objetivo cumprido / falhou?
    if (c.isCheckmate()) { if (step.goal === 'mate' || step.goal === 'promote') win(); else win(); return; }
    if (c.isStalemate()) { fail(['! *afogamento*! o rei dele não tem lances,', '// mas não está em xeque. empate...']); return; }
    if (c.isDraw()) { if (step.goal === 'draw') { win(); return; } fail(['! a partida empatou.']); return; }
    setState('busy');
    if (step.goal === 'promote' && m.promotion) {
      const r = await tutorEngine().search(c.fen(), { depth: 12 }, 'lesson');
      if (!alive.current) return;
      const sc = -lineScore(r.lines[0]);
      if (sc >= 400) { win(); return; }
      fail(['! promoveu, mas a nova peça vai ser capturada', '// ou a posição não está ganha.']); return;
    }
    if (step.goal === 'draw' && n >= step.maxMoves) { win(); return; }
    if (step.goal !== 'draw' && n >= step.maxMoves) { fail([`! acabaram os ${step.maxMoves} lances.`, '// tente um caminho mais direto!']); return; }
    // resposta do motor (força total)
    const r = await botEngine().search(c.fen(), { depth: 16, movetime: 900 }, 'lesson');
    if (!alive.current || r.cancelled || !r.best) { if (alive.current) setState('play'); return; }
    const c2 = new Chess(c.fen());
    const rm = playUci(c2, r.best);
    if (!rm) { setState('play'); return; }
    moveSound(rm.san);
    setFen(c2.fen()); setLast(r.best);
    // checagens depois da resposta
    if (c2.isCheckmate()) { fail(['! levou mate!']); return; }
    if (c2.isDraw()) { if (step.goal === 'draw') win(); else fail(['! empate: ' + (c2.isInsufficientMaterial() ? 'material insuficiente.' : c2.isThreefoldRepetition() ? 'repetição.' : 'fim.')]); return; }
    const sc = lineScore(r.lines[0]); // do ponto de vista do motor (adversário)
    if (step.goal === 'mate' && material(c2, me) - material(c2, me === 'w' ? 'b' : 'w') < 4) { fail(['! você perdeu material e não dá mais', '// para forçar o mate.']); return; }
    if (step.goal === 'promote' && sc > -150) { fail(['! a posição não está mais ganha.', '// cuidado com a oposição!']); return; }
    if (step.goal === 'draw' && sc > 600) { fail(['! as brancas vão vencer daqui.', '// lembre: torre na 3ª fileira, depois xeques por trás.']); return; }
    setState('play');
    if (n === Math.floor(step.maxMoves * 0.7) && step.goal !== 'draw') setMsg({ file: 'treino.ts', mood: 'think', lines: [`// faltam ${step.maxMoves - n} lances.`] });
  }

  return (
    <Layout msg={msg} text={step.text}
      board={<Board fen={fen} orientation={me} movable={state === 'play' ? me : 'none'} onMove={onMove} lastMove={last} />}
      below={
        <>
          <div class="card flat row" style={{ justifyContent: 'space-between' }}>
            <span>Seus lances: <b class="mono">{myMoves}</b> / {step.maxMoves}</span>
            {state === 'busy' && <span class="thinking"><i /><i /><i /></span>}
          </div>
          <div class="row" style={{ gap: 8 }}>
            <button class="btn" onClick={reset}><Icon name="retry" /> Recomeçar</button>
            {state === 'ok' && <button class="btn primary lg grow" onClick={onDone}>Continuar →</button>}
          </div>
        </>
      } />
  );
}

function LineStep({ step, onDone, onError }: { step: Extract<Step, { t: 'line' }>; onDone: () => void; onError: () => void }) {
  const sans = useMemo(() => step.moves.split(' '), [step]);
  const [ply, setPly] = useState(0);
  const [fen, setFen] = useState(new Chess().fen());
  const [last, setLast] = useState<string | null>(null);
  const [msg, setMsg] = useState<TutorMsg>({ file: 'abertura.ts', mood: 'happy', lines: step.say });
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [shake, setShake] = useState<string | null>(null);
  const done = ply >= sans.length;

  // o computador joga o lado do adversário
  useEffect(() => {
    if (done) return;
    const turn = ply % 2 === 0 ? 'w' : 'b';
    if (turn === step.side) return;
    const t = setTimeout(() => {
      const c = new Chess(fen); const m = c.move(sans[ply]);
      moveSound(m.san); setFen(c.fen()); setLast(m.lan); setPly(ply + 1);
      if (step.notes[ply]) setMsg({ file: 'abertura.ts', mood: 'idle', lines: [`> ${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'} {${moveText(m)}}`, `// ${step.notes[ply].replace(/^[^:]+: ?/, '')}`, ...(ply + 1 >= sans.length ? [] : ['? sua vez.'])] });
    }, 600);
    return () => clearTimeout(t);
  }, [ply]);

  useEffect(() => { if (done) setMsg({ file: 'abertura.ts', mood: 'cheer', lines: ['+ linha completa!', '// agora jogue contra um bot e tente', '// usar essa abertura.'] }); }, [done]);

  function onMove(uci: string) {
    if (done) return;
    const c = new Chess(fen);
    const want = c.move(sans[ply]);
    const c2 = new Chess(fen);
    const m = playUci(c2, uci);
    if (!m) return;
    if (m.lan === want.lan || m.san === want.san) {
      moveSound(m.san); setFen(c2.fen()); setLast(m.lan); setArrows([]);
      setMsg({ file: 'abertura.ts', mood: 'happy', lines: [`+ ${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'} {${moveText(m)}}`, ...(step.notes[ply] ? [`// ${step.notes[ply].replace(/^[^:]+: ?/, '')}`] : [])] });
      setPly(ply + 1);
    } else {
      sfx.bad(); onError();
      setShake(uci);
      setMsg({ file: 'abertura.ts', mood: 'think', lines: [`! {${moveText(m)}} até é um lance, mas na linha`, '// que estamos estudando o lance é outro.', '// tente de novo (ou peça uma dica).'] });
      setTimeout(() => setShake(null), 600);
    }
  }
  const sideToMove = ply % 2 === 0 ? 'w' : 'b';
  return (
    <Layout msg={msg} text={step.text}
      board={<Board fen={fen} orientation={step.side} movable={!done && sideToMove === step.side ? step.side : 'none'} onMove={onMove} lastMove={last} arrows={arrows} marks={shake ? { [shake.slice(2, 4)]: 'mark-bad' } : {}} />}
      below={
        <>
          <div class="card flat mono small" style={{ lineHeight: 1.8 }}>
            {sans.slice(0, ply).map((s, k) => <span key={k}>{k % 2 === 0 ? `${k / 2 + 1}. ` : ''}{fmt(s)} </span>)}
            {!done && <span class="muted">…</span>}
          </div>
          <div class="row" style={{ gap: 8 }}>
            {!done && <button class="btn" onClick={() => { const c = new Chess(fen); const w = c.move(sans[ply]); setArrows([{ from: w.from, to: w.to, color: 'sky' }]); onError(); }}><Icon name="bulb" /> Dica</button>}
            <button class="btn" onClick={() => { setPly(0); setFen(new Chess().fen()); setLast(null); setArrows([]); }}><Icon name="retry" /> Recomeçar</button>
            {done && <button class="btn primary lg grow" onClick={onDone}>Continuar →</button>}
          </div>
        </>
      } />
  );
}
