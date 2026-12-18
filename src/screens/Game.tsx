import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Px } from '../ui/px';
import { Chess } from 'chess.js';
import { useStore, update, getState, type CurrentGame } from '../store';
import { botById, type Bot } from '../data/bots';
import { Board, DrawTools, type Arrow } from '../ui/Board';
import { Tutor, appendMsg, readingTime, type TutorMsg } from '../ui/Tutor';
import { Clawd } from '../ui/pixel';
import { Captured, EvalBar, Icon, Modal, MoveList, go, fmtClock, useInterval, toast } from '../ui/common';
import { capturedPieces, gameResultText, playUci, the, yourPiece } from '../chess/util';
import { chooseBotMove } from '../engine/botplay';
import { botEngine, tutorEngine, lineScore, type SearchResult } from '../engine/engine';
import { classify, explainMistake, narrateOpponent, praise, openingAdvice, freebieAvailable, mv, pvText, bestHint, threatText, type PosEval } from '../tutor/explain';
import { hangingPieces, moveFacts, nullMoveFen } from '../tutor/tactics';
import { finishGame, userScore, type Result } from '../chess/session';
import { openingName } from '../data/openings';
import { moveSound, sfx, skinSound } from '../ui/sound';
import { EmoteWheel, EmotePop, useEmote } from '../ui/EmoteWheel';
import { endVisuals, resultDelay, ResultCard } from '../ui/EndGame';
import { say as voice, persona, mistakeLine } from '../tutor/persona';
import { clockLabel } from '../data/clocks';
import { AskTutor } from '../ui/AskTutor';
import { useIdle, useGreeting } from '../ui/presence';
import { shownAcc } from '../data/unlocks';
import { STAGE, STAGES, awardStage, goalText, myMoveCount, starTexts, starsFor, startStage, isOpen, type Stage, type Chapter } from '../data/journey';
import { positionFacts, movesText } from '../tutor/facts';

/** true enquanto a media query vale (ex.: tela larga de PC). */
function useMedia(q: string) {
  const [on, setOn] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const h = () => setOn(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h); }, [q]);
  return on;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const toPos = (r: SearchResult): PosEval => ({ cp: r.lines[0]?.cp ?? 0, mate: r.lines[0]?.mate ?? null, best: r.best, pv: r.lines[0]?.pv ?? [], second: r.lines[1] ? { cp: r.lines[1].cp, mate: r.lines[1].mate, pv: r.lines[1].pv } : null });

type JourneyOutcome = { bits: number; fresh: number; coins: number; chapter: Chapter | null };
type Over = { result: Result; reason: string; id: string; before?: number; after?: number; journey?: JourneyOutcome };

function replay(start: string, moves: string[]) {
  const c = new Chess(start);
  const fens = [c.fen()]; const sans: string[] = [];
  for (const u of moves) { const m = playUci(c, u); if (!m) break; fens.push(c.fen()); sans.push(m.san); }
  return { c, fens, sans };
}

export function Game() {
  const s = useStore();
  // ao terminar, a partida sai de "current" (vai para o histórico), mas continua na tela
  // para ver o fim (rei deitando) e o cartão de resultado
  const shown = useRef<CurrentGame | null>(null);
  if (s.current) shown.current = s.current;
  const cur = s.current ?? shown.current;
  if (!cur) {
    return (
      <div class="empty" style={{ marginTop: 40 }}>
        <span style={{ display: 'inline-block', width: 72, height: 72 }}><Clawd mood="sleep" /></span>
        <p style={{ margin: '10px 0 14px' }}>Nenhuma partida em andamento.</p>
        <button class="btn primary" onClick={() => go('jogar')}>Escolher um bot</button>
      </div>
    );
  }
  return <GameInner key={cur.id} cur={cur} />;
}

function GameInner({ cur }: { cur: CurrentGame }) {
  const S = useStore();
  const bot = botById(cur.botId);
  const me = cur.color;
  const botColor = me === 'w' ? 'b' : 'w';
  const [moves, setMoves] = useState<string[]>(cur.moves);
  const g = useMemo(() => replay(cur.startFen, moves), [moves]);
  const fen = g.fens[g.fens.length - 1];
  const turn = fen.split(' ')[1] as 'w' | 'b';
  const [view, setView] = useState<number | null>(null);
  const [orientation, setOrientation] = useState<'w' | 'b'>(me);
  const [msg, setMsg] = useState<TutorMsg | null>(null);
  const [narrMsg, setNarrMsg] = useState<TutorMsg | null>(null);
  // no PC, o narrador (de microfone) conta os lances do bot e o tutor fica só com as dicas e broncas
  const wide = useMedia('(min-width: 900px)');
  const split = wide && useStore().settings.splitNarrator !== false;
  const splitRef = useRef(split); splitRef.current = split;
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [pulse, setPulse] = useState<string[]>([]);
  const [thinking, setThinking] = useState(false);
  const [pending, setPending] = useState(false);
  const [over, setOver] = useState<Over | null>(null);
  const stage = cur.journey ? STAGE[cur.journey] ?? null : null;
  const [hintLevel, setHintLevel] = useState(0);
  const [showEval, setShowEval] = useState(false);
  const [evalW, setEvalW] = useState<{ cp: number | null; mate: number | null }>({ cp: 0, mate: null });
  const lowWarned = useRef(false);
  const [clock, setClock] = useState(cur.clock ? { w: cur.clock.w, b: cur.clock.b } : null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [resultOpen, setResultOpen] = useState(true);
  const pre = useRef<{ fen: string; p: Promise<PosEval> } | null>(null);
  const lastTick = useRef(performance.now());
  const movesRef = useRef(moves); movesRef.current = moves;
  const overRef = useRef(over); overRef.current = over;
  // o balão funciona como um terminal: cada fala entra embaixo da anterior (que fica apagada),
  // então a resposta do bot não apaga o comentário sobre o seu lance.
  const msgRef = useRef<TutorMsg | null>(null);
  const narrRef = useRef<TutorMsg | null>(null);
  const readUntil = useRef(0); // o bot espera você ler o que o Clawd acabou de dizer
  /** narr: fala do narrador (no celular, entra no mesmo balão do tutor) */
  const say = (m: TutorMsg, opts: { reset?: boolean; narr?: boolean } = {}) => {
    const toNarr = !!opts.narr && splitRef.current;
    const ref = toNarr ? narrRef : msgRef;
    const next = opts.reset ? m : appendMsg(ref.current, m);
    ref.current = next;
    (toNarr ? setNarrMsg : setMsg)(next);
    readUntil.current = Math.max(readUntil.current, performance.now() + Math.min(5000, readingTime(next, getState().settings.typeSpeed)));
  };
  const coach = cur.coach;
  /** Jornada: o tutor comenta, mas não tem dica, voltar lance, avaliação nem pergunta durante a partida */
  const helpOk = coach && !cur.journey;

  // ---- persistência ----
  useEffect(() => {
    update((st) => { if (st.current && st.current.id === cur.id) { st.current.moves = moves; if (st.current.clock && clock) { st.current.clock.w = clock.w; st.current.clock.b = clock.b; } } });
  }, [moves]);

  // ---- saudação ----
  useEffect(() => {
    if (moves.length === 0) {
      sfx.start();
      const tutorLines = stage
        ? [`> Jornada · fase ${stage.id}: ${stage.name}`, `// objetivo: ${goalText(stage).toLowerCase()}.`, '// aqui é sem dica e sem voltar lance: eu só comento.', ...(stage.fog ? ['// as peças do bot estão na neblina: olhe com atenção!'] : []), `// você joga de ${me === 'w' ? 'brancas' : 'pretas'}.`]
        : [coach ? '// modo treino: eu aviso antes de você errar feio.' : '// valendo Elo: sem dicas. boa sorte!', `// você joga de ${me === 'w' ? 'brancas' : 'pretas'}.`, voice('greet') ?? ''].filter(Boolean);
      const hello = stage ? stage.story : bot.hello;
      if (splitRef.current) {
        say({ file: 'narrador.ts', mood: 'happy', lines: [`> ${bot.name} (${bot.elo}) contra ${getState().name || 'você'}!`, `> ${bot.name}: "${hello}"`] }, { reset: true, narr: true });
        say({ file: `${persona().id}.ts`, mood: 'happy', lines: tutorLines }, { reset: true });
      } else say({ file: `${bot.id}.ts`, mood: 'happy', lines: [`> ${bot.name}: "${hello}"`, ...tutorLines] }, { reset: true });
    } else {
      say({ file: 'partida.ts', mood: 'idle', lines: ['> partida retomada.', `// sua vez? ${turn === me ? 'sim' : 'não, é do ' + bot.name}.`] }, { reset: true });
      if (splitRef.current) say({ file: 'narrador.ts', mood: 'idle', lines: ['> e a partida continua!'] }, { reset: true, narr: true });
    }
    return () => { botEngine().cancel('bot'); tutorEngine().cancel(); };
  }, []);

  // ---- análise prévia (para o tutor e a barra de avaliação) ----
  function getPre(f: string): Promise<PosEval> {
    if (pre.current?.fen === f) return pre.current.p;
    const p = tutorEngine().search(f, { depth: 12, multipv: 2 }, 'pre').then(toPos);
    pre.current = { fen: f, p };
    p.then((e) => {
      if (pre.current?.fen !== f) return;
      const t = f.split(' ')[1];
      setEvalW({ cp: e.cp == null ? null : t === 'w' ? e.cp : -e.cp, mate: e.mate == null ? null : t === 'w' ? e.mate : -e.mate });
    });
    return p;
  }

  // ---- fim de jogo ----
  function finish(result: Result, reason: string) {
    if (overRef.current) return;
    const curNow = getState().current;
    const base = curNow && curNow.id === cur.id ? { ...curNow, moves: movesRef.current } : { ...cur, moves: movesRef.current };
    const sc = userScore(result, me);
    let jo: JourneyOutcome | undefined;
    let bits = 0;
    if (stage) {
      const endFen = replay(cur.startFen, movesRef.current).fens.at(-1)!;
      bits = starsFor(stage, { cleared: sc === 1, myMoves: myMoveCount(cur.startFen, me, movesRef.current.length), slips: base.slips || 0, startFen: cur.startFen, endFen });
    }
    const rec = finishGame(base, result, reason, bits);
    if (stage) jo = { bits, ...awardStage(stage.id, bits) };
    setOver({ result, reason, id: rec.id, before: rec.ratingBefore, after: rec.ratingAfter, journey: jo });
    setThinking(false);
    if (sc === 1) sfx.win(); else if (sc === 0) sfx.lose(); else sfx.draw();
    const head = sc === 1 ? `+ Vitória por ${reason}!` : sc === 0 ? `! Derrota por ${reason}.` : `> Empate (${reason}).`;
    const quote = `> ${bot.name}: "${sc === 1 ? bot.lose : sc === 0 ? bot.win : 'bom jogo!'}"`;
    const end = voice(sc === 1 ? 'win' : sc === 0 ? 'lose' : 'draw') ?? '// bora analisar? é assim que se melhora.';
    const mood = sc === 1 ? 'cheer' : sc === 0 ? 'sad' : 'idle';
    if (splitRef.current) say({ file: 'narrador.ts', mood, lines: ['> FIM DE JOGO!', head, quote] }, { narr: true });
    say({
      file: 'fim.ts', mood,
      lines: splitRef.current ? [head, end] : [head, quote, end],
      actions: [{ label: 'analisar()', onClick: () => go('analise/' + rec.id) }],
    }, { reset: true });
  }

  // ---- aplica um lance ----
  function apply(uci: string, by: 'me' | 'bot') {
    const c = new Chess(fen);
    const m = playUci(c, uci);
    if (!m) return null;
    moveSound(m.san, by === 'me');
    if (clock && cur.clock) {
      setClock((ck) => (ck ? { ...ck, [m.color]: ck[m.color] + cur.clock!.inc } : ck));
    }
    lastTick.current = performance.now();
    const next = [...movesRef.current, uci];
    movesRef.current = next;
    setMoves(next);
    setView(null); setArrows([]); setMarks({}); setPulse([]); setHintLevel(0);
    if (c.isGameOver()) {
      const r = gameResultText(c);
      setTimeout(() => finish(r.result as Result, r.reason), 250);
    } else if (stage && goalReached(stage, m, by, next.length)) {
      // objetivo da fase da Jornada (coroar um peão / aguentar N lances): conta como vitória
      setTimeout(() => finish(me === 'w' ? '1-0' : '0-1', stage.goal === 'promote' ? 'coroação' : 'missão cumprida'), 250);
    }
    return { m, fenAfter: c.fen() };
  }

  function goalReached(st: Stage, m: { promotion?: string }, by: 'me' | 'bot', plies: number) {
    if (st.goal === 'promote') return by === 'me' && !!m.promotion;
    // aguentar: conta depois da resposta do bot ao seu N-ésimo lance
    if (st.goal === 'survive') return by === 'bot' && myMoveCount(cur.startFen, me, plies) >= (st.survive ?? 0);
    return false;
  }

  // ---- vez do bot / vez do jogador ----
  useEffect(() => {
    if (over || pending) return;
    if (g.c.isGameOver()) return;
    if (turn === botColor) {
      let cancelled = false;
      setThinking(true);
      const t0 = performance.now();
      (async () => {
        const bm = await chooseBotMove(fen, bot, moves.length, clock ? clock[botColor] : undefined);
        if (cancelled || !bm) return;
        const minDelay = bot.elo < 1200 ? 500 + Math.random() * 700 : 350 + Math.random() * 500;
        // espera o tempo mínimo e, no treino, você terminar de ler o Clawd (tocar no balão adianta)
        const until = () => Math.max(t0 + minDelay, coach ? readUntil.current : 0);
        while (!cancelled && performance.now() < until()) await sleep(Math.min(120, until() - performance.now()));
        if (cancelled || overRef.current) return;
        setThinking(false);
        const fenBefore = fen;
        const res = apply(bm.uci, 'bot');
        if (res && coach && !res.m.san.includes('#')) narrate(fenBefore, bm.uci, res.fenAfter);
        // valendo Elo o tutor fica quieto, mas o narrador continua contando os lances
        else if (res && !coach && splitRef.current) say({ file: 'narrador.ts', mood: 'idle', lines: [`> ${bot.name}: ${mv(fenBefore, bm.uci)}`], quiet: true }, { narr: true });
      })();
      return () => { cancelled = true; botEngine().cancel('bot'); setThinking(false); };
    } else {
      getPre(fen);
    }
  }, [moves, pending, over]);

  async function narrate(fenBefore: string, uci: string, fenAfter: string) {
    const n = narrateOpponent(fenBefore, uci, bot.name);
    const lines = [...n.lines];
    const free = !n.danger && bot.elo <= 1300 ? freebieAvailable(fenAfter) : null;
    if (free && Math.random() < 0.6) lines.push('? hmm... será que ele deixou alguma coisa sem defesa?');
    if (n.danger && splitRef.current && lines.length > 1) {
      // narrador conta o lance; o tutor dá o alerta
      say({ file: 'narrador.ts', mood: 'shock', lines: lines.slice(0, 1), quiet: true }, { narr: true });
      say({ file: 'alerta.ts', mood: 'shock', lines: [voice('threat') ?? '', ...lines.slice(1)].filter(Boolean) });
    } else if (n.danger) say({ file: 'alerta.ts', mood: 'shock', lines }, { narr: lines.length === 1 && lines[0].includes('Xeque-mate') });
    else if (free && splitRef.current) {
      // a pergunta do "deixou algo sem defesa?" é coisa do tutor
      say({ file: 'narrador.ts', mood: 'idle', lines: lines.slice(0, -1), quiet: true }, { narr: true });
      say({ file: 'tutor.ts', mood: 'think', lines: lines.slice(-1) });
    } else say({ file: 'narrador.ts', mood: free ? 'think' : 'idle', lines, quiet: lines.length === 1 }, { narr: true });
    setMarks(n.marks);
    // ameaça (lance nulo): o que ele faria se jogasse de novo?
    const nf = nullMoveFen(fenAfter);
    if (!nf) return;
    const r = await tutorEngine().search(nf, { depth: 9 }, 'threat');
    if (r.cancelled || movesRef.current.length === 0) return;
    const l = r.lines[0];
    if (!l) return;
    const t = threatText(nf, l.pv, l.mate, lineScore(l));
    if (t && movesRef.current[movesRef.current.length - 1] === uci && !overRef.current) {
      const v = voice('threat');
      say({ file: 'alerta.ts', mood: 'shock', lines: v ? [v, t] : [t] });
      if (l.pv[0]) setArrows([{ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), color: 'red' }]);
    }
  }

  // ---- lance do jogador ----
  async function onUserMove(uci: string) {
    if (over || thinking || pending || turn !== me || view != null) return;
    const fenBefore = fen;
    const legal = new Chess(fenBefore).moves({ verbose: true }).some((m) => m.lan === uci || m.lan === uci + 'q');
    if (!legal) return;
    if (!coach) { apply(uci, 'me'); return; }
    setPending(true);
    const res = apply(uci, 'me');
    if (!res) { setPending(false); return; }
    if (res.m.san.includes('#')) { setPending(false); return; }
    let keep = false; // mantém o bot esperando a decisão do jogador
    try {
      const before = await Promise.race([getPre(fenBefore), sleep(2500).then(() => null)]);
      const afterR = await tutorEngine().search(res.fenAfter, { depth: 11 }, 'coach');
      if (afterR.cancelled || !before) { setPending(false); return; }
      const after = toPos(afterR);
      const legalCount = new Chess(fenBefore).moves().length;
      const cl = classify(fenBefore, uci, before, after, { legal: legalCount });
      const t = res.fenAfter.split(' ')[1];
      setEvalW({ cp: after.cp == null ? null : t === 'w' ? after.cp : -after.cp, mate: after.mate == null ? null : t === 'w' ? after.mate : -after.mate });
      if (cl.cls === 'blunder' || cl.cls === 'mistake') {
        const ex = explainMistake(fenBefore, uci, before, after);
        sfx.bad();
        setArrows(ex.arrows.filter((a) => a.color === 'red'));
        setMarks(ex.marks);
        if (!helpOk) {
          // Jornada: sem voltar lance. O tutor só avisa o que aconteceu, e a partida segue.
          if (cl.cls === 'blunder') update((st) => { if (st.current && st.current.id === cur.id) st.current.slips = (st.current.slips ?? 0) + 1; });
          say({ file: 'cuidado.ts', mood: 'shock', anim: 'error', lines: [mistakeLine(cl.cls, cl.drop, after.mate != null && after.mate > 0, mv(fenBefore, uci)), ...ex.lines.filter((l) => !l.startsWith('> melhor')), '// na Jornada não dá para voltar. respira e defende!'] }, { reset: true });
          return;
        }
        say({
          file: 'cuidado.ts', mood: 'shock', anim: 'error',
          lines: [mistakeLine(cl.cls, cl.drop, after.mate != null && after.mate > 0, mv(fenBefore, uci)), ...ex.lines.filter((l) => !l.startsWith('> melhor')), voice('ask')!],
          actions: [
            { label: '↶ voltar lance', onClick: () => { takeback(1); setPending(false); say({ file: 'tutor.ts', mood: 'think', lines: [voice('takeback')!, '// pergunte: o que meu lance deixa sem defesa?', '// e o que ele ameaça depois?'] }); } },
            { label: 'jogar assim', kind: 'ghost', onClick: () => { setPending(false); setArrows([]); setMarks({}); say({ file: 'tutor.ts', mood: 'idle', lines: [voice('playon')!] }); } },
          ],
        }, { reset: true });
        keep = true;
        return;
      }
      // lance bom: às vezes comenta
      const advice = openingAdvice(fenBefore, uci, movesRef.current.length - 1, movesRef.current.slice(0, -1));
      const p = praise(fenBefore, uci, cl.cls);
      const special = ['brilliant', 'great'].includes(cl.cls) || /Garfo|Ganhou|Cravou|Espeto|descoberto/.test(p.join(' '));
      if (special) { sfx.good(); say({ file: 'tutor.ts', mood: cl.cls === 'brilliant' ? 'cheer' : 'happy', anim: 'yay', lines: [voice('praise') ?? '', ...p].filter(Boolean) }); }
      else if (cl.cls === 'inaccuracy') say({ file: 'tutor.ts', mood: 'think', anim: 'wait', lines: [voice('inaccuracy', mv(fenBefore, uci))!, before.best ? `// ideia: ${mv(fenBefore, before.best)}${bestHint(fenBefore, before.best)}` : ''].filter(Boolean) });
      else if (advice) say({ file: 'dica.ts', mood: 'think', lines: [`> ${mv(fenBefore, uci)}`, advice] });
      else if (Math.random() < 0.25) say({ file: 'tutor.ts', mood: 'happy', lines: p });
    } finally {
      if (!keep) setPending(false);
    }
  }

  // ---- voltar lance ----
  function takeback(plies?: number) {
    botEngine().cancel('bot');
    tutorEngine().cancel('coach');
    const cur2 = movesRef.current;
    // sem argumento: volta até ser a sua vez de novo (seu lance + o do bot)
    let n = plies ?? (replay(cur.startFen, cur2).fens.at(-1)!.split(' ')[1] === me ? 2 : 1);
    n = Math.min(n, cur2.length);
    if (n <= 0) return;
    const next = cur2.slice(0, cur2.length - n);
    movesRef.current = next;
    setMoves(next);
    setView(null); setArrows([]); setMarks({}); setPulse([]); setHintLevel(0); setThinking(false);
    update((st) => { if (st.current) st.current.takebacks++; });
  }

  // ---- dica ----
  async function hint() {
    if (!coach || turn !== me || over || pending) return;
    const level = hintLevel + 1;
    setHintLevel(level);
    update((st) => { if (st.current) st.current.hintsUsed++; });
    const hang = hangingPieces(fen, me);
    const pe = await getPre(fen);
    if (!pe.best) return;
    const f = moveFacts(fen, pe.best);
    const from = pe.best.slice(0, 2);
    const piece = new Chess(fen).get(from as any);
    if (level === 1) {
      const lines = [voice('hint') ?? '', '> dica 1 de 2:'].filter(Boolean);
      if (hang.length && !(f?.captured)) lines.push(`! antes de tudo: ${yourPiece(hang[0].type)} em ${hang[0].sq} está atacad${hang[0].type === 'r' || hang[0].type === 'q' ? 'a' : 'o'}.`);
      if (piece) lines.push(`// olhe para ${piece.color === me ? (piece.type === 'k' ? 'o seu rei' : yourPiece(piece.type)) : the(piece.type)} em ${from}.`);
      if (f?.mate) lines.push('// existe *xeque-mate*!');
      else if (f?.fork.length) lines.push('// procure um ataque duplo...');
      else if (f?.captured && f.capturedFree) lines.push('// tem material de graça no tabuleiro.');
      else if (f?.castle) lines.push('// seu rei precisa de segurança.');
      else if (f?.check) lines.push('// um xeque pode ajudar.');
      say({ file: 'dica.ts', mood: 'think', lines });
      setPulse([from]);
    } else {
      say({ file: 'dica.ts', mood: 'happy', lines: [voice('hint') ?? '', `> jogue ${mv(fen, pe.best)}${bestHint(fen, pe.best)}`, `// linha: ${pvText(fen, pe.pv, 5)}`].filter(Boolean) });
      setArrows([{ from, to: pe.best.slice(2, 4), color: 'sky' }]);
      setPulse([]);
    }
  }

  // ---- empate / abandono ----
  async function offerDraw() {
    if (over || moves.length < 10) { toast('Muito cedo para empate.'); return; }
    const r = await tutorEngine().search(fen, { depth: 10 }, 'draw');
    const sc = lineScore(r.lines[0]);
    const botScore = turn === botColor ? sc : -sc;
    if (botScore < -150 || (botScore < 40 && moves.length >= 40)) finish('1/2-1/2', 'acordo');
    else say({ file: 'chat.ts', mood: 'idle', lines: [`> ${bot.name}: "não, obrigado. vamos jogar!"`] }, { narr: true });
  }

  // ---- relógio ----
  useInterval(() => {
    // o relógio só começa depois do primeiro lance e para enquanto o tutor espera sua decisão
    if (!clock || over || g.c.isGameOver() || moves.length === 0 || pending) { lastTick.current = performance.now(); return; }
    const now = performance.now();
    const dt = now - lastTick.current;
    lastTick.current = now;
    setClock((ck) => {
      if (!ck) return ck;
      const left = ck[turn] - dt;
      // aviso de pouco tempo (uma vez por partida, só no seu relógio)
      if (turn === me && ck[turn] >= 10000 && left < 10000 && !lowWarned.current) { lowWarned.current = true; setTimeout(sfx.lowTime, 0); }
      if (left <= 0) {
        const opp = turn === 'w' ? 'b' : 'w';
        const oppHasMat = g.c.board().flat().some((p) => p && p.color === opp && p.type !== 'k');
        setTimeout(() => finish(oppHasMat ? (turn === 'w' ? '0-1' : '1-0') : '1/2-1/2', oppHasMat ? 'tempo' : 'tempo (sem material para mate)'), 0);
        return { ...ck, [turn]: 0 };
      }
      return { ...ck, [turn]: left };
    });
  }, clock && !over ? 100 : null);

  // ---- teclado ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') setView((v) => Math.max(0, (v ?? g.fens.length - 1) - 1));
      else if (e.key === 'ArrowRight') setView((v) => (v == null || v + 1 >= g.fens.length - 1 ? null : v + 1));
      else if (e.key === 'f') setOrientation((o) => (o === 'w' ? 'b' : 'w'));
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [g.fens.length]);

  const shownFen = view == null ? fen : g.fens[view];
  const shownLast = view == null ? moves[moves.length - 1] : view > 0 ? moves[view - 1] : null;
  const cap = capturedPieces(shownFen, cur.startFen);
  const opening = openingName(g.sans);
  const movable = view == null && !over && !thinking && !pending && turn === me ? me : 'none';
  const endFx = over && view == null ? endVisuals(fen, over.result, over.reason) : null;

  // seu Clawd: acena no começo (saudação da lojinha) e dorme se você sumir na sua vez
  const greeting = useGreeting(cur.moves.length === 0);
  const afk = useIdle(moves.length, !over && turn === me && !pending, 60000);
  // roleta: toque no seu Clawd e escolha uma animação (lojinha, aba Roleta)
  const [wheel, setWheel] = useState(false);
  const [emo, launchEmo] = useEmote();
  const myAnim = emo ?? (afk ? 'asleep' as const : greeting ? 'greet' as const : undefined);
  // skins mais caras têm som: toca quando a partida começa
  useEffect(() => { if (cur.moves.length === 0) { const t = setTimeout(() => skinSound(shownAcc(getState().online.acc, getState())), 500); return () => clearTimeout(t); } }, []);

  const PlayerBar = ({ who, top }: { who: 'bot' | 'me'; top: boolean }) => {
    const color = who === 'bot' ? botColor : me;
    const pcs = color === 'w' ? cap.byWhite : cap.byBlack;
    const adv = color === 'w' ? cap.diff : -cap.diff;
    const t = clock ? clock[color] : null;
    const st = getState();
    return (
      <div class="player-bar">
        {who === 'bot' ? <div class="avatar"><Clawd color={bot.color} acc={bot.acc} face={bot.face} mood={thinking ? 'think' : 'idle'} /></div>
          : <button type="button" class={`avatar me-tap${emo ? ' emoting' : ''}`} onClick={() => setWheel(true)} title="Roleta de animações (toque no seu Clawd)" aria-label="Abrir a roleta de animações">
              <Clawd color={S.online.color} acc={shownAcc(S.online.acc, S)} mood="idle" anim={myAnim} fit="auto" />
              <EmotePop anim={emo} color={S.online.color} acc={shownAcc(S.online.acc, S)} down={top} />
            </button>}
        <div class="grow">
          <div class="pname">{who === 'bot' ? bot.name : st.name || 'Você'}<small>{who === 'bot' ? bot.elo : st.rating}</small>{who === 'bot' && thinking && <span class="thinking"><i /><i /><i /></span>}</div>
          <Captured pieces={pcs} color={color === 'w' ? 'b' : 'w'} adv={adv} />
        </div>
        {t != null && <div class={`clock${turn === color && !over ? ' run' : ''}${t < 20000 ? ' low' : ''}`}>{fmtClock(t)}</div>}
      </div>
    );
  };

  return (
    <div class="game-layout">
      {wheel && <EmoteWheel onPick={(w) => launchEmo(w.anim)} onClose={() => setWheel(false)} />}
      <div class="board-col">
        {PlayerBar({ who: orientation === me ? 'bot' : 'me', top: true })}
        <div class="board-with-eval">
          {showEval && <EvalBar cp={evalW.cp} mate={evalW.mate} orientation={orientation} />}
          <Board fen={shownFen} orientation={orientation} movable={movable} onMove={onUserMove} lastMove={shownLast} arrows={view == null && !over ? arrows : []} marks={endFx ? endFx.marks : view == null ? marks : {}} pulse={view == null ? pulse : []} fallen={endFx?.fallen} fog={stage?.fog && !over && view == null ? botColor : undefined} />
        </div>
        {PlayerBar({ who: orientation === me ? 'me' : 'bot', top: false })}
        <div class="opening-name">{opening ?? ''}{view != null && <span> · vendo o lance {view} — <a href="#" onClick={(e) => { e.preventDefault(); setView(null); }}>voltar ao jogo</a></span>}</div>
      </div>
      <div class="side-col">
        {over && !resultOpen && <GameOver variant="strip" over={over} me={me} bot={bot} cur={cur} plies={moves.length} onToggle={() => setResultOpen(true)} />}
        {split && <Tutor msg={narrMsg} role="narrator" label="narrador" class="tutor-narrator" onSkip={() => { readUntil.current = performance.now() + 250; }} />}
        <Tutor msg={msg} label={split ? `tutor · ${persona().name.toLowerCase()}` : undefined} onSkip={() => { readUntil.current = performance.now() + 250; }} />
        {stage && <StageGoal stage={stage} plies={moves.length} startFen={cur.startFen} me={me} slips={S.current?.slips ?? 0} over={over} />}
        <div class="toolbar">
          {helpOk && <button class="btn sm" onClick={hint} disabled={turn !== me || !!over || pending}><Icon name="bulb" /> Dica{hintLevel > 0 ? ` (${hintLevel}/2)` : ''}</button>}
          {helpOk && <button class="btn sm" onClick={() => takeback()} disabled={moves.length === 0 || !!over}><Icon name="undo" /> Voltar</button>}
          {helpOk && <button class={`btn sm${showEval ? ' dark' : ''}`} onClick={() => { setShowEval(!showEval); getPre(fen); }}><Icon name="eye" /> Avaliação</button>}
          <button class="btn sm" onClick={() => setOrientation(orientation === 'w' ? 'b' : 'w')}><Icon name="flip" /> Virar</button>
          <DrawTools />
          {!over && <button class="btn sm" onClick={offerDraw}>½ Empate</button>}
          {!over && <button class="btn sm" onClick={() => setConfirmResign(true)}><Icon name="flag" /> Desistir</button>}
        </div>
        {(helpOk || over) && (
          <AskTutor
            suggestions={over ? ['O que decidiu a partida?', 'Onde eu podia ter jogado melhor?'] : ['Qual o plano aqui?', 'O que o bot está ameaçando?', 'Minha última jogada foi boa?']}
            facts={async () => [
              `Partida contra o bot ${bot.name} (${bot.elo}), ${cur.rated ? 'valendo Elo' : 'treino'}. ${over ? `Partida terminada: ${over.result} — ${over.reason}.` : 'Partida em andamento.'}`,
              movesText(cur.startFen, moves),
              await positionFacts(fen, me, { lastMove: g.sans[g.sans.length - 1] }),
            ].join('\n\n')} />
        )}
        <MoveList sans={g.sans} cur={view == null ? g.sans.length - 1 : view - 1} onPick={(p) => setView(p + 1 >= g.fens.length - 1 ? null : p + 1)} />
        <div class="row" style={{ justifyContent: 'space-between' }}>
          <span class="small muted">{stage ? <><Px n="map" /> Jornada · fase {stage.id}</> : cur.rated ? <><Px n="trophy" /> Valendo Elo</> : <><Px n="cap" /> Treino</>}{cur.clock ? ` · ${clockLabel(cur.clock.base / 60000, cur.clock.inc / 1000)}` : ''}</span>
          <span class="small muted"><kbd>←</kbd> <kbd>→</kbd> navegar · <kbd>f</kbd> virar</span>
        </div>
      </div>

      {confirmResign && (
        <Modal onClose={() => setConfirmResign(false)}>
          <h3>Desistir da partida?</h3>
          <p class="muted" style={{ margin: '8px 0 16px' }}>{cur.rated ? 'Conta como derrota e muda seu Elo.' : 'Conta como derrota nas estatísticas do bot.'}</p>
          <div class="row" style={{ justifyContent: 'flex-end' }}>
            <button class="btn ghost" onClick={() => setConfirmResign(false)}>Continuar jogando</button>
            <button class="btn primary" onClick={() => { setConfirmResign(false); finish(me === 'w' ? '0-1' : '1-0', 'abandono'); }}>Desistir</button>
          </div>
        </Modal>
      )}

      {over && resultOpen && <GameOver variant="card" over={over} me={me} bot={bot} cur={cur} plies={moves.length} onToggle={() => setResultOpen(false)} />}
    </div>
  );
}

/** Painel da fase da Jornada: objetivo, progresso e as 3 estrelas (a de "sem capivarada" apaga no primeiro erro grave). */
function StageGoal({ stage, plies, startFen, me, slips, over }: { stage: Stage; plies: number; startFen: string; me: 'w' | 'b'; slips: number; over: Over | null }) {
  const n = myMoveCount(startFen, me, plies);
  const t = starTexts(stage);
  const got = over?.journey?.bits;
  const live = [true, stage.goal === 'survive' ? true : n <= (stage.par ?? 0), slips === 0];
  return (
    <div class={`stage-goal${stage.boss ? ' boss' : ''}`}>
      <div class="sg-head">
        <span class="sg-tag">Fase {stage.id}</span>
        <b>{stage.name}</b>
        {stage.clock && <span class="sg-chip"><Px n="clock" />{stage.clock[0]}+{stage.clock[1]}</span>}
        {stage.fog && <span class="sg-chip"><Px n="fog" />neblina</span>}
      </div>
      <div class="sg-goal"><Px n="target" /> {goalText(stage)}
        {stage.goal === 'survive' && <span class="sg-prog"> · {Math.min(n, stage.survive ?? 0)}/{stage.survive}</span>}
        {stage.goal !== 'survive' && stage.par && <span class="sg-prog"> · lance {n}</span>}
      </div>
      <ul class="sg-stars">
        {t.map((txt, i) => {
          const on = got != null ? !!(got & (1 << i)) : live[i];
          return <li key={i} class={got != null ? (on ? 'won' : 'miss') : on ? '' : 'miss'}><i>★</i>{txt}</li>;
        })}
      </ul>
    </div>
  );
}

function GameOver({ variant, over, me, bot, cur, plies, onToggle }: { variant: 'card' | 'strip'; over: Over; me: 'w' | 'b'; bot: Bot; cur: CurrentGame; plies: number; onToggle: () => void }) {
  const sc = userScore(over.result, me);
  const delta = over.before != null && over.after != null ? over.after - over.before : null;
  const st = getState();
  const stage = cur.journey ? STAGE[cur.journey] : null;
  const next = stage ? STAGES[STAGES.indexOf(stage) + 1] : undefined;
  const canNext = !!next && isOpen(st, next);
  function rematch() {
    if (stage) { startStage(stage.id); return; }
    update((s) => {
      s.current = { ...cur, id: Date.now().toString(36), moves: [], color: me === 'w' ? 'b' : 'w', hintsUsed: 0, takebacks: 0, clock: cur.clock ? { ...cur.clock, w: cur.clock.base, b: cur.clock.base } : undefined };
    });
  }
  const jo = over.journey;
  const buttons = stage ? (
    <>
      <div class="jr-result">
        <div class="jr-stars">{[0, 1, 2].map((i) => <span key={i} class={`${jo && jo.bits & (1 << i) ? 'on' : ''}${jo && jo.fresh & (1 << i) ? ' new' : ''}`} style={{ animationDelay: `${0.25 + i * 0.25}s` }}>★</span>)}</div>
        <div class="small muted">{jo?.bits ? `Fase ${stage.id} vencida!` : 'Ainda não foi dessa vez.'}{jo?.coins ? <> · <b class="jr-coins">+{jo.coins} moedas</b></> : null}</div>
        {jo?.chapter && <div class="jr-chbonus"><Px n="trophy" /> Capítulo “{jo.chapter.name}” completo! (+{jo.chapter.bonus} de bônus)</div>}
      </div>
      {canNext ? <button class="btn primary lg" onClick={() => startStage(next!.id)}>Próxima fase: {next!.name} →</button>
        : <button class="btn primary lg" onClick={rematch}>Tentar de novo</button>}
      <div class="grid c2">
        {canNext ? <button class="btn" onClick={rematch}>Jogar de novo</button> : <button class="btn" onClick={() => go('analise/' + over.id)}><Px n="search" />Analisar</button>}
        <button class="btn" onClick={() => go('jornada')}>Mapa da Jornada</button>
      </div>
    </>
  ) : (
    <>
      <button class="btn primary lg" onClick={() => go('analise/' + over.id)}><Px n="search" />Analisar com o Clawd</button>
      <div class="grid c2">
        <button class="btn" onClick={rematch}>Revanche</button>
        <button class="btn" onClick={() => go('jogar')}>Outro bot</button>
      </div>
    </>
  );
  if (variant === 'strip') {
    // depois de fechar: um resumo fixo embaixo do tabuleiro/ao lado, com as mesmas ações
    return (
      <div class={`result-strip ${sc === 1 ? 'win' : sc === 0 ? 'loss' : 'draw'}`}>
        <b>{sc === 1 ? 'Vitória' : sc === 0 ? 'Derrota' : 'Empate'}</b>
        <span class="muted small">por {over.reason}</span>
        <span class="grow" />
        {stage && canNext ? <button class="btn sm primary" onClick={() => startStage(next!.id)}>Próxima fase</button> : <button class="btn sm primary" onClick={() => go('analise/' + over.id)}>Analisar</button>}
        <button class="btn sm" onClick={rematch}>{stage ? 'De novo' : 'Revanche'}</button>
        <button class="btn sm ghost" onClick={onToggle}>Resultado</button>
      </div>
    );
  }
  return (
    <ResultCard
      sc={sc} reason={over.reason} plies={plies} myColor={me} delay={resultDelay(over.reason)}
      me={{ name: st.name || 'Você', elo: cur.rated ? undefined : st.rating }}
      opp={{ name: bot.name, color: bot.color, acc: bot.acc, elo: bot.elo }}
      delta={delta} after={over.after}
      note={stage ? undefined : cur.rated ? undefined : 'Partida de treino: não muda seu Elo.'}
      onClose={onToggle}
    >
      {buttons}
    </ResultCard>
  );
}
