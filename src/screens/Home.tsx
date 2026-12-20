import { useLive } from '../social/live';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Px } from '../ui/px';
import { CoinIcon, CoinChip } from '../ui/Coins';
import { coinBalance } from '../data/shop';
import { useStore, streakDays, today } from '../store';
import { shownAcc } from '../data/unlocks';
import { BOTS, botById, RANKS, rankFor } from '../data/bots';
import { ALL_LESSONS, nextLesson } from '../data/lessons';
import { Tutor, type TutorMsg } from '../ui/Tutor';
import { Clawd } from '../ui/pixel';
import { go, Icon, timeAgo, ThemeToggle } from '../ui/common';
import { pieceSvg } from '../ui/pieces';
import { opponentOf } from '../chess/session';
import { OnlineBanner } from './Online';
import { homeHello } from '../tutor/persona';
import { CHAPTERS, STAGES, nextStage, totalStars } from '../data/journey';
import { DailyCard, useDaily } from './Daily';
import { isDone, missionText } from '../data/daily';

export function Home() {
  const s = useStore();
  const rank = rankFor(s.rating);
  const nextRank = RANKS.find((r) => r.min > s.rating);
  const lesson = nextLesson(s.lessons);
  const todayAct = s.activity[today()] ?? { puzzles: 0, games: 0, lessons: 0 };
  const challenge = useMemo(() => BOTS.find((b) => b.elo >= s.rating - 120 && !(s.botStats[b.id]?.w > 0)) ?? BOTS[BOTS.length - 1], [s.rating, s.botStats]);
  const due = s.mistakes.filter((m) => m.due <= Date.now()).length;
  const { plan } = useDaily();
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'bom dia' : hour < 18 ? 'boa tarde' : 'boa noite';

  // a saudação é sorteada uma vez: sincronizar/salvar o progresso não pode trocar a frase no meio
  const hh = useMemo(() => homeHello(hello, s.name), [hello, s.name, s.settings.persona, s.settings.swears, s.settings.heavySwears]);
  const msg: TutorMsg = useMemo(() => {
    const lines: string[] = [`> ${hh.hi}`, hh.plan];
    const steps: string[] = [];
    if (s.current) steps.push(`continuar a partida contra *${botById(s.current.botId).name}*`);
    // o treino do dia (as missões vêm dos seus erros)
    for (const m of plan.missions) steps.push(isDone(s, m, plan.day) ? `${missionText(m).title.toLowerCase()} ✓` : `*${missionText(m).title.toLowerCase()}*`);
    steps.slice(0, 4).forEach((t, i) => lines.push(`${i + 1}. ${t}`));
    return { file: 'plano.ts', mood: 'happy', lines };
  }, [hh, s.current, plan, s.activity, s.puzzleHistory.length]);

  const recent = s.games.slice(0, 4);
  const streak = streakDays(s);
  const pct = nextRank ? Math.round(((s.rating - rank.min) / (nextRank.min - rank.min)) * 100) : 100;

  const mobile = useMedia('(max-width: 860px)');
  if (mobile) return <MobileHome msg={msg} challenge={challenge} />;

  return (
    <div>
      <section class="hero">
        <div class="fade-in">
          <div class="row" style={{ justifyContent: 'space-between' }}>
            <div class="kicker">nível {rank.name.toLowerCase()} · {s.rating} elo</div>
            <span class="only-mobile row" style={{ gap: 8 }}>
              <button type="button" class="brand-me home-me" onClick={() => dispatchEvent(new Event('xadrez:look'))} title="Seu Clawd: emotes, cor e acessório" aria-label="Seu Clawd">
                <Clawd mood="idle" color={s.online.color} acc={shownAcc(s.online.acc, s)} fit="auto" />
              </button>
              <ThemeToggle />
            </span>
          </div>
          <h1 style={{ marginTop: 8 }}>Cada partida é uma <em>aula</em>.<br />Cada erro, um degrau.</h1>
          <p class="lead">Jogue contra bots do seu nível, resolva puzzles e deixe o Clawd analisar suas partidas.</p>
          <div class="hero-stats">
            <div class="stat"><b>{s.rating}</b><span>Elo{s.rd > 150 ? ' (provisório)' : ''}</span></div>
            <div class="stat"><b>{s.puzzleRating}</b><span>Puzzles</span></div>
            <div class="stat"><b>{streak}<Px n="fire" /></b><span>dias seguidos</span></div>
            <div class="stat"><b>{s.games.length}</b><span>partidas</span></div>
          </div>
        </div>
        <div class="fade-in d2">
          <Tutor msg={msg} />
          <div class="row wrap" style={{ marginTop: 14, gap: 8, paddingLeft: 90 }}>
            {s.current ? <button class="btn primary" onClick={() => go('partida')}>▶ Continuar partida</button>
              : <button class="btn primary" onClick={() => go(`jogar/${challenge.id}`)}>Jogar contra {challenge.name}</button>}
            {lesson && <button class="btn" onClick={() => go('licao/' + lesson.id)}>Aula: {lesson.title}</button>}
            {due > 0 && <button class="btn" onClick={() => go('puzzles/erros')}>Revisar erros</button>}
            <button class="btn" onClick={() => go('ranking')}><Px n="trophy" />Ranking</button>
            <button class="btn shop-btn" onClick={() => go('loja')}><CoinIcon /> Lojinha · <b class="mono">{coinBalance(s)}</b></button>
          </div>
        </div>
      </section>

      <DailyCard />

      <JourneyBanner />

      <OnlineBanner />

      <div class="section-title"><h2>Treinar</h2></div>
      <div class="grid c4">
        <a class="card hover action-card feature fade-in d1" href="#/jogar">
          <div class="ic pc" dangerouslySetInnerHTML={{ __html: pieceSvg('w', 'n') }} />
          <h3>Jogar contra bots</h3>
          <span class="muted small">21 bots, do Elo 250 ao 3100. Com tutor ou valendo rating.</span>
        </a>
        <a class="card hover action-card fade-in d2" href="#/puzzles">
          <div class="ic" style={{ color: 'var(--clay)' }}><Icon name="puzzle" /></div>
          <h3>Puzzles</h3>
          <span class="muted small">Táticas do seu nível · rating {s.puzzleRating}</span>
        </a>
        <a class="card hover action-card fade-in d3" href="#/aprender">
          <div class="ic" style={{ color: 'var(--olive)' }}><Icon name="learn" /></div>
          <h3>Aprender</h3>
          <span class="muted small">{Object.keys(s.lessons).length}/{ALL_LESSONS.length} aulas · regras, táticas, aberturas e finais</span>
        </a>
        <a class="card hover action-card fade-in d4" href="#/tabuleiro">
          <div class="ic" style={{ color: 'var(--sky)' }}><Icon name="search" /></div>
          <h3>Tabuleiro de análise</h3>
          <span class="muted small">Monte posições e veja o que o motor pensa.</span>
        </a>
      </div>

      <div class="section-title"><h2>Sua trajetória</h2><span class="muted small">{nextRank ? `${nextRank.min - s.rating} pontos até ${nextRank.name}` : 'topo da trilha!'}</span></div>
      <div class="card">
        <div class="row" style={{ gap: 6, alignItems: 'stretch', flexWrap: 'wrap' }}>
          {RANKS.map((r) => {
            const reached = s.rating >= r.min;
            const cur = r.name === rank.name;
            return (
              <div key={r.name} class={`rank-step${cur ? ' cur' : ''}${reached ? '' : ' locked'}`}>
                <div style={{ width: 38, height: 38, margin: '0 auto' }} dangerouslySetInnerHTML={{ __html: pieceSvg(reached ? 'w' : 'b', r.piece) }} class="pc" />
                <b style={{ display: 'block', fontSize: 14 }}>{r.name}</b>
                <span class="mono small muted">{r.min}+</span>
              </div>
            );
          })}
        </div>
        <div class="progress" style={{ marginTop: 14 }}><i style={{ width: `${pct}%` }} /></div>
        <p class="muted small" style={{ marginTop: 8 }}>{rank.desc}</p>
      </div>

      <div class="section-title"><h2>Partidas recentes</h2>{s.games.length > 0 && <span class="row" style={{ gap: 12 }}>{s.games.some((g) => g.keep) && <a href="#/progresso/salvas" class="small">salvas ({s.games.filter((g) => g.keep).length})</a>}<a href="#/progresso/partidas" class="small">ver todas</a></span>}</div>
      {recent.length === 0 ? (
        <div class="empty"><span style={{ display: 'inline-block', width: 64, height: 64 }}><Clawd mood="sleep" /></span><p style={{ marginTop: 8 }}>Nenhuma partida ainda. Que tal começar contra a {BOTS[2].name}?</p></div>
      ) : (
        <div class="list">
          {recent.map((g) => {
            const bot = opponentOf(g);
            const won = (g.result === '1-0' && g.color === 'w') || (g.result === '0-1' && g.color === 'b');
            const res = g.result === '1/2-1/2' ? 'd' : won ? 'w' : 'l';
            return (
              <div key={g.id} class="item" onClick={() => go('analise/' + g.id)}>
                <span style={{ width: 34, height: 34 }}><Clawd color={bot.color} acc={bot.acc} face={bot.face} /></span>
                <span class="grow"><b>{bot.name}</b> <span class="muted small mono">{g.botElo}</span>{bot.online && <span class="chip sky mini-chip">online</span>}<br /><span class="muted small">{g.reason} · {Math.ceil(g.moves.length / 2)} lances · {timeAgo(g.date)}</span></span>
                {g.accuracy != null && <span class="chip">{g.accuracy.toFixed(0)}%</span>}
                <span class={`res ${res}`}>{res === 'w' ? 'Vitória' : res === 'l' ? 'Derrota' : 'Empate'}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function JourneyBanner() {
  const s = useStore();
  const next = nextStage(s);
  const stars = totalStars(s);
  const ch = next ? CHAPTERS[next.ch - 1] : CHAPTERS[CHAPTERS.length - 1];
  const bot = next ? botById(next.bot) : null;
  return (
    <a class="card hover jr-banner fade-in" href="#/jornada" style={{ '--ch': ch.color } as any}>
      <span class="jr-banner-av">{bot ? <Clawd color={bot.color} acc={bot.acc} face={bot.face} mood="happy" /> : <Clawd mood="cheer" />}</span>
      <span class="grow">
        <span class="small jr-ch-n">Jornada · {ch.name}</span>
        <b class="jr-banner-t">{next ? `Fase ${next.id}: ${next.name}` : <>Jornada completa! <Px n="trophy" /></>}</b>
        <span class="small muted">{next ? `${bot!.name} te espera.` : 'Volte para pegar as estrelas que faltam.'} ★ {stars}/{STAGES.length * 3}</span>
      </span>
      <span class="btn primary sm">{stars ? 'Continuar' : 'Começar'} →</span>
    </a>
  );
}

/** true enquanto a media query vale. */
function useMedia(q: string) {
  const [on, setOn] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const h = () => setOn(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h); }, [q]);
  return on;
}

// ---------------------------------------------------------------- Início no celular
// Tudo à mão logo no topo: seu Clawd, moedas, o botão de jogar e atalhos grandes para
// Jornada, Treino do dia, Lojinha, Ranking, Online e Emotes (no celular não tem menu lateral).
function MobileHome({ msg, challenge }: { msg: TutorMsg; challenge: (typeof BOTS)[number] }) {
  const s = useStore();
  const rank = rankFor(s.rating);
  const { plan } = useDaily();
  const done = plan.missions.filter((m) => isDone(s, m, plan.day)).length;
  const next = nextStage(s);
  const stars = totalStars(s);
  const cur = s.current ? botById(s.current.botId) : null;
  const foe = cur ?? challenge;
  const look = () => dispatchEvent(new Event('xadrez:look'));
  const liveN = useLive().list.length;
  const tiles: { href?: string; on?: () => void; icon: preact.ComponentChildren; t: string; sub: string; c: string }[] = [
    { href: '#/jornada', icon: <Icon name="map" />, t: 'Jornada', sub: next ? `fase ${next.id} · ★ ${stars}` : `★ ${stars}/${STAGES.length * 3}`, c: '#788C5D' },
    { href: '#/treino', icon: <Icon name="target" />, t: 'Treino do dia', sub: `${done}/${plan.missions.length} hoje`, c: '#D97757' },
    { href: '#/loja', icon: <Icon name="shop" />, t: 'Lojinha', sub: `${coinBalance(s)} moedas`, c: '#C9962B' },
    { href: '#/ranking', icon: <Icon name="trophy" />, t: 'Ranking', sub: `${s.rating} Elo`, c: '#6A9BCC' },
    { href: '#/online', icon: <Icon name="globe" />, t: 'Online', sub: liveN ? `${liveN} ${liveN === 1 ? 'pessoa online' : 'pessoas online'}` : 'jogar com amigos', c: '#8A6FB8' },
    { on: look, icon: <span class="mh-clawd"><Clawd color={s.online.color} acc={shownAcc(s.online.acc, s)} anim="shades" fit="auto" /></span>, t: 'Emotes', sub: 'e o seu Clawd', c: '#3D3D3A' },
  ];
  return (
    <div class="mh">
      <header class="mh-top">
        <button type="button" class="mh-me" onClick={look} aria-label="Seu Clawd: emotes, cor e acessório">
          <Clawd mood="idle" color={s.online.color} acc={shownAcc(s.online.acc, s)} fit="auto" />
        </button>
        <span class="mh-who">
          <b>{s.name || 'Jogador'}</b>
          <small>{rank.name} · <span class="mono">{s.rating}</span> Elo</small>
        </span>
        <CoinChip />
        <ThemeToggle />
      </header>

      <a class="mh-play" href={s.current ? '#/partida' : `#/jogar/${challenge.id}`}>
        <span class="mh-play-av"><Clawd color={foe.color} acc={foe.acc} face={foe.face} mood="happy" /></span>
        <span class="grow">
          <small>{s.current ? 'partida em andamento' : 'próximo desafio'}</small>
          <b>{s.current ? `Continuar contra ${foe.name}` : `Jogar contra ${foe.name}`}</b>
          <span class="mono">{foe.elo} Elo</span>
        </span>
        <span class="mh-play-go" aria-hidden="true"><Icon name="next" /></span>
      </a>

      <nav class="mh-tiles" aria-label="Atalhos">
        {tiles.map((x) => {
          const body = <>
            <span class="mh-ic" style={{ background: x.c }}>{x.icon}</span>
            <b>{x.t}</b>
            <small>{x.sub}</small>
          </>;
          return x.href
            ? <a key={x.t} class="mh-tile" href={x.href}>{body}</a>
            : <button key={x.t} type="button" class="mh-tile" onClick={x.on}>{body}</button>;
        })}
      </nav>

      <div class="mh-tutor"><Tutor msg={msg} /></div>

      <DailyCard />
      <JourneyBanner />
      <OnlineBanner />

      <div class="section-title"><h2>Partidas recentes</h2>{s.games.length > 0 && <a href="#/progresso/partidas" class="small">ver todas</a>}</div>
      {s.games.length === 0 ? (
        <div class="empty"><span style={{ display: 'inline-block', width: 56, height: 56 }}><Clawd mood="sleep" /></span><p style={{ marginTop: 8 }}>Nenhuma partida ainda.</p></div>
      ) : (
        <div class="list">
          {s.games.slice(0, 3).map((g) => {
            const bot = opponentOf(g);
            const won = (g.result === '1-0' && g.color === 'w') || (g.result === '0-1' && g.color === 'b');
            const res = g.result === '1/2-1/2' ? 'd' : won ? 'w' : 'l';
            return (
              <div key={g.id} class="item" onClick={() => go('analise/' + g.id)}>
                <span style={{ width: 34, height: 34 }}><Clawd color={bot.color} acc={bot.acc} face={bot.face} /></span>
                <span class="grow"><b>{bot.name}</b> <span class="muted small mono">{g.botElo}</span><br /><span class="muted small">{timeAgo(g.date)}</span></span>
                <span class={`res ${res}`}>{res === 'w' ? 'Vitória' : res === 'l' ? 'Derrota' : 'Empate'}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
