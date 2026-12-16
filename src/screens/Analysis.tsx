import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import { Board, DrawTools, type Arrow } from '../ui/Board';
import { Tutor, type TutorMsg } from '../ui/Tutor';
import { EvalBar, Icon, Modal, MoveList, Switch, go, toast } from '../ui/common';
import { START_FEN, playUci, pvToSan, fmt, colorName } from '../chess/util';
import { tutorEngine, lineScore, evalText, type PvLine } from '../engine/engine';
import { classify, explainMistake, praise, bestHint, evalWords, mv, CLS_INFO, type PosEval, type Cls } from '../tutor/explain';
import { openingName, bookDepth } from '../data/openings';
import { copyText } from '../native';
import { moveSound } from '../ui/sound';
import { AskTutor, chatContext } from '../ui/AskTutor';
import { positionFacts, movesText, moveNum } from '../tutor/facts';
import { useStore } from '../store';
import { opponentOf } from '../chess/session';

const TAG = 'analysis';

function parseFenParam(p?: string): string {
  if (!p) return START_FEN;
  try { const f = decodeURIComponent(p); new Chess(f); return f; } catch { return START_FEN; }
}

const toEval = (lines: PvLine[], best: string | null): PosEval => ({
  cp: lines[0]?.cp ?? null, mate: lines[0]?.mate ?? null, best: best ?? lines[0]?.pv[0] ?? null, pv: lines[0]?.pv ?? [],
  second: lines[1] ? { cp: lines[1].cp, mate: lines[1].mate, pv: lines[1].pv } : null,
});

/** "id.ply": a partida e o lance de onde o aluno veio (revisão). */
function useFromReview(from?: string) {
  const s = useStore();
  if (!from) return null;
  const [id, p] = from.split('.');
  const rec = s.games.find((g) => g.id === id);
  if (!rec) return null;
  const ply = Math.max(0, Math.min(rec.moves.length, parseInt(p, 10) || 0));
  // o lance que leva a essa posição, para mostrar no botão de voltar
  let label = 'início da partida';
  if (ply > 0) {
    const c = new Chess(rec.startFen || START_FEN);
    let before = c.fen(); let san = '';
    for (let i = 0; i < ply; i++) { before = c.fen(); const m = playUci(c, rec.moves[i]); if (!m) break; san = m.san; }
    label = `${moveNum(before).replace('...', '…')} ${fmt(san)}`;
  }
  return { rec, ply, label, bot: opponentOf(rec) };
}

export function AnalysisBoard({ fen, from }: { fen?: string; from?: string }) {
  const link = useFromReview(from);
  const [root, setRoot] = useState(() => parseFenParam(fen));
  const [moves, setMoves] = useState<string[]>([]);
  const [ply, setPly] = useState(0);
  const [orientation, setOrientation] = useState<'w' | 'b'>(() => link?.rec.color ?? (parseFenParam(fen).split(' ')[1] === 'b' ? 'b' : 'w'));
  const [engineOn, setEngineOn] = useState(true);
  const [lines, setLines] = useState<PvLine[]>([]);
  const [depth, setDepth] = useState(0);
  const [hoverLine, setHoverLine] = useState<number | null>(null);
  const [msg, setMsg] = useState<TutorMsg | null>(null);
  const [explainArrows, setExplainArrows] = useState<Arrow[]>([]);
  const [explainMarks, setExplainMarks] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [clsMap, setClsMap] = useState<Record<number, Cls>>({});
  const [loadOpen, setLoadOpen] = useState(false);
  const cache = useRef(new Map<string, PosEval>());

  useEffect(() => { const f = parseFenParam(fen); setRoot(f); setMoves([]); setPly(0); setClsMap({}); }, [fen]);

  const line = useMemo(() => {
    const c = new Chess(root);
    const fens = [c.fen()]; const sans: string[] = [];
    for (const u of moves) { const m = playUci(c, u); if (!m) break; fens.push(c.fen()); sans.push(m.san); }
    return { fens, sans };
  }, [root, moves]);
  const cur = line.fens[Math.min(ply, line.fens.length - 1)];
  const turn = cur.split(' ')[1] as 'w' | 'b';
  const game = useMemo(() => new Chess(cur), [cur]);
  const over = game.isGameOver();
  const opening = root === START_FEN ? openingName(line.sans.slice(0, ply)) : null;

  // ---- análise do motor + comentário do Clawd ----
  useEffect(() => {
    setExplainArrows([]); setExplainMarks({});
    if (over) {
      setLines([]); setDepth(0);
      setMsg({ file: 'analise.ts', mood: game.isCheckmate() ? 'cheer' : 'idle', lines: [game.isCheckmate() ? `> xeque-mate! vitória das ${colorName(turn === 'w' ? 'b' : 'w')}.` : '> empate.', '// volte nos lances para estudar a partida.'] });
      return;
    }
    if (!engineOn) { setLines([]); setDepth(0); setMsg({ file: 'analise.ts', mood: 'sleep', lines: ['// motor desligado.', '// mova as peças livremente para estudar.'] }); return; }
    let alive = true;
    const eng = tutorEngine();
    eng.cancel(TAG);
    setLines([]); setDepth(0); setLoading(true);
    const myPly = ply; const parentFen = myPly > 0 ? line.fens[myPly - 1] : null; const lastUci = myPly > 0 ? moves[myPly - 1] : null;
    (async () => {
      let last = 0;
      const r = await eng.search(cur, {
        depth: 20, multipv: 3,
        onInfo: (ls, d) => { if (!alive) return; const now = performance.now(); if (now - last > 120 || d >= 20) { last = now; setLines(ls); setDepth(d); } },
      }, TAG);
      if (!alive || r.cancelled) return;
      setLines(r.lines); setDepth(r.depth); setLoading(false);
      const here = toEval(r.lines, r.best);
      cache.current.set(cur, here);
      // avaliação da posição anterior (para comentar o último lance)
      let parent = parentFen ? cache.current.get(parentFen) : undefined;
      if (parentFen && !parent) {
        const pr = await eng.search(parentFen, { depth: 14, multipv: 2 }, TAG);
        if (!alive || pr.cancelled) return;
        parent = toEval(pr.lines, pr.best);
        cache.current.set(parentFen, parent);
      }
      if (!alive) return;
      const s = lineScore(r.lines[0]);
      const best = r.best;
      const bestLine = best ? `// melhor agora: ${mv(cur, best)}${bestHint(cur, best)}` : '';
      if (parentFen && parent && lastUci) {
        const book = root === START_FEN && myPly <= bookDepth(line.sans.slice(0, myPly));
        const legal = new Chess(parentFen).moves().length;
        const k = classify(parentFen, lastUci, parent, here, { book, legal });
        setClsMap((m) => ({ ...m, [myPly - 1]: k.cls }));
        const info = CLS_INFO[k.cls];
        const mover = parentFen.split(' ')[1] === 'w' ? 'brancas' : 'pretas';
        if (k.cls === 'blunder' || k.cls === 'mistake' || k.cls === 'inaccuracy' || k.cls === 'miss') {
          const ex = explainMistake(parentFen, lastUci, parent, here);
          setExplainArrows(ex.arrows); setExplainMarks(ex.marks);
          setMsg({ file: 'analise.ts', mood: info.mood, lines: [`> ${mv(parentFen, lastUci)} das ${mover}: *${info.name}* ${info.sym}`, ...ex.lines.map((l) => l.replace(/\bvocê\b/g, 'as ' + mover).replace(/\bseu\b/g, 'o').replace(/\bsua\b/g, 'a'))] });
        } else {
          const p = praise(parentFen, lastUci, k.cls);
          setMsg({ file: 'analise.ts', mood: info.mood, lines: [`> ${mv(parentFen, lastUci)}: *${info.name}* ${info.sym}`, ...p.slice(0, 1).map((l) => l.replace(/^\+ /, '// ')), bestLine].filter(Boolean) });
        }
      } else {
        setMsg({ file: 'analise.ts', mood: 'think', lines: [`> vez das ${colorName(turn)}: ${evalWords(s).replace('você', 'elas').replace('o adversário', 'o outro lado')}.`, bestLine].filter(Boolean) });
      }
    })();
    return () => { alive = false; eng.cancel(TAG); setLoading(false); };
  }, [cur, engineOn]);

  useEffect(() => () => tutorEngine().cancel(TAG), []);

  function onMove(uci: string) {
    const c = new Chess(cur);
    const m = playUci(c, uci);
    if (!m) return;
    moveSound(m.san);
    if (moves[ply] === uci) { setPly(ply + 1); return; }
    setMoves([...moves.slice(0, ply), uci]);
    setClsMap((cm) => Object.fromEntries(Object.entries(cm).filter(([k]) => +k < ply)));
    setPly(ply + 1);
  }
  const playLine = (i: number) => { const l = lines[i]; if (l?.pv[0]) onMove(l.pv[0]); };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(0, p - 1));
      else if (e.key === 'ArrowRight') setPly((p) => Math.min(line.fens.length - 1, p + 1));
      else if (e.key === 'Home') setPly(0);
      else if (e.key === 'End') setPly(line.fens.length - 1);
      else if (e.key === 'f') setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      else if (e.key === ' ' && lines[0]) { e.preventDefault(); playLine(0); }
    };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  });

  const sign = turn === 'w' ? 1 : -1;
  const top = lines[0];
  const wScore = top ? lineScore(top) * sign : 0;
  const arrows: Arrow[] = hoverLine != null && lines[hoverLine]?.pv[0]
    ? [{ from: lines[hoverLine].pv[0].slice(0, 2), to: lines[hoverLine].pv[0].slice(2, 4), color: 'sky' }]
    : explainArrows.length ? explainArrows
    : engineOn && top?.pv[0] && depth >= 8 ? [{ from: top.pv[0].slice(0, 2), to: top.pv[0].slice(2, 4), color: 'clay' }] : [];

  function pgn() {
    const c = new Chess(root);
    for (const u of moves) playUci(c, u);
    return c.pgn();
  }
  async function copy(text: string, what: string) {
    if (await copyText(text)) toast(`${what} copiado.`); else prompt(`Copie o ${what}:`, text);
  }

  return (
    <div>
      {link && (
        <div class="from-review">
          <button class="btn sm primary" onClick={() => go(`analise/${link.rec.id}/${link.ply}`)}>← Voltar à revisão</button>
          <span class="small muted">partida contra {link.bot.name} · você veio do lance <b>{link.label}</b> ({link.ply}/{link.rec.moves.length})</span>
        </div>
      )}
      <div class="row wrap" style={{ marginBottom: 12, gap: 10 }}>
        <div class="grow">
          <div class="kicker">análise</div>
          <h2 style={{ marginTop: 4 }}>Tabuleiro de análise</h2>
        </div>
        <button class="btn sm" onClick={() => setLoadOpen(true)}>Carregar FEN / PGN</button>
        <button class="btn sm" onClick={() => copy(cur, 'FEN')}>Copiar FEN</button>
        <button class="btn sm" onClick={() => copy(pgn(), 'PGN')} disabled={!moves.length}>Copiar PGN</button>
        <button class="btn sm ghost" onClick={() => { setRoot(START_FEN); setMoves([]); setPly(0); setClsMap({}); go('tabuleiro'); }}>Limpar</button>
      </div>
      <div class="game-layout">
        <div class="board-col">
          <div class="opening-name">{opening ?? ' '}</div>
          <div class="board-with-eval">
            <EvalBar cp={top && top.mate == null ? wScore : top ? null : 0} mate={top?.mate != null ? top.mate * sign : null} orientation={orientation} />
            <Board fen={cur} orientation={orientation} movable="both" onMove={onMove} lastMove={ply > 0 ? moves[ply - 1] : null} arrows={arrows} marks={explainMarks} />
          </div>
          <div class="row" style={{ justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button class="btn icon" onClick={() => setPly(0)} aria-label="início"><Icon name="first" /></button>
            <button class="btn icon" onClick={() => setPly(Math.max(0, ply - 1))} aria-label="anterior"><Icon name="prev" /></button>
            <span class="mono small muted" style={{ minWidth: 64, textAlign: 'center' }}>{ply}/{moves.length}</span>
            <button class="btn icon" onClick={() => setPly(Math.min(line.fens.length - 1, ply + 1))} aria-label="próximo"><Icon name="next" /></button>
            <button class="btn icon" onClick={() => setPly(line.fens.length - 1)} aria-label="fim"><Icon name="last" /></button>
            <button class="btn icon" onClick={() => setOrientation(orientation === 'w' ? 'b' : 'w')} aria-label="virar"><Icon name="flip" /></button>
            <DrawTools size="icon" />
          </div>
        </div>
        <div class="side-col">
          <Tutor msg={msg} />
          <div class="card flat engine-card">
            <div class="row" style={{ justifyContent: 'space-between' }}>
              <span class="row" style={{ gap: 8 }}><b>Stockfish 18</b>{engineOn && <span class="mono small muted">prof. {depth}{loading && <span class="thinking"><i /><i /><i /></span>}</span>}</span>
              <Switch on={engineOn} onChange={setEngineOn} />
            </div>
            {engineOn && !over && (
              <div class="pv-lines">
                {(lines.length ? lines : [null, null, null]).map((l, i) => (
                  <button key={i} class="pv-line" disabled={!l} onMouseEnter={() => setHoverLine(i)} onMouseLeave={() => setHoverLine(null)} onFocus={() => setHoverLine(i)} onBlur={() => setHoverLine(null)} onClick={() => playLine(i)}>
                    <span class={`pv-eval ${l && lineScore(l) * sign >= 0 ? 'w' : 'b'}`}>{l ? evalText(l.mate == null ? (l.cp ?? 0) * sign : null, l.mate != null ? l.mate * sign : null) : '…'}</span>
                    <span class="pv-moves">{l ? pvLabel(cur, l.pv) : <span class="muted">calculando…</span>}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <AskTutor chatKey={link ? 'jogo:' + link.rec.id : 'analise'}
            suggestions={link ? ['O que acontece se eu jogar o lance do motor aqui?', 'Por que esse lance é o melhor?'] : ['Quem está melhor aqui e por quê?', 'Qual é o plano para quem joga?']}
            facts={async () => {
              const me = link ? link.rec.color : orientation;
              const tested = moves.slice(0, ply);
              const testedTxt = tested.length ? movesText(root, tested).replace(/^LANCES DA PARTIDA[^:]*:/, '').replace(/ \[\d+\]/g, '') : '';
              return [
                link
                  ? `O aluno abriu no TABULEIRO DE ANÁLISE a posição da partida no contador ${link.ply}/${link.rec.moves.length} (depois de ${link.label}). Aqui ele mexe as peças dos dois lados para testar ideias; isto NÃO muda a partida.`
                  : 'O aluno está no TABULEIRO DE ANÁLISE livre, mexendo as peças dos dois lados para estudar.',
                testedTxt ? `Lances que o aluno testou no tabuleiro de análise a partir dali: ${testedTxt}.` : 'O aluno ainda não testou lances: a posição é a mesma que ele abriu.',
                await positionFacts(cur, me, { lastMove: ply > 0 ? line.sans[ply - 1] : null, title: 'Posição no tabuleiro de análise agora' }),
                link ? (chatContext('jogo:' + link.rec.id) || movesText(link.rec.startFen, link.rec.moves)) : '',
              ].filter(Boolean).join('\n\n');
            }} />
          <MoveList sans={line.sans} cur={ply - 1} onPick={(p) => setPly(p + 1)} cls={line.sans.map((_, i) => clsMap[i] ?? null)} />
          <p class="small muted">Mova as peças dos dois lados. Clique numa linha do motor para jogá-la; <span class="kbd">←</span> <span class="kbd">→</span> navegam, <span class="kbd">espaço</span> joga o melhor lance.</p>
        </div>
      </div>
      {loadOpen && <LoadDialog onClose={() => setLoadOpen(false)} onLoad={(f, ms) => { setRoot(f); setMoves(ms); setPly(ms.length); setClsMap({}); setOrientation(f.split(' ')[1] === 'b' && !ms.length ? 'b' : 'w'); setLoadOpen(false); }} />}
    </div>
  );
}

function pvLabel(fen: string, pv: string[]) {
  const sans = pvToSan(fen, pv, 10);
  const [n0, side] = [Number(fen.split(' ')[5] || 1), fen.split(' ')[1]];
  let n = n0; let out = side === 'b' ? `${n}… ` : '';
  sans.forEach((s, i) => {
    const white = (side === 'w') === (i % 2 === 0);
    if (white) out += `${n}. `;
    out += fmt(s) + ' ';
    if (!white) n++;
  });
  return out.trim();
}

function LoadDialog({ onClose, onLoad }: { onClose: () => void; onLoad: (fen: string, moves: string[]) => void }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  function go2() {
    const t = text.trim();
    if (!t) return;
    // FEN?
    if (/^[rnbqkpRNBQKP1-8]+(\/[rnbqkpRNBQKP1-8]+){7}\s+[wb]/.test(t)) {
      try { const c = new Chess(t); onLoad(c.fen(), []); } catch (e) { setErr('FEN inválida: ' + (e as Error).message); }
      return;
    }
    try {
      const c = new Chess();
      c.loadPgn(t);
      const hist = c.history({ verbose: true });
      const headers: Record<string, string> = (c as any).getHeaders?.() ?? (c as any).header?.() ?? {};
      const start = headers.FEN || START_FEN;
      onLoad(start, hist.map((m) => m.from + m.to + (m.promotion ?? '')));
    } catch (e) { setErr('Não consegui ler esse PGN/FEN.'); }
  }
  return (
    <Modal onClose={onClose}>
      <h3>Carregar posição ou partida</h3>
      <p class="small muted" style={{ margin: '6px 0 10px' }}>Cole uma FEN (posição) ou um PGN (partida inteira, por exemplo exportado do Lichess ou Chess.com).</p>
      <textarea value={text} onInput={(e) => { setText((e.target as HTMLTextAreaElement).value); setErr(''); }} placeholder={'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1\n\nou\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6'} style={{ minHeight: 150 }} />
      {err && <p class="small" style={{ color: 'var(--red)', marginTop: 6 }}>{err}</p>}
      <div class="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
        <button class="btn" onClick={onClose}>Cancelar</button>
        <button class="btn primary" onClick={go2}>Carregar</button>
      </div>
    </Modal>
  );
}
