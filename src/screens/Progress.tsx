import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useStore, streakDays, deleteGames, RECYCLE_DAYS, type State } from '../store';
import { BOTS, botById, RANKS, rankFor } from '../data/bots';
import { CHAPTERS } from '../data/lessons';
import { go, Seg, Icon, Modal, timeAgo, toast, useWidth } from '../ui/common';
import { KeepButton, DeleteButton, PublishButton, leftText } from '../ui/GameKeep';
import { Clawd } from '../ui/pixel';
import { Tutor } from '../ui/Tutor';
import { useCloud } from '../ui/Account';
import { userScore, opponentOf } from '../chess/session';

type Series = 'jogos' | 'puzzles';
type Range = 30 | 90 | 0;
interface Pt { t: number; r: number; note?: string; delta?: number }

const DAY = 86400000;
const dkey = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const dshort = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const dlong = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });

function seriesPoints(s: State, which: Series): Pt[] {
  if (which === 'jogos') {
    const pts: Pt[] = s.ratingHistory.map((h) => ({ t: h.t, r: h.r, note: 'nível inicial' }));
    // anota com a partida correspondente (mesmo instante, ± alguns segundos)
    for (const g of s.games) {
      if (g.ratingAfter == null) continue;
      const p = pts.find((x) => Math.abs(x.t - g.date) < 5000 && x.r === g.ratingAfter);
      if (p) {
        const sc = userScore(g.result as any, g.color);
        p.note = `${sc === 1 ? 'vitória' : sc === 0 ? 'derrota' : 'empate'} vs ${opponentOf(g).name}`;
        p.delta = g.ratingAfter - (g.ratingBefore ?? g.ratingAfter);
      }
    }
    return pts;
  }
  const pts: Pt[] = [];
  let prev: number | null = null;
  for (const h of s.puzzleHistory) {
    if (h.my == null || h.hint) continue;
    pts.push({ t: h.date, r: h.my, note: `${h.ok ? 'resolvido' : 'errado'} · puzzle ${h.rating}`, delta: prev == null ? undefined : h.my - prev });
    prev = h.my;
  }
  return pts;
}

export function Progress() {
  const cloud = useCloud();
  const s = useStore();
  const [which, setWhich] = useState<Series>('jogos');
  const [range, setRange] = useState<Range>(0);
  const [table, setTable] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [askAll, setAskAll] = useState(false);
  const unkept = s.games.filter((g) => !g.keep).length;
  // "#/progresso/partidas" ou "#/progresso/salvas": abre direto na lista de partidas
  const sub = location.hash.split('/')[2] ?? '';
  const [filter, setFilter] = useState<'todas' | 'salvas'>(sub === 'salvas' ? 'salvas' : 'todas');
  const listed = filter === 'salvas' ? s.games.filter((g) => g.keep) : s.games;
  useEffect(() => { if (sub === 'partidas' || sub === 'salvas') setTimeout(() => document.getElementById('partidas')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }, []);

  const all = useMemo(() => seriesPoints(s, which), [s.ratingHistory, s.puzzleHistory, which]);
  const pts = useMemo(() => (range ? all.filter((p) => p.t >= Date.now() - range * DAY) : all), [all, range]);

  const rated = s.games.filter((g) => g.rated && g.ratingAfter != null);
  const wins = s.games.filter((g) => userScore(g.result as any, g.color) === 1).length;
  const draws = s.games.filter((g) => g.result === '1/2-1/2').length;
  const losses = s.games.length - wins - draws;
  const monthAgo = [...s.ratingHistory].reverse().find((h) => h.t <= Date.now() - 30 * DAY)?.r ?? s.ratingHistory[0]?.r ?? s.rating;
  const pzSolved = s.puzzleHistory.filter((h) => h.ok).length;
  const pzMonthAgo = [...s.puzzleHistory].reverse().find((h) => h.date <= Date.now() - 30 * DAY && h.my != null)?.my ?? s.puzzleHistory.find((h) => h.my != null)?.my ?? s.puzzleRating;
  const totalLessons = CHAPTERS.reduce((n, c) => n + c.lessons.length, 0);
  const lessonsDone = Object.keys(s.lessons).length;
  const rank = rankFor(s.rating);
  const nextRank = RANKS.find((r) => r.min > s.rating);
  const reviewed = s.games.filter((g) => g.accuracy != null).slice(0, 10);
  const avgAcc = reviewed.length ? reviewed.reduce((a, g) => a + (g.accuracy ?? 0), 0) / reviewed.length : null;

  const target = which === 'jogos' ? nextRank : undefined;
  const msg = useMemo(() => {
    const lines: string[] = [];
    if (!s.games.length) lines.push('> ainda sem partidas.', '// jogue contra um bot para começar seu gráfico!');
    else {
      lines.push(`> Elo ${s.rating} · ${rank.name}`);
      if (nextRank) lines.push(`// faltam ${nextRank.min - s.rating} pontos para *${nextRank.name}*.`);
      if (avgAcc != null) lines.push(`// precisão média recente: ${avgAcc.toFixed(1).replace('.', ',')}%`);
      const weak = s.mistakes.filter((m) => m.due <= Date.now()).length;
      if (weak) lines.push(`? ${weak} erro${weak > 1 ? 's' : ''} seu${weak > 1 ? 's' : ''} para revisar hoje.`);
    }
    return { file: 'progresso.ts', mood: 'happy' as const, lines, actions: s.mistakes.some((m) => m.due <= Date.now()) ? [{ label: 'revisar_erros()', onClick: () => go('puzzles/erros') }] : undefined };
  }, [s.rating, s.games.length]);

  return (
    <div>
      <div class="row wrap" style={{ alignItems: 'flex-end', marginBottom: 18 }}>
        <div class="grow">
          <div class="kicker">progresso</div>
          <h1 style={{ margin: '6px 0 0' }}>Sua trajetória</h1>
          <div class="row wrap" style={{ gap: 8, marginTop: 10 }}>
            <a class="btn sm" href="#/ranking"><Icon name="trophy" /> Ranking</a>
            {cloud.session && <a class="btn sm ghost" href={'#/jogador/' + cloud.session.username}>Meu perfil público</a>}
          </div>
        </div>
        <div style={{ maxWidth: 460, width: '100%' }}><Tutor msg={msg} /></div>
      </div>

      <div class="kpis">
        <Kpi label="Elo nas partidas" value={s.rating} delta={s.rating - monthAgo} sub={s.rd > 150 ? 'provisório' : rank.name} />
        <Kpi label="Rating de puzzles" value={s.puzzleRating} delta={s.puzzleRating - pzMonthAgo} sub={`${pzSolved} resolvidos`} />
        <Kpi label="Partidas" value={s.games.length} sub={`${wins} V · ${draws} E · ${losses} D`} />
        <Kpi label="Dias seguidos" value={streakDays(s)} sub="treinando" />
        <Kpi label="Aulas" value={lessonsDone} sub={`de ${totalLessons}`} />
      </div>

      <div class="row wrap filter-row">
        <Seg value={which} onChange={(v) => { setWhich(v); }} options={[{ v: 'jogos', label: 'Elo (partidas)' }, { v: 'puzzles', label: 'Puzzles' }]} />
        <Seg value={range} onChange={setRange} options={[{ v: 30, label: '30 dias' }, { v: 90, label: '90 dias' }, { v: 0, label: 'Tudo' }]} />
        <span class="grow" />
        <button class="btn sm ghost" onClick={() => setTable(!table)}>{table ? 'Ver gráfico' : 'Ver tabela'}</button>
      </div>

      <div class="card chart-card">
        <div class="chart-title">{which === 'jogos' ? 'Elo depois de cada partida valendo' : 'Rating de puzzles depois de cada tentativa'}{range ? `, últimos ${range} dias` : ''}</div>
        {pts.length < 2 ? (
          <div class="row" style={{ padding: '26px 6px', gap: 16 }}>
            <span style={{ width: 64, height: 64, flex: 'none' }}><Clawd mood="think" /></span>
            <p class="muted">{which === 'jogos' ? 'Jogue partidas valendo Elo para ver sua curva aqui.' : 'Resolva puzzles (sem dica) para ver sua curva aqui.'}</p>
          </div>
        ) : table ? <PointsTable pts={pts} /> : <RatingChart pts={pts} target={target ? { v: target.min, label: target.name } : undefined} />}
      </div>

      <div class="grid c2" style={{ marginTop: 18 }}>
        <div class="card">
          <h3>Atividade</h3>
          <Heatmap activity={s.activity} />
        </div>
        <div class="card">
          <h3>Trilha de aulas</h3>
          <div class="meters">
            {CHAPTERS.map((c) => {
              const d = c.lessons.filter((l) => s.lessons[l.id]).length;
              return (
                <div class="meter-row" key={c.id}>
                  <span class="meter-name">{c.title}</span>
                  <span class="meter"><i style={{ width: `${(d / c.lessons.length) * 100}%` }} /></span>
                  <span class="meter-fig">{d}/{c.lessons.length}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div class="grid c2" style={{ marginTop: 18 }}>
        <div class="card">
          <h3>Contra cada bot</h3>
          {Object.keys(s.botStats).length === 0 ? <p class="muted">Nenhuma partida ainda.</p> : (
            <div class="meters">
              {BOTS.filter((b) => s.botStats[b.id]).map((b) => {
                const st = s.botStats[b.id]; const n = st.w + st.d + st.l;
                return (
                  <div class="meter-row" key={b.id} title={`${b.name}: ${st.w} vitórias, ${st.d} empates, ${st.l} derrotas`}>
                    <span class="meter-name">{b.name} <span class="muted small">{b.elo}</span></span>
                    <span class="wdl">
                      {st.w > 0 && <i class="w" style={{ flex: st.w }} />}
                      {st.d > 0 && <i class="d" style={{ flex: st.d }} />}
                      {st.l > 0 && <i class="l" style={{ flex: st.l }} />}
                    </span>
                    <span class="meter-fig">{st.w}V {st.d}E {st.l}D</span>
                  </div>
                );
              })}
            </div>
          )}
          <div class="row small muted" style={{ marginTop: 10, gap: 14 }}>
            <span class="key"><i class="w" />vitória</span><span class="key"><i class="d" />empate</span><span class="key"><i class="l" />derrota</span>
          </div>
        </div>
        <div class="card">
          <h3>Puzzles</h3>
          <div class="kv"><span>Resolvidos</span><b>{pzSolved}</b></div>
          <div class="kv"><span>Taxa de acerto</span><b>{s.puzzleHistory.length ? Math.round((pzSolved / s.puzzleHistory.length) * 100) + '%' : '–'}</b></div>
          <div class="kv"><span>Melhor sequência</span><b>{s.puzzleBestStreak}</b></div>
          <div class="kv"><span>Recorde na corrida</span><b>{s.rushBest}</b></div>
          <div class="kv"><span>Erros seus no baralho</span><b>{s.mistakes.length}</b></div>
          <div class="row wrap" style={{ marginTop: 12, gap: 8 }}>
            <button class="btn sm" onClick={() => go('puzzles')}>Treinar puzzles</button>
            <button class="btn sm" onClick={() => go('puzzles/erros')}>Revisar meus erros</button>
          </div>
        </div>
      </div>

      <div class="row wrap games-head" id="partidas">
        <h2 class="grow">Partidas</h2>
        {s.games.length > 0 && <Seg value={filter} onChange={(v) => { setFilter(v); setShowAll(false); }} options={[{ v: 'todas', label: `Todas (${s.games.length})` }, { v: 'salvas', label: `Salvas (${s.games.length - unkept})` }]} />}
        {unkept > 0 && <button class="btn sm ghost" onClick={() => setAskAll(true)}><Icon name="trash" /> Apagar as não salvas ({unkept})</button>}
      </div>
      {s.games.length > 0 && <p class="small muted" style={{ margin: '-4px 0 12px' }}>Partidas com mais de {RECYCLE_DAYS} dias vão sozinhas para a lixeira. Toque em <Icon name="pinOff" class="icon inline" /> para salvar uma para sempre.</p>}
      {askAll && (
        <Modal onClose={() => setAskAll(false)}>
          <h3>Apagar {unkept} {unkept === 1 ? 'partida não salva' : 'partidas não salvas'}?</h3>
          <p class="muted" style={{ margin: '8px 0 16px' }}>As salvas para sempre ({s.games.length - unkept}) ficam. Elas saem do histórico em todos os seus aparelhos; seu Elo e o gráfico não mudam.</p>
          <div class="row" style={{ justifyContent: 'flex-end' }}>
            <button class="btn ghost" onClick={() => setAskAll(false)}>Cancelar</button>
            <button class="btn primary" onClick={() => { setAskAll(false); deleteGames(s.games.filter((g) => !g.keep).map((g) => g.id)); toast('Partidas apagadas.'); }}>Apagar</button>
          </div>
        </Modal>
      )}
      {s.games.length === 0 ? <div class="empty">Suas partidas aparecem aqui, prontas para análise.</div> : listed.length === 0 ? <div class="empty">Nenhuma partida salva ainda. Toque em <Icon name="pinOff" class="icon inline" /> numa partida para salvá-la para sempre.</div> : (
        <div class="list">
          {(showAll ? listed : listed.slice(0, 15)).map((g) => {
            const b = opponentOf(g);
            const sc = userScore(g.result as any, g.color);
            const d = g.ratingAfter != null && g.ratingBefore != null ? g.ratingAfter - g.ratingBefore : null;
            return (
              <div class="item" key={g.id} onClick={() => go('analise/' + g.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') go('analise/' + g.id); }}>
                <span class={`res ${sc === 1 ? 'w' : sc === 0 ? 'l' : 'd'}`}>{sc === 1 ? 'V' : sc === 0 ? 'D' : 'E'}</span>
                <span style={{ width: 34, height: 34, flex: 'none' }}><Clawd color={b.color} acc={b.acc} /></span>
                <div class="grow">
                   <b>{b.name}</b> <span class="muted small">({b.elo}){b.online ? ' · online' : ''} · {g.color === 'w' ? 'brancas' : 'pretas'} · {g.reason}</span>
                  <div class="small muted">{timeAgo(g.date)} · {Math.ceil(g.moves.length / 2)} lances{g.accuracy != null ? ` · precisão ${g.accuracy.toFixed(0)}%` : ''} · <span class={g.keep ? 'kept' : ''}>{leftText(g)}</span></div>
                </div>
                {d != null && <span class="mono small" style={{ color: d > 0 ? 'var(--olive)' : d < 0 ? 'var(--red)' : 'var(--muted)' }}>{d > 0 ? '+' : ''}{d}</span>}
                <PublishButton g={g} compact />
                <KeepButton g={g} compact />
                <DeleteButton g={g} compact />
              </div>
            );
          })}
        </div>
      )}
      {!showAll && listed.length > 15 && <button class="btn ghost" style={{ marginTop: 10 }} onClick={() => setShowAll(true)}>Ver todas ({listed.length})</button>}
      {rated.length > 0 && <p class="small muted" style={{ marginTop: 10 }}>Clique numa partida para a análise completa com o Clawd.</p>}
    </div>
  );
}

function Kpi({ label, value, delta, sub }: { label: string; value: number; delta?: number; sub?: string }) {
  return (
    <div class="kpi">
      <span class="kpi-label">{label}</span>
      <b class="kpi-value">{value.toLocaleString('pt-BR')}</b>
      <span class="kpi-sub">
        {delta != null && delta !== 0 && <span class={delta > 0 ? 'up' : 'down'}>{delta > 0 ? '▲ +' : '▼ '}{delta} <span class="muted">em 30 dias</span></span>}
        {(delta == null || delta === 0) && sub}
      </span>
    </div>
  );
}

function niceStep(span: number) {
  const raw = span / 4;
  for (const s of [10, 20, 25, 50, 100, 200, 250, 500]) if (raw <= s) return s;
  return 1000;
}

function RatingChart({ pts, target }: { pts: Pt[]; target?: { v: number; label: string } }) {
  const [ref, W] = useWidth<HTMLDivElement>(600);
  const [hover, setHover] = useState<number | null>(null);
  const H = 240, ml = 44, mr = 58, mt = 14, mb = 28;
  const pw = W - ml - mr, ph = H - mt - mb;
  const rs = pts.map((p) => p.r);
  let lo = Math.min(...rs), hi = Math.max(...rs);
  if (target && target.v - hi < 160 && target.v > hi) hi = target.v;
  if (hi - lo < 60) { lo -= 30; hi += 30; }
  const step = niceStep(hi - lo);
  lo = Math.floor((lo - step * 0.25) / step) * step; hi = Math.ceil((hi + step * 0.25) / step) * step;
  const n = pts.length;
  const x = (i: number) => ml + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
  const y = (r: number) => mt + ph - ((r - lo) / (hi - lo)) * ph;
  const ticks: number[] = []; for (let v = lo; v <= hi + 0.1; v += step) ticks.push(v);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.r).toFixed(1)}`).join(' ');
  const area = `${line} L${x(n - 1).toFixed(1)},${mt + ph} L${x(0).toFixed(1)},${mt + ph} Z`;
  // rótulos de data: ~5, sem colidir
  const xt: number[] = [];
  const maxT = Math.max(2, Math.floor(pw / 90));
  for (let k = 0; k < maxT; k++) xt.push(Math.round((k / (maxT - 1)) * (n - 1)));
  const xticks = [...new Set(xt)];
  const peak = rs.indexOf(Math.max(...rs));
  const hv = hover != null ? pts[hover] : null;

  function pick(e: PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.round(((px - ml) / pw) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') { setHover(Math.min(n - 1, (hover ?? -1) + 1)); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { setHover(Math.max(0, (hover ?? n) - 1)); e.preventDefault(); }
    if (e.key === 'Escape') setHover(null);
  }
  return (
    <div ref={ref} class="chart" tabIndex={0} aria-label={`Gráfico de rating: de ${pts[0].r} a ${pts[n - 1].r}, mínimo ${Math.min(...rs)}, máximo ${Math.max(...rs)}. Use as setas para navegar.`}
      onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)} onKeyDown={onKey} onBlur={() => setHover(null)}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={ml} x2={ml + pw} y1={y(v)} y2={y(v)} class="grid-line" />
            <text x={ml - 8} y={y(v) + 4} class="axis-text" text-anchor="end">{v}</text>
          </g>
        ))}
        {target && target.v >= lo && target.v <= hi && (
          <g>
            <line x1={ml} x2={ml + pw} y1={y(target.v)} y2={y(target.v)} class="target-line" />
            <text x={ml + 6} y={y(target.v) - 6} class="axis-text strong">meta: {target.label} {target.v}</text>
          </g>
        )}
        {xticks.map((i) => <text key={i} x={x(i)} y={H - 8} class="axis-text" text-anchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{dshort(pts[i].t)}</text>)}
        <path d={area} class="series-area" />
        <path d={line} class="series-line" />
        {peak !== n - 1 && n > 3 && (
          <g>
            <circle cx={x(peak)} cy={y(pts[peak].r)} r="4" class="series-dot" />
            <text x={x(peak)} y={y(pts[peak].r) - 10} class="axis-text strong" text-anchor="middle">{pts[peak].r}</text>
          </g>
        )}
        <circle cx={x(n - 1)} cy={y(pts[n - 1].r)} r="4.5" class="series-dot" />
        <text x={x(n - 1) + 10} y={y(pts[n - 1].r) + 5} class="end-label">{pts[n - 1].r}</text>
        {hv && hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={mt} y2={mt + ph} class="crosshair" />
            <circle cx={x(hover)} cy={y(hv.r)} r="5" class="series-dot" />
          </g>
        )}
      </svg>
      {hv && hover != null && (
        <div class="chart-tip" style={{ left: Math.min(W - 170, Math.max(0, x(hover) - 80)), top: Math.max(0, y(hv.r) - 74) }}>
          <b>{hv.r}{hv.delta != null && hv.delta !== 0 && <span class={hv.delta > 0 ? 'up' : 'down'}> {hv.delta > 0 ? '+' : ''}{hv.delta}</span>}</b>
          <span>{hv.note}</span>
          <span class="muted">{dlong(hv.t)}</span>
        </div>
      )}
    </div>
  );
}

function PointsTable({ pts }: { pts: Pt[] }) {
  return (
    <div style={{ maxHeight: 300, overflow: 'auto' }}>
      <table class="data-table">
        <thead><tr><th>Data</th><th>Evento</th><th class="num">Rating</th><th class="num">Variação</th></tr></thead>
        <tbody>
          {[...pts].reverse().map((p, i) => (
            <tr key={i}><td>{dlong(p.t)}</td><td>{p.note}</td><td class="num">{p.r}</td><td class="num">{p.delta == null ? '–' : (p.delta > 0 ? '+' : '') + p.delta}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Heatmap({ activity }: { activity: State['activity'] }) {
  const weeks = 18;
  const end = new Date(); end.setHours(12, 0, 0, 0);
  const start = new Date(end); start.setDate(end.getDate() - (weeks * 7 - 1) - end.getDay());
  const cells: { k: string; d: Date; n: number; a?: State['activity'][string] }[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const k = dkey(d); const a = activity[k];
    const n = a ? a.puzzles + a.games * 3 + a.lessons * 3 : 0;
    cells.push({ k, d: new Date(d), n, a });
  }
  const level = (n: number) => (n === 0 ? '' : n < 6 ? 'l1' : n < 15 ? 'l2' : 'l3');
  const active = cells.filter((c) => c.n > 0).length;
  return (
    <div>
      <div class="heat-wrap" role="img" aria-label={`${active} dias com treino nas últimas ${weeks} semanas`}>
        <div class="heat-days small muted"><span>D</span><span /><span>T</span><span /><span>Q</span><span /><span>S</span></div>
        <div class="heat cols">
          {cells.map((c) => (
            <i key={c.k} class={level(c.n)} title={`${c.d.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })}: ${c.a ? `${c.a.games} partidas, ${c.a.puzzles} puzzles, ${c.a.lessons} aulas` : 'sem atividade'}`} />
          ))}
        </div>
      </div>
      <div class="row small muted" style={{ marginTop: 10, justifyContent: 'space-between' }}>
        <span>{active} dias ativos em {weeks} semanas</span>
        <span class="row" style={{ gap: 4 }}>menos <i class="heat-key" /><i class="heat-key l1" /><i class="heat-key l2" /><i class="heat-key l3" /> mais</span>
      </div>
    </div>
  );
}
