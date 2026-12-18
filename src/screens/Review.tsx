import { useEffect, useMemo, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import { useStore, update, newId, today, type GameRecord } from '../store';
import { opponentOf } from '../chess/session';
import { Board, DrawTools, type Arrow, type Badge } from '../ui/Board';
import { Tutor, type TutorMsg } from '../ui/Tutor';
import { Clawd } from '../ui/pixel';
import { EvalBar, Icon, MoveList, go, useWidth } from '../ui/common';
import { reviewGame, type GameReview, type MoveReview } from '../tutor/review';
import { CLS_INFO, explainMistake, praise, mv, evalNum, evalWords, scoreOf, classify, type Cls } from '../tutor/explain';
import { tutorEngine } from '../engine/engine';
import { playUci } from '../chess/util';
import { moveSound, sfx } from '../ui/sound';
import { KeepButton, DeleteButton, PublishButton, leftText } from '../ui/GameKeep';
import { fetchPublished, type PublishedFull } from '../sync/social';
import { positionFacts, reviewFacts, movesText, selectedMoveFacts, moveNum } from '../tutor/facts';
import { AskTutor, setChatContext } from '../ui/AskTutor';
import { fmt } from '../chess/util';

const BAD: Cls[] = ['inaccuracy', 'mistake', 'blunder', 'miss'];

export function Review({ id, ply }: { id?: string; ply?: string }) {
  const s = useStore();
  const startPly = Math.max(0, parseInt(ply ?? '0', 10) || 0);
  if (id?.startsWith('pub-')) return <PublishedReview key={id} pid={id.slice(4)} startPly={startPly} />;
  const rec = s.games.find((g) => g.id === id);
  if (!rec) return <div class="empty" style={{ marginTop: 40 }}>Partida não encontrada. <a href="#/progresso">Ver histórico</a></div>;
  return <ReviewInner key={rec.id} rec={rec} startPly={startPly} />;
}

interface Ext { owner: string | null; ownerName: string | null; title: string }

/** Partida que alguém publicou no perfil: mesma análise, sem mexer no seu histórico. */
function PublishedReview({ pid, startPly }: { pid: string; startPly: number }) {
  const [pub, setPub] = useState<PublishedFull | null | undefined>(undefined);
  useEffect(() => { fetchPublished(pid).then(setPub).catch(() => setPub(null)); }, [pid]);
  if (pub === undefined) return <div class="empty" style={{ marginTop: 40 }}><span class="thinking"><i /><i /><i /></span></div>;
  if (!pub || !Array.isArray(pub.game?.moves)) return <div class="empty" style={{ marginTop: 40 }}>Essa partida não está mais publicada. <a href="#/ranking">Ver o ranking</a></div>;
  const rec: GameRecord = { ...pub.game, id: 'pub-' + pid, review: undefined, keep: true };
  return <ReviewInner rec={rec} startPly={startPly} ext={{ owner: pub.owner, ownerName: pub.owner_name, title: pub.title }} />;
}

function ReviewInner({ rec, startPly, ext }: { rec: GameRecord; startPly: number; ext?: Ext }) {
  const bot = opponentOf(rec);
  const [rv, setRv] = useState<GameReview | null>(null);
  const [prog, setProg] = useState(0);
  const [sel, setSel] = useState(startPly);
  const [retry, setRetry] = useState<{ fen: string; mr: MoveReview; state: 'try' | 'ok' | 'no'; arrows?: Arrow[]; tries: number } | null>(null);
  const [retryMsg, setRetryMsg] = useState<TutorMsg | null>(null);
  const [orientation, setOrientation] = useState<'w' | 'b'>(rec.color);

  useEffect(() => {
    let alive = true;
    (async () => {
      const r = await reviewGame(rec.startFen, rec.moves, { depth: 12, cache: rec.review, onProgress: (d, t) => alive && setProg(d / t), tag: 'review' });
      if (!alive || !r) return;
      setRv(r);
      setSel((x) => Math.min(x, r.moves.length));
      setChatContext('jogo:' + rec.id, gameFactsOf(rec, r));
      // salva a análise e coleta seus erros para treinar depois (partida de outra pessoa: só mostra)
      if (!ext) update((st) => {
        const g = st.games.find((x) => x.id === rec.id);
        if (g) {
          // primeira análise desta partida: conta para o Treino do dia
          if (!g.review) { const a = (st.activity[today()] ??= { puzzles: 0, games: 0, lessons: 0 }); a.analyses = (a.analyses ?? 0) + 1; }
          g.review = r.cache; g.accuracy = r.accuracy[rec.color];
        }
        for (const m of r.moves) {
          if (m.color !== rec.color || !(m.cls === 'blunder' || m.cls === 'mistake' || m.cls === 'miss') || !m.before.best) continue;
          if (st.mistakes.some((x) => x.gameId === rec.id && x.ply === m.ply)) continue;
          st.mistakes.push({ id: newId(), fen: m.fenBefore, best: m.before.best, played: m.uci, gameId: rec.id, ply: m.ply, due: Date.now() + 3600e3 * 6, box: 0 });
        }
        if (st.mistakes.length > 400) st.mistakes = st.mistakes.slice(-400);
      });
    })();
    return () => { alive = false; tutorEngine().cancel('review'); };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!rv || retry) return;
      if (e.key === 'ArrowLeft') setSel((x) => Math.max(0, x - 1));
      else if (e.key === 'ArrowRight') setSel((x) => Math.min(rv.moves.length, x + 1));
      else if (e.key === 'Home') setSel(0);
      else if (e.key === 'End') setSel(rv.moves.length);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [rv, retry]);

  // a URL guarda o lance que o aluno está vendo: voltar da Análise cai no mesmo lugar
  useEffect(() => {
    if (!rv) return;
    const h = `#/analise/${rec.id}${sel ? '/' + sel : ''}`;
    if (location.hash !== h) history.replaceState(history.state, '', h);
  }, [sel, rv]);

  const won = (rec.result === '1-0' && rec.color === 'w') || (rec.result === '0-1' && rec.color === 'b');
  const resultText = rec.result === '1/2-1/2' ? 'Empate' : won ? 'Vitória' : 'Derrota';

  if (!rv) {
    const n = Math.round(prog * 20);
    return (
      <div style={{ maxWidth: 620, margin: '8vh auto 0' }}>
        <Tutor msg={{ file: 'analise.ts', mood: 'think', lines: ['> analisando sua partida...', `// ${rec.moves.length} lances contra ${bot.name}`, '// o motor olha cada posição a fundo.'], instant: true }} />
        <div class="pixel-progress" style={{ marginTop: 18 }}>{Array.from({ length: 20 }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</div>
        <p class="center small muted mono" style={{ marginTop: 8 }}>{Math.round(prog * 100)}%</p>
      </div>
    );
  }

  const cur = sel > 0 ? rv.moves[sel - 1] : null;
  const fens = [rv.moves[0]?.fenBefore ?? rec.startFen, ...rv.moves.map((m) => m.fenAfter)];
  const userMoves = rv.moves.filter((m) => m.color === rec.color);
  const keyMoments = userMoves.filter((m) => m.cls === 'blunder' || m.cls === 'mistake' || m.cls === 'miss');

  // ---- mensagem do Clawd para o lance atual ----
  let msg: TutorMsg;
  let arrows: Arrow[] = [];
  let marks: Record<string, string> = {};
  const badges: Record<string, Badge> = {};
  if (!cur) {
    const acc = rv.accuracy[rec.color];
    const c = rv.counts[rec.color];
    msg = {
      file: 'resumo.ts', mood: acc >= 80 ? 'cheer' : acc >= 60 ? 'happy' : 'think',
      lines: [
        `> ${resultText} contra ${bot.name} — ${rec.reason}`,
        `// ${ext ? `precisão de ${ext.ownerName || ext.owner || 'quem publicou'}` : 'sua precisão'}: ${acc.toFixed(1).replace('.', ',')}%`,
        rv.opening ? `// abertura: ${rv.opening}` : '',
        c.blunder + c.mistake + c.miss === 0 ? '+ nenhum erro grave. muito bem!' : `! ${c.blunder} capivarada(s), ${c.mistake} erro(s), ${c.miss} chance(s) perdida(s)`,
        keyMoments.length ? '// use "próximo erro" para ver cada um.' : '// avance com → para ver cada lance.',
      ].filter(Boolean),
      actions: keyMoments.length ? [{ label: 'próximo erro →', onClick: () => setSel(keyMoments[0].ply + 1) }] : undefined,
    };
  } else {
    const info = CLS_INFO[cur.cls];
    badges[cur.uci.slice(2, 4)] = { text: info.sym === '·' ? '✓' : info.sym, cls: 'c-' + cur.cls };
    const isUser = cur.color === rec.color;
    const who = isUser ? 'você' : bot.name;
    const sAfter = -scoreOf(cur.after);
    const evalLine = `// avaliação: ${evalNum(cur.color === 'w' ? sAfter : -sAfter)} (${evalWords(rec.color === 'w' ? (cur.color === 'w' ? sAfter : -sAfter) : (cur.color === 'w' ? -sAfter : sAfter))})`;
    const head = `> ${Math.floor(cur.ply / 2) + 1}${cur.color === 'w' ? '.' : '...'} ${mv(cur.fenBefore, cur.uci)} — *${info.name}*${isUser ? '' : ` (${who})`}`;
    if (BAD.includes(cur.cls)) {
      const ex = explainMistake(cur.fenBefore, cur.uci, cur.before, cur.after);
      arrows = ex.arrows.filter((a) => a.color === 'olive').concat(ex.arrows.filter((a) => a.color === 'red').slice(0, 1));
      marks = ex.marks;
      const next = keyMoments.find((m) => m.ply > cur.ply);
      msg = {
        file: isUser ? 'seu_erro.ts' : 'erro_dele.ts', mood: info.mood,
        lines: [head, ...ex.lines, evalLine],
        actions: [
          ...(isUser && cur.before.best ? [{ label: 'tentar de novo', onClick: () => startRetry(cur) }] : []),
          ...(next ? [{ label: 'próximo erro →', kind: 'ghost' as const, onClick: () => setSel(next.ply + 1) }] : []),
        ],
      };
    } else {
      const p = cur.cls === 'book' ? [`// lance de teoria${rv.opening ? ': ' + rv.opening : ''}.`] : cur.cls === 'forced' ? ['// único lance possível.'] : praise(cur.fenBefore, cur.uci, cur.cls).map((l) => l.replace(/^\+ \{[^}]+\} ?/, '+ '));
      msg = { file: 'lance.ts', mood: info.mood, lines: [head, ...p.filter((l) => l !== '+ '), evalLine] };
      if (cur.cls !== 'best' && cur.cls !== 'book' && cur.cls !== 'forced' && cur.before.best && cur.before.best !== cur.uci) {
        msg.lines.push(`// também bom: ${mv(cur.fenBefore, cur.before.best)}`);
      }
    }
  }

  // ---- treinar o erro ----
  function startRetry(m: MoveReview) {
    setRetry({ fen: m.fenBefore, mr: m, state: 'try', tries: 0 });
    setOrientation(rec.color);
    setRetryMsg({ file: 'treino.ts', mood: 'think', lines: ['> tente de novo!', `// na partida você jogou ${mv(m.fenBefore, m.uci)}.`, '// encontre um lance melhor.'] });
  }
  async function onRetryMove(uci: string) {
    if (!retry || retry.state !== 'try') return;
    const c = new Chess(retry.fen);
    const m = playUci(c, uci);
    if (!m) return;
    moveSound(m.san);
    const fenAfter = c.fen();
    setRetry({ ...retry, fen: fenAfter, state: 'try' });
    let ok = uci === retry.mr.before.best;
    let after = null;
    if (!ok) {
      const r = await tutorEngine().search(fenAfter, { depth: 12 }, 'retry');
      after = { cp: r.lines[0]?.cp ?? 0, mate: r.lines[0]?.mate ?? null, best: r.best, pv: r.lines[0]?.pv ?? [] };
      const cl = classify(retry.mr.fenBefore, uci, retry.mr.before, after);
      ok = !BAD.includes(cl.cls) && cl.drop < 6;
    }
    if (ok) {
      sfx.good();
      setRetry({ ...retry, fen: fenAfter, state: 'ok' });
      setRetryMsg({ file: 'treino.ts', mood: 'cheer', lines: [`+ ${mv(retry.mr.fenBefore, uci)}! Isso mesmo.`, ...(uci !== retry.mr.before.best ? [`// o motor prefere ${mv(retry.mr.fenBefore, retry.mr.before.best!)}, mas o seu também serve.`] : [])] });
    } else {
      sfx.bad();
      const ex = after ? explainMistake(retry.mr.fenBefore, uci, retry.mr.before, after) : { lines: [], arrows: [] as Arrow[] };
      setRetry({ ...retry, fen: fenAfter, state: 'no', tries: retry.tries + 1, arrows: ex.arrows.filter((a) => a.color === 'red') });
      setRetryMsg({ file: 'treino.ts', mood: 'sad', lines: [`! ${mv(retry.mr.fenBefore, uci)} ainda não resolve.`, ...ex.lines.filter((l) => !l.startsWith('> melhor')).slice(0, 2)], actions: [{ label: 'tentar de novo', onClick: () => { setRetry({ ...retry, fen: retry.mr.fenBefore, state: 'try', tries: retry.tries + 1, arrows: [] }); setRetryMsg({ file: 'treino.ts', mood: 'think', lines: ['> de novo! pense em xeques, capturas e ameaças.'] }); } }, { label: 'ver resposta', kind: 'ghost', onClick: () => { setRetry({ ...retry, fen: retry.mr.fenBefore, state: 'ok', arrows: [{ from: retry.mr.before.best!.slice(0, 2), to: retry.mr.before.best!.slice(2, 4), color: 'olive' }] }); setRetryMsg({ file: 'resposta.ts', mood: 'idle', lines: [`> a resposta: ${mv(retry.mr.fenBefore, retry.mr.before.best)}`, `// linha: ${mv(retry.mr.fenBefore, retry.mr.before.best)} ...`] }); } }] });
    }
  }

  const graph = <EvalGraph rv={rv} sel={sel} onPick={setSel} userColor={rec.color} />;
  const shownFen = retry ? retry.fen : fens[sel];
  const sAfterW = cur ? (cur.color === 'w' ? -scoreOf(cur.after) : scoreOf(cur.after)) : rv.curve[0];

  return (
    <div>
      <div class="row wrap review-top">
        <button class="back-link" onClick={() => history.length > 1 ? history.back() : go('progresso')}>← voltar</button>
        <span class="grow" />
        {ext ? (
          <span class="pub-by small">{ext.title && <b>{ext.title} · </b>}publicada por {ext.owner ? <a href={'#/jogador/' + ext.owner}>{ext.ownerName || '@' + ext.owner} (@{ext.owner})</a> : 'alguém'}</span>
        ) : (
          <>
            <span class={`small ${rec.keep ? 'kept' : 'muted'}`}>{leftText(rec)}</span>
            <PublishButton g={rec} />
            <KeepButton g={rec} />
            <DeleteButton g={rec} onDone={() => go('progresso')} />
          </>
        )}
      </div>
      <div class="game-layout">
        <div class="board-col">
          <div class="player-bar">
            <div class="avatar"><Clawd color={bot.color} acc={bot.acc} face={bot.face} /></div>
            <div class="grow"><div class="pname">{bot.name}<small>{rec.botElo}</small></div><span class="small muted">precisão {rv.accuracy[rec.color === 'w' ? 'b' : 'w'].toFixed(1).replace('.', ',')}%</span></div>
            <span class={`res ${rec.result === '1/2-1/2' ? 'd' : won ? 'w' : 'l'}`}>{resultText}</span>
          </div>
          <div class="board-with-eval">
            <EvalBar cp={Math.abs(sAfterW) > 50000 ? null : sAfterW} mate={Math.abs(sAfterW) > 50000 ? (sAfterW > 0 ? 1 : -1) : null} orientation={orientation} />
            <Board fen={shownFen} orientation={orientation} movable={retry && retry.state === 'try' ? rec.color : 'none'} onMove={onRetryMove}
              lastMove={retry ? null : cur?.uci} arrows={retry ? retry.arrows ?? [] : arrows} marks={retry ? {} : marks} badges={retry ? undefined : badges} />
          </div>
          <div class="row" style={{ justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
            {retry ? (
              <button class="btn" onClick={() => { setRetry(null); setRetryMsg(null); }}>Sair do treino</button>
            ) : (
              <>
                <button class="btn icon" onClick={() => setSel(0)} aria-label="início"><Icon name="first" /></button>
                <button class="btn icon" onClick={() => setSel(Math.max(0, sel - 1))} aria-label="anterior"><Icon name="prev" /></button>
                <span class="ply-count" title="lance na notação · posição no contador (meios-lances)">
                  <b>{cur ? `${moveNum(cur.fenBefore).replace('...', '…')} ${fmt(cur.san)}` : 'início'}</b>
                  <small>{sel}/{rv.moves.length}</small>
                </span>
                <button class="btn icon" onClick={() => setSel(Math.min(rv.moves.length, sel + 1))} aria-label="próximo"><Icon name="next" /></button>
                <button class="btn icon" onClick={() => setSel(rv.moves.length)} aria-label="fim"><Icon name="last" /></button>
                <button class="btn icon" onClick={() => setOrientation(orientation === 'w' ? 'b' : 'w')} aria-label="virar"><Icon name="flip" /></button>
                <DrawTools size="icon" />
              </>
            )}
          </div>
        </div>
        <div class="side-col">
          <Tutor msg={retry ? retryMsg : msg} />
          <AskTutor chatKey={'jogo:' + rec.id}
            suggestions={['Onde eu errei mais?', 'Dava pra ganhar mais rápido?', 'O que eu devia ter jogado neste lance?']}
            facts={async () => [
              retry ? `O aluno está no modo "tentar de novo" do lance ${moveNum(retry.mr.fenBefore)} (contador ${retry.mr.ply}/${rv.moves.length}): ele procura um lance melhor que ${mv(retry.mr.fenBefore, retry.mr.uci)}.` : await selectedMoveFacts(rv, sel, rec.color),
              await positionFacts(shownFen, rec.color, { lastMove: retry ? null : cur?.san, title: retry ? 'Posição do treino que o aluno vê agora' : `Posição que o aluno está vendo agora (contador ${sel}/${rv.moves.length}${cur ? `, depois de ${moveNum(cur.fenBefore)} ${cur.san}` : ', início'})` }),
              gameFactsOf(rec, rv),
            ].join('\n\n')} />
          {graph}
          <MoveList sans={rv.moves.map((m) => m.san)} cur={sel - 1} onPick={(p) => { setRetry(null); setSel(p + 1); }} cls={rv.moves.map((m) => m.cls)} />
          <Summary rv={rv} userColor={rec.color} botName={bot.name} meLabel={ext ? `precisão de ${ext.ownerName || ext.owner || 'quem publicou'}` : undefined} onPick={(cls) => { const m = rv.moves.find((x) => x.color === rec.color && x.cls === cls && x.ply + 1 > sel) ?? rv.moves.find((x) => x.color === rec.color && x.cls === cls); if (m) setSel(m.ply + 1); }} />
          <button class="btn" onClick={() => go(`tabuleiro/${encodeURIComponent(shownFen)}/${rec.id}.${retry ? retry.mr.ply : sel}`)}>Abrir esta posição no tabuleiro de análise</button>
        </div>
      </div>
    </div>
  );
}

/** Resumo da partida para o tutor com IA (também usado no tabuleiro de análise aberto daqui). */
function gameFactsOf(rec: GameRecord, rv: GameReview): string {
  const bot = opponentOf(rec);
  const won = (rec.result === '1-0' && rec.color === 'w') || (rec.result === '0-1' && rec.color === 'b');
  const resultText = rec.result === '1/2-1/2' ? 'Empate' : won ? 'Vitória' : 'Derrota';
  return [
    `Partida contra ${bot.name} (aluno de ${rec.color === 'w' ? 'brancas' : 'pretas'}). Resultado: ${resultText} — ${rec.reason}.`,
    reviewFacts(rv, rec.color, rec.result, rec.reason),
    movesText(rec.startFen, rec.moves),
  ].join('\n\n');
}

function Summary({ rv, userColor, botName, onPick, meLabel = 'sua precisão' }: { rv: GameReview; userColor: 'w' | 'b'; botName: string; onPick: (c: Cls) => void; meLabel?: string }) {
  const opp = userColor === 'w' ? 'b' : 'w';
  const rows: Cls[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];
  return (
    <div class="card">
      <div class="row" style={{ justifyContent: 'space-around', marginBottom: 10 }}>
        <div class="center"><div class="acc-ring" style={{ color: 'var(--clay-d)' }}>{rv.accuracy[userColor].toFixed(1).replace('.', ',')}</div><span class="small muted">{meLabel}</span></div>
        <div class="center"><div class="acc-ring">{rv.accuracy[opp].toFixed(1).replace('.', ',')}</div><span class="small muted">{botName}</span></div>
      </div>
      <table class="cls-table">
        <tbody>
          {rows.map((c) => (
            <tr key={c} style={{ cursor: rv.counts[userColor][c] ? 'pointer' : 'default' }} onClick={() => rv.counts[userColor][c] && onPick(c)}>
              <td><span class={`cls-dot c-${c}`}>{CLS_INFO[c].sym === '📖' ? 'T' : CLS_INFO[c].sym}</span>{CLS_INFO[c].name}</td>
              <td>{rv.counts[userColor][c]}</td>
              <td style={{ width: 12 }} />
              <td class="muted">{rv.counts[opp][c]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EvalGraph({ rv, sel, onPick, userColor }: { rv: GameReview; sel: number; onPick: (i: number) => void; userColor: 'w' | 'b' }) {
  const [ref, W] = useWidth<HTMLDivElement>(360);
  const [hover, setHover] = useState<number | null>(null);
  const H = 120, pad = 7;
  const n = rv.curve.length;
  const x = (i: number) => pad + (n > 1 ? (i / (n - 1)) * (W - pad * 2) : 0);
  const pts = rv.curve.map((cp, i) => {
    const wp = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1);
    return [x(i), H - (wp / 100) * H] as const;
  });
  const area = `M${pad},${H} ` + pts.map(([px, py]) => `L${px.toFixed(1)},${py.toFixed(1)}`).join(' ') + ` L${W - pad},${H} Z`;
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  const idxAt = (e: PointerEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - pad) / (W - pad * 2)) * (n - 1)))); };
  const hv = hover != null ? hover : null;
  const label = (i: number) => {
    if (i === 0) return { t: 'início', e: evalNum(rv.curve[0]) };
    const m = rv.moves[i - 1];
    return { t: `${Math.floor((i - 1) / 2) + 1}${(i - 1) % 2 ? '...' : '.'} ${m.san}`, e: evalNum(rv.curve[i]), cls: m.cls };
  };
  return (
    <div ref={ref} class="graph-wrap" onPointerMove={(e) => setHover(idxAt(e as any))} onPointerLeave={() => setHover(null)} onClick={(e) => onPick(idxAt(e as any))}>
      <svg class="graph" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="gráfico da avaliação ao longo da partida (branco em cima = vantagem das brancas)">
        <rect x="0" y="0" width={W} height={H} fill="#2B2926" />
        <path d={area} fill="#F3EDE2" />
        <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="#D97757" stroke-width="1" opacity=".55" />
        <path d={line} fill="none" stroke="#D97757" stroke-width="2" stroke-linejoin="round" />
        {sel < n && <line x1={pts[sel][0]} y1="0" x2={pts[sel][0]} y2={H} stroke="#6A9BCC" stroke-width="2" />}
        {hv != null && hv !== sel && <line x1={pts[hv][0]} y1="0" x2={pts[hv][0]} y2={H} stroke="#9C9A92" stroke-width="1" />}
        {rv.moves.map((m, i) => (m.color === userColor && (m.cls === 'blunder' || m.cls === 'mistake')) ? (
          <circle key={i} cx={pts[i + 1][0]} cy={Math.max(6, Math.min(H - 6, pts[i + 1][1]))} r="4.5" fill={m.cls === 'blunder' ? '#CC4B3F' : '#E08A3C'} stroke="#FAF9F5" stroke-width="2" />
        ) : null)}
      </svg>
      {hv != null && (() => { const l = label(hv); return (
        <div class="chart-tip" style={{ left: Math.min(W - 150, Math.max(0, pts[hv][0] - 70)), top: -58, width: 140 }}>
          <b>{l.e}</b><span>{l.t}{l.cls ? ` · ${CLS_INFO[l.cls].name}` : ''}</span>
        </div>
      ); })()}
    </div>
  );
}
