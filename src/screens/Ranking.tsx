// Ranking dos jogadores e perfil público de cada um (Elo online, Elo contra os bots, puzzles, partidas publicadas).
import { useEffect, useState } from 'preact/hooks';
import { go, Seg, Icon, Switch, toast, timeAgo } from '../ui/common';
import { Clawd } from '../ui/pixel';
import { Px } from '../ui/px';
import { cloudInfo } from '../sync/cloud';
import { useCloud } from '../ui/Account';
import { fetchFeed, type FeedItem, fetchRanking, fetchProfile, setProfile, unpublishGame, loadPublished, type RankKind, type RankRow, type PlayerProfile, type PublishedItem } from '../sync/social';
import { rankFor } from '../data/bots';
import { opponentOf, userScore } from '../chess/session';
import type { GameRecord } from '../store';

const KINDS: { v: RankKind; label: string; note: string }[] = [
  { v: 'online', label: 'Online', note: 'Elo das partidas online entre duas contas. Todo mundo começa com 1200; ganhar de quem tem Elo maior vale mais pontos.' },
  { v: 'bot', label: 'Contra bots', note: 'Elo das partidas valendo Elo contra os bots do Clawd.' },
  { v: 'puzzle', label: 'Puzzles', note: 'Rating dos puzzles (sobe quando você resolve, desce quando erra).' },
];

const lances = (n: number) => `${n} ${n === 1 ? 'lance' : 'lances'}`;
const medal = (i: number) => (i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '');

export function Ranking({ kind: k }: { kind?: string }) {
  if (k === 'partidas') return <Feed />;
  return <RankList k={k} />;
}

function RankHead({ me, feed }: { me?: string; feed?: boolean }) {
  return (
    <>
      <div class="kicker">jogadores</div>
      <div class="row wrap" style={{ justifyContent: 'space-between', gap: 12 }}>
        <h1 style={{ margin: '6px 0' }}>{feed ? 'Partidas publicadas' : 'Ranking'}</h1>
        <span class="row" style={{ gap: 8 }}>
          {feed ? <a class="btn sm" href="#/ranking"><Icon name="trophy" /> Ranking</a> : <a class="btn sm primary" href="#/ranking/partidas"><Icon name="play" /> Partidas publicadas</a>}
          {me && <a class="btn sm" href={'#/jogador/' + me}><Icon name="home" /> Meu perfil</a>}
        </span>
      </div>
    </>
  );
}

/** Mural com as partidas que os jogadores publicaram (as mais novas primeiro). */
function Feed() {
  const cloud = useCloud();
  const me = cloud.session?.username;
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [more, setMore] = useState(true);
  const [busy, setBusy] = useState(false);
  const load = async (before?: string) => {
    setBusy(true); setErr(null);
    try {
      const r = await fetchFeed(before);
      setItems((old) => (before && old ? [...old, ...r] : r));
      setMore(r.length >= 40);
    } catch (e: any) { setErr(e?.message || 'Não deu para carregar as partidas.'); }
    setBusy(false);
  };
  useEffect(() => { void load(); }, []);
  return (
    <div class="ranking">
      <RankHead me={me} feed />
      <p class="small muted" style={{ margin: '4px 0 14px', maxWidth: '62ch' }}>Partidas que os jogadores escolheram mostrar. Toque numa para rever lance a lance com o Clawd.</p>
      {err ? <div class="empty">{err} <button class="btn sm" onClick={() => load()}>Tentar de novo</button></div>
        : !items ? <div class="empty"><span class="thinking"><i /><i /><i /></span></div>
        : items.length === 0 ? <div class="empty">Ninguém publicou uma partida ainda. Abra uma sua em <a href="#/progresso/partidas">Progresso</a> e toque em Publicar!</div>
        : (
          <div class="list feed-list">
            {items.map((it) => {
              const g = it.game as GameRecord;
              let opp = { name: '?', color: '#D97757', acc: 'none' as any, elo: 0, online: false };
              try { opp = opponentOf(g); } catch { /* partida de versão antiga */ }
              const r = g.result && g.color ? resText(g.result, g.color) : 'E';
              return (
                <div class="item feed-item" key={it.id} tabIndex={0} onClick={() => go('analise/pub-' + it.id)} onKeyDown={(e) => { if (e.key === 'Enter') go('analise/pub-' + it.id); }}>
                  <a class="feed-who" href={'#/jogador/' + it.owner} onClick={(e) => e.stopPropagation()} title={'@' + it.owner}>
                    <span class="feed-av"><Clawd color={it.look?.color} acc={it.look?.acc} fit="auto" /></span>
                  </a>
                  <div class="grow" style={{ minWidth: 0 }}>
                    <b class="feed-title">{it.title || `contra ${opp.name}`}</b>
                    <div class="small muted"><a href={'#/jogador/' + it.owner} onClick={(e) => e.stopPropagation()}>{it.owner_name || '@' + it.owner}</a> contra {opp.name}{opp.elo ? ` (${opp.elo})` : ''}{opp.online ? ' · online' : ''}</div>
                    <div class="small muted">{g.reason ?? ''} · {lances(Math.ceil((it.game.plies ?? 0) / 2))} · {timeAgo(new Date(it.at).getTime())}</div>
                  </div>
                  <span class={`res ${r === 'V' ? 'w' : r === 'D' ? 'l' : 'd'}`}>{r}</span>
                </div>
              );
            })}
          </div>
        )}
      {items && more && items.length > 0 && <div style={{ textAlign: 'center', marginTop: 12 }}><button class="btn" disabled={busy} onClick={() => load(items[items.length - 1].at)}>{busy ? 'Carregando...' : 'Ver mais'}</button></div>}
    </div>
  );
}

function RankList({ k }: { k?: string }) {
  const kind: RankKind = k === 'bot' || k === 'puzzle' ? k : 'online';
  const cloud = useCloud();
  const me = cloud.session?.username;
  const [rows, setRows] = useState<RankRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setRows(null); setErr(null);
    fetchRanking(kind).then((r) => alive && setRows(r)).catch((e) => alive && setErr(e?.message || 'Não deu para carregar o ranking.'));
    return () => { alive = false; };
  }, [kind]);

  const info = KINDS.find((x) => x.v === kind)!;
  const myPos = rows && me ? rows.findIndex((r) => r.username === me) : -1;
  return (
    <div class="ranking">
      <RankHead me={me} />
      <Seg<RankKind> value={kind} onChange={(v) => go('ranking/' + v)} options={KINDS.map((x) => ({ v: x.v, label: x.label }))} />
      <p class="small muted" style={{ margin: '10px 0 14px', maxWidth: '62ch' }}>{info.note}</p>
      {!me && <p class="small" style={{ marginBottom: 12 }}>Para aparecer aqui, <a href="#/ajustes/conta">entre ou crie uma conta</a>.</p>}
      {myPos >= 10 && rows && <a class="rank-me-jump small" href={'#/jogador/' + me}>Você está em <b>#{myPos + 1}</b> com {rows[myPos].rating}</a>}
      {err ? <div class="empty">{err} <button class="btn sm" onClick={() => go('ranking/' + kind)}>Tentar de novo</button></div>
        : !rows ? <div class="empty"><span class="thinking"><i /><i /><i /></span></div>
        : rows.length === 0 ? <div class="empty">{kind === 'online' ? 'Ninguém jogou online valendo Elo ainda. Crie uma sala e chame alguém!' : 'Ninguém por aqui ainda.'}</div>
        : (
          <ol class="rank-list">
            {rows.map((r, i) => (
              <li key={r.username}>
                <a class={`rank-row${r.username === me ? ' me' : ''}`} href={'#/jogador/' + r.username}>
                  <span class={`rank-pos ${medal(i)}`}>{i + 1}</span>
                  <span class="rank-av"><Clawd color={r.look.color} acc={r.look.acc} fit="auto" /></span>
                  <span class="grow rank-name">
                    <b>{r.name || r.username}{r.username === me && <span class="chip sky">você</span>}</b>
                    <small class="muted">@{r.username}{kind !== 'puzzle' && <> · {r.w}V {r.d}E {r.l}D</>}{kind === 'bot' && <> · {rankFor(r.rating).name}</>}</small>
                  </span>
                  <b class="rank-elo mono">{r.rating}</b>
                </a>
              </li>
            ))}
          </ol>
        )}
    </div>
  );
}

function Wdl({ w, d, l }: { w: number; d: number; l: number }) {
  const n = w + d + l;
  if (!n) return <div class="small muted">nenhuma partida ainda</div>;
  const pct = (x: number) => `${(x / n) * 100}%`;
  return (
    <div class="pwdl">
      <div class="pwdl-bar" role="img" aria-label={`${w} vitórias, ${d} empates, ${l} derrotas`}>
        <i class="w" style={{ width: pct(w) }} /><i class="d" style={{ width: pct(d) }} /><i class="l" style={{ width: pct(l) }} />
      </div>
      <div class="pwdl-txt small"><span><b>{w}</b> {w === 1 ? 'vitória' : 'vitórias'}</span><span><b>{d}</b> {d === 1 ? 'empate' : 'empates'}</span><span><b>{l}</b> {l === 1 ? 'derrota' : 'derrotas'}</span></div>
    </div>
  );
}

const resText = (r: string, color: 'w' | 'b') => { const sc = userScore(r as any, color); return sc === 1 ? 'V' : sc === 0 ? 'D' : 'E'; };

export function PlayerScreen({ uname }: { uname?: string }) {
  const cloud = useCloud();
  const [p, setP] = useState<PlayerProfile | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setErr(null);
    if (!uname) { setP(null); return; }
    fetchProfile(uname).then((x) => { if (!alive) return; setP(x); setBio(x?.bio ?? ''); }).catch((e) => alive && setErr(e?.message || 'Não deu para carregar o perfil.'));
    return () => { alive = false; };
  }, [uname, tick, cloud.session?.username]);

  if (err) return <div class="empty" style={{ marginTop: 40 }}>{err} <button class="btn sm" onClick={() => setTick((x) => x + 1)}>Tentar de novo</button></div>;
  if (p === undefined) return <div class="empty" style={{ marginTop: 40 }}><span class="thinking"><i /><i /><i /></span></div>;
  if (!p) return <div class="empty" style={{ marginTop: 40 }}>Jogador não encontrado (ou escondeu o perfil). <a href="#/ranking">Ver o ranking</a></div>;

  const since = new Date(p.joined).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const saveBio = async () => {
    setSaving(true);
    try { await setProfile(null, bio); toast('Perfil salvo.'); setTick((x) => x + 1); } catch (e: any) { toast(e?.message || 'Não deu para salvar.'); }
    setSaving(false);
  };
  const toggleHidden = async (show: boolean) => {
    try { await setProfile(!show, null); toast(show ? 'Você aparece no ranking.' : 'Perfil escondido: você saiu do ranking.'); setTick((x) => x + 1); } catch (e: any) { toast(e?.message || 'Não deu para salvar.'); }
  };
  const unpublish = async (it: PublishedItem) => {
    const local = (it.game as any).id as string | undefined;
    try {
      await loadPublished();
      if (local) await unpublishGame(local);
      toast('Partida tirada do perfil.'); setTick((x) => x + 1);
    } catch (e: any) { toast(e?.message || 'Não deu para tirar.'); }
  };

  return (
    <div class="player">
      <div class="kicker"><a href="#/ranking">ranking</a> · perfil</div>
      <div class="card player-head">
        <span class="player-av"><Clawd color={p.look.color} acc={p.look.acc} mood="happy" fit="auto" /></span>
        <div class="grow">
          <h1 style={{ margin: 0 }}>{p.name || p.username}</h1>
          <div class="muted">@{p.username} · joga desde {since}{p.me ? '' : ` · visto ${timeAgo(new Date(p.seen).getTime())}`}</div>
          {p.bio && !p.me && <p style={{ margin: '10px 0 0' }}>{p.bio}</p>}
          {p.hidden && <p class="small" style={{ color: 'var(--red)', margin: '8px 0 0' }}>Seu perfil está escondido: só você vê esta página.</p>}
        </div>
        {!p.me && cloudInfo().session && <a class="btn primary" href={'#/mensagens/' + p.username}><Px n="chat" /> Mensagem</a>}
      </div>

      <div class="player-stats">
        <div class="card stat-card">
          <div class="kicker">elo online</div>
          <div class="stat-big mono">{p.online.rating}</div>
          <div class="small muted">{p.online.rank ? `#${p.online.rank} no ranking · ` : ''}pico {p.online.peak}</div>
          <Wdl w={p.online.w} d={p.online.d} l={p.online.l} />
        </div>
        <div class="card stat-card">
          <div class="kicker">elo contra os bots</div>
          <div class="stat-big mono">{p.bot.rating ?? '—'}</div>
          <div class="small muted">{p.bot.rating ? rankFor(p.bot.rating).name : 'ainda não jogou'}</div>
          <Wdl w={p.bot.w} d={p.bot.d} l={p.bot.l} />
        </div>
        <div class="card stat-card">
          <div class="kicker">puzzles</div>
          <div class="stat-big mono">{p.puzzle ?? '—'}</div>
          <div class="small muted">rating de puzzles</div>
        </div>
      </div>

      {p.me && (
        <div class="card">
          <h3>Seu perfil</h3>
          <div class="settings-row">
            <div class="lbl"><b>Aparecer no ranking</b><small>desligado, ninguém vê o seu perfil nem as suas partidas publicadas na lista</small></div>
            <Switch on={!p.hidden} onChange={toggleHidden} />
          </div>
          <label class="small muted" for="bio" style={{ display: 'block', margin: '10px 0 6px' }}>Uma frase sobre você ({160 - bio.length})</label>
          <div class="row">
            <input id="bio" class="grow" type="text" maxLength={160} value={bio} placeholder="ex.: fã do gambito da dama" onInput={(e) => setBio((e.target as HTMLInputElement).value)} />
            <button class="btn sm primary" disabled={saving || bio === p.bio} onClick={saveBio}>Salvar</button>
          </div>
          <p class="small muted" style={{ marginTop: 10 }}>Para mostrar uma partida aqui, abra ela em <a href="#/progresso/partidas">Progresso</a> e toque em <Icon name="globe" class="icon inline" /> <b>Publicar</b>.</p>
        </div>
      )}

      <div class="card">
        <h3>Partidas publicadas</h3>
        {p.published.length === 0 ? <p class="small muted">{p.me ? 'Você ainda não publicou nenhuma partida.' : 'Nenhuma partida publicada ainda.'}</p> : (
          <div class="list">
            {p.published.map((it) => {
              const g = it.game as GameRecord;
              let opp = { name: '?', color: '#D97757', acc: 'none' as any, elo: 0, online: false };
              try { opp = opponentOf(g); } catch { /* partida de versão antiga */ }
              const r = g.result && g.color ? resText(g.result, g.color) : 'E';
              return (
                <div class="item" key={it.id} tabIndex={0} onClick={() => go('analise/pub-' + it.id)} onKeyDown={(e) => { if (e.key === 'Enter') go('analise/pub-' + it.id); }}>
                  <span class={`res ${r === 'V' ? 'w' : r === 'D' ? 'l' : 'd'}`}>{r}</span>
                  <span style={{ width: 34, height: 34, flex: 'none' }}><Clawd color={opp.color} acc={opp.acc} /></span>
                  <div class="grow">
                    <b>{it.title || `contra ${opp.name}`}</b>
                    <div class="small muted">contra {opp.name}{opp.elo ? ` (${opp.elo})` : ''}{opp.online ? ' · online' : ''} · {g.reason ?? ''} · {lances(Math.ceil((it.game.plies ?? 0) / 2))} · {timeAgo(new Date(it.at).getTime())}</div>
                  </div>
                  {p.me && <button class="btn icon ghost" aria-label="Tirar do perfil" title="Tirar do perfil" onClick={(e) => { e.stopPropagation(); void unpublish(it); }}><Icon name="x" /></button>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div class="card">
        <h3>Últimas partidas online valendo Elo</h3>
        {p.recent.length === 0 ? <p class="small muted">Nenhuma ainda.</p> : (
          <div class="list">
            {p.recent.map((g, i) => {
              const r = resText(g.result, g.color);
              const d = g.after != null && g.before != null ? g.after - g.before : null;
              return (
                <div class="item static" key={i} onClick={() => g.opp && go('jogador/' + g.opp)}>
                  <span class={`res ${g.status === 'disputed' ? 'd' : r === 'V' ? 'w' : r === 'D' ? 'l' : 'd'}`}>{g.status === 'disputed' ? '?' : r}</span>
                  <div class="grow">
                    <b>contra {g.opp ? '@' + g.opp : 'conta apagada'}</b>
                    <div class="small muted">{g.color === 'w' ? 'brancas' : 'pretas'} · {g.status === 'disputed' ? 'resultados diferentes, não contou' : g.reason} · {lances(Math.ceil(g.plies / 2))} · {timeAgo(new Date(g.at).getTime())}</div>
                  </div>
                  {d != null && <span class="mono small" style={{ color: d > 0 ? 'var(--olive)' : d < 0 ? 'var(--red)' : 'var(--muted)' }}>{d > 0 ? '+' : ''}{d}</span>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
