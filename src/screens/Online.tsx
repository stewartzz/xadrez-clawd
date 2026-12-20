import { Fragment } from 'preact';
import { Px } from '../ui/px';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import { useStore, update, getState } from '../store';
import type { Accessory } from '../data/bots';
import { Board, DrawTools } from '../ui/Board';
import { Tutor, appendMsg, type TutorMsg } from '../ui/Tutor';
import { Clawd } from '../ui/pixel';
import { useIdle, useGreeting } from '../ui/presence';
import { SKINS2 } from '../ui/skins2';
import { SHOP_SKINS } from '../ui/skins-shop';
import { ITEM } from '../data/shop';
import { UNLOCKS, RARITY, isUnlocked, reqText, shownAcc } from '../data/unlocks';
import { Captured, Icon, Modal, MoveList, Seg, Switch, go, fmtClock, toast, useInterval, timeAgo } from '../ui/common';
import { capturedPieces, moveText, playUci } from '../chess/util';
import { userScore, recordOnlineGame, type Result } from '../chess/session';
import { moveSound, sfx, emoteSound, skinSound, skinHasSound } from '../ui/sound';
import { EmoteWheel, EMOTE_MS, useEmote } from '../ui/EmoteWheel';
import type { ClawdAnim } from '../ui/pixel';
import { Voice } from '../online/voice';
import { VoiceBar, voiceVolume } from '../ui/VoiceBar';
import { endVisuals, resultDelay, ResultCard } from '../ui/EndGame';
import { Room, takeRoom, parseCode, showCode, brokerFor, REACTIONS, CHAT_MAX, cleanChat, type ChatLine, type RoomSnap, type RoomEvent, type Player, type TC, type LobbyEntry } from '../online/room';
import { LobbyWatch } from '../online/lobby';
import { acctTag, cloudInfo } from '../sync/cloud';
import { onlineRatingCached, reportOnline, reportStart, useMyOnline } from '../sync/social';
import { OnlineNow } from '../ui/OnlineNow';
import { TimePicker } from '../ui/TimePicker';
import { clockLabel, clockExplain, clockToTc, tcToClock } from '../data/clocks';
import { myPlayer } from '../online/me';
import { cancelInviteForRoom } from '../social/inbox';
import { shareText, copyText, siteLink } from '../native';

// ---------------------------------------------------------------- perfil e opções

export const LOOK_COLORS = ['#D97757', '#E8B04B', '#788C5D', '#6A9BCC', '#9B7EC8', '#D46A8A', '#4FA3A0', '#8C8A80'];
export const LOOK_ACCS: Accessory[] = ['none', 'sprout', 'bow', 'cap', 'glasses', 'headband', 'beret', 'hat', 'tophat', 'crown', 'mustache', 'gentleman', 'sunglasses', 'bowtie', 'santa', 'wizard', 'grad', 'headphones', 'pirate', 'viking', 'chef'];

/** "10+5" → relógio da sala (em ms); "none" → sem relógio. */
const tcOf = (v: string): TC | null => clockToTc(v);
export const tcLabel = (tc: TC | null) => (tc ? clockLabel(Math.round(tc.base / 60000), Math.round(tc.inc / 1000)) : 'sem relógio');

export { myPlayer };

/** Abas no topo de "Jogar": bots ou online. */
export function PlayTabs({ active }: { active: 'bots' | 'online' | 'jornada' }) {
  return (
    <div class="play-tabs" role="tablist">
      <a role="tab" aria-selected={active === 'bots'} class={active === 'bots' ? 'on' : ''} href="#/jogar"><Icon name="play" /> Contra bots</a>
      <a role="tab" aria-selected={active === 'jornada'} class={active === 'jornada' ? 'on' : ''} href="#/jornada"><Icon name="map" /> Jornada</a>
      <a role="tab" aria-selected={active === 'online'} class={active === 'online' ? 'on' : ''} href="#/online"><Icon name="globe" /> Online</a>
    </div>
  );
}

export function LookPicker({ label = 'Seu nome na partida' }: { label?: string } = {}) {
  const s = useStore();
  const o = s.online;
  return (
    <div class="card look-card">
      <button type="button" class="look-preview" onClick={() => skinSound(shownAcc(o.acc, s))} aria-label="Seu Clawd" tabIndex={skinHasSound(shownAcc(o.acc, s)) ? 0 : -1}><Clawd color={o.color} acc={shownAcc(o.acc, s)} mood="happy" fit="auto" /></button>
      <div class="grow" style={{ minWidth: 0 }}>
        <label class="small muted" for="on-name">{label}</label>
        <input id="on-name" type="text" maxLength={24} value={s.name} placeholder="Jogador" onInput={(e) => { const v = (e.target as HTMLInputElement).value; update((st) => { st.name = v; }); }} />
        <div class="small muted" style={{ margin: '10px 0 6px' }}>Seu Clawd (é assim que o adversário te vê)</div>
        <div class="swatches">
          {LOOK_COLORS.map((c) => <button key={c} class={`swatch${o.color === c ? ' on' : ''}`} style={{ background: c }} aria-label={`cor ${c}`} onClick={() => update((st) => { st.online.color = c; })} />)}
        </div>
        <div class="acc-row">
          {LOOK_ACCS.map((a) => {
            const it = ITEM[`skin:${a}`], got = isUnlocked(a, s);
            return (
              <button key={a} class={`acc-btn${got ? '' : ' locked'}${o.acc === a ? ' on' : ''}`} style={it ? { '--rar': RARITY[it.r].color } : undefined}
                title={got ? undefined : `${it?.n} · ${it?.price} moedas na lojinha`} aria-label={a === 'none' ? 'sem acessório' : got ? a : `${it?.n ?? a}, na lojinha`}
                onClick={() => (got ? (update((st) => { st.online.acc = a; }), skinSound(a)) : go('loja/skin'))}>
                <Clawd color={o.color} acc={a} />
                {!got && <i class="lock-ico" aria-hidden="true" />}
                {skinHasSound(a) && <i class="snd-ico" aria-hidden="true">♪</i>}
              </button>
            );
          })}
        </div>
        <div class="skin-group">Coleção nova · {SKINS2.filter((k) => isUnlocked(k.id, s)).length}/{SKINS2.length}</div>
        <div class="acc-row">
          {SKINS2.map((k) => {
            const u = UNLOCKS[k.id], got = isUnlocked(k.id, s);
            return (
              <button key={k.id} class={`acc-btn rar${got ? '' : ' locked'}${o.acc === k.id ? ' on' : ''}`} style={{ '--rar': RARITY[u?.r ?? 'comum'].color }}
                title={got ? k.n : `${k.n} · bloqueada: ${u ? reqText(u) : ''}`} aria-label={got ? k.n : `${k.n}, bloqueada`}
                onClick={() => (got ? (update((st) => { st.online.acc = k.id; }), skinSound(k.id)) : toast(`${k.n} está bloqueada: ${u ? reqText(u) : 'ainda não liberou'}`))}>
                <Clawd color={o.color} acc={k.id} fit />
                {!got && <i class="lock-ico" aria-hidden="true" />}
                {skinHasSound(k.id) && <i class="snd-ico" aria-hidden="true">♪</i>}
              </button>
            );
          })}
        </div>
        <div class="skin-group">Da lojinha · {SHOP_SKINS.filter((k) => isUnlocked(k.id, s)).length}/{SHOP_SKINS.length} · <a href="#/loja/skin">ver loja</a></div>
        <div class="acc-row">
          {SHOP_SKINS.map((k) => {
            const it = ITEM[`skin:${k.id}`], got = isUnlocked(k.id, s);
            return (
              <button key={k.id} class={`acc-btn rar${got ? '' : ' locked'}${o.acc === k.id ? ' on' : ''}`} style={{ '--rar': RARITY[it?.r ?? 'comum'].color }}
                title={got ? k.n : `${k.n} · ${it?.price} moedas na lojinha`} aria-label={got ? k.n : `${k.n}, na lojinha`}
                onClick={() => (got ? (update((st) => { st.online.acc = k.id; }), skinSound(k.id)) : go('loja/skin'))}>
                <Clawd color={o.color} acc={k.id} fit />
                {!got && <i class="lock-ico" aria-hidden="true" />}
                {skinHasSound(k.id) && <i class="snd-ico" aria-hidden="true">♪</i>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CodeTiles({ code }: { code: string }) {
  return (
    <div class="code-tiles" aria-label={`código ${showCode(code)}`}>
      {[...code].map((ch, i) => <Fragment key={i}>{i === 3 && <i class="dash">-</i>}<span style={{ animationDelay: `${i * 60}ms` }}>{ch}</span></Fragment>)}
    </div>
  );
}

async function invite(code: string) {
  const link = siteLink('online/' + code);
  const r = await shareText('Xadrez com o Clawd', `Bora jogar xadrez? ♟️ Entra na minha sala no Xadrez com o Clawd (código ${showCode(code)}):`, link);
  if (r === 'copied') toast('Convite copiado! Cole no WhatsApp ou onde quiser.');
  else if (r === 'failed') toast('Não consegui compartilhar. O código é ' + showCode(code));
}

// ---------------------------------------------------------------- tela inicial do online

export function OnlineHome() {
  const s = useStore();
  const o = s.online;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [lobby, setLobby] = useState<LobbyEntry[]>([]);
  const myOr = useMyOnline();
  const [servers, setServers] = useState(-1);
  const [, setTick] = useState(0);

  useEffect(() => {
    const w = new LobbyWatch((l, n) => { setLobby(l); setServers(n); });
    const t = setInterval(() => setTick((x) => x + 1), 10000);
    return () => { w.close(); clearInterval(t); };
  }, []);

  async function create() {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      const tc = tcOf(o.tc);
      const room = await Room.create(myPlayer(), { tc, color: o.side, listed: !o.private }, () => { /* a tela da sala assume */ });
      update((st) => { st.online.room = room.code; });
      go('online/' + room.code);
    } catch {
      setErr('Não consegui conectar a nenhum servidor. Confira a internet e tente de novo.');
      setBusy(false);
    }
  }
  function join(input?: string) {
    const k = parseCode(input ?? code);
    if (!k) { setErr('Código inválido: são 6 letras e números, como K7Q-X2M.'); return; }
    go('online/' + k);
  }
  // todas as salas da lista; as suas (deste aparelho ou da sua conta) viram "Voltar"
  const acct = acctTag();
  const mineIn = (e: LobbyEntry) => [e.host, ...(e.players ?? [])].some((p) => p.id === o.id || (!!acct && p.acct === acct));
  const others = lobby;

  return (
    <div class="online">
      <PlayTabs active="online" />
      <div class="kicker" style={{ marginTop: 18 }}>jogar · online</div>
      <h1 style={{ margin: '6px 0 6px' }}>Jogue com um amigo</h1>
      <p class="muted" style={{ maxWidth: '62ch' }}>Crie uma sala e mande o link (ou o código de 6 letras). Funciona entre o APK, o PC e o navegador do celular, sem conta e sem cadastro.</p>
      <div class="row wrap online-elo">
        {cloudInfo().session
          ? <span class="chip sky mono" title="Sobe e desce só em partidas entre duas contas">Elo online {myOr ?? '…'}</span>
          : <span class="small muted">Com conta, as partidas contra outras contas valem <b>Elo online</b> e entram no ranking.</span>}
        <a class="btn sm" href="#/ranking"><Icon name="trophy" /> Ranking</a>
      </div>

      {o.room && (
        <div class="card row wrap" style={{ marginTop: 16, borderColor: 'var(--clay)' }}>
          <span style={{ width: 40, height: 40 }}><Clawd color={o.color} acc={o.acc} mood="think" fit="auto" /></span>
          <span class="grow">Você está na sala <b class="mono">{showCode(o.room)}</b>.</span>
          <button class="btn primary" onClick={() => go('online/' + o.room)}>Voltar para a sala</button>
          <button class="btn ghost" onClick={() => update((st) => { st.online.room = null; })}>Esquecer</button>
        </div>
      )}

      <div class="online-grid">
        <div class="col">
          <LookPicker />
          <div class="card">
            <h3>Entrar numa sala</h3>
            <p class="small muted" style={{ margin: '4px 0 10px' }}>Digite o código que seu amigo mandou (ou cole o link).</p>
            <div class="row">
              <input class="code-input mono" type="text" value={code} maxLength={80} placeholder="K7Q-X2M" autoCapitalize="characters" autoComplete="off" spellcheck={false}
                onInput={(e) => setCode((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && join()} />
              <button class="btn primary" onClick={() => join()}>Entrar</button>
            </div>
          </div>
        </div>

        <div class="col">
          <div class="card"><OnlineNow signIn /></div>
          <div class="card">
            <h3>Criar sala</h3>
            <div class="small muted" style={{ margin: '12px 0 6px' }}>Relógio</div>
            <TimePicker value={o.tc} onChange={(v) => update((st) => { st.online.tc = v; })} />
            <div class="small muted" style={{ margin: '14px 0 6px' }}>Você joga de</div>
            <Seg value={o.side} onChange={(v) => update((st) => { st.online.side = v; })} options={[{ v: 'w', label: '♔ Brancas' }, { v: 'r', label: 'Aleatório' }, { v: 'b', label: '♚ Pretas' }]} />
            <div class="row" style={{ marginTop: 14, gap: 12 }}>
              <Switch on={!!o.private} onChange={(v) => update((st) => { st.online.private = v; })} />
              <span class="small"><b>Sala privada</b> <span class="muted">(não aparece na lista: só entra quem tiver o código)</span></span>
            </div>
            <button class="btn primary lg block" style={{ marginTop: 18 }} onClick={create} disabled={busy}>{busy ? 'Conectando…' : 'Criar sala'}</button>
            {err && <p class="small" style={{ color: 'var(--red)', marginTop: 10 }}>{err}</p>}
          </div>

          <div class="card">
            <div class="row" style={{ justifyContent: 'space-between' }}>
              <h3>Salas</h3>
              <span class={`live-dot${servers > 0 ? ' on' : ''}`}>{servers < 0 ? 'conectando' : servers > 0 ? 'ao vivo' : 'sem conexão'}</span>
            </div>
            {others.length === 0 ? (
              <p class="small muted" style={{ marginTop: 8 }}>Nenhuma sala agora. Crie uma: ela aparece aqui para todo mundo (a não ser que seja privada).</p>
            ) : (
              <div class="list lobby-list" style={{ marginTop: 10 }}>
                {others.map((e) => {
                  const full = (e.players?.length ?? 1) >= 2;
                  const mine = mineIn(e);
                  const who = full ? e.players! : [e.host];
                  return (
                    <div class="item" key={e.code}>
                      <span class="lobby-avs">{who.map((p) => <span key={p.id}><Clawd color={p.look.color} acc={p.look.acc} fit="auto" /></span>)}</span>
                      <span class="grow" style={{ minWidth: 0 }}>
                        {full ? <><b>{e.players![0].name}</b> <span class="muted small">x</span> <b>{e.players![1].name}</b></> : <><b>{e.host.name}</b> <span class="muted small mono">{e.host.or ?? e.host.rating}</span></>}<br />
                        <span class="small muted">{tcLabel(e.tc)} · {full ? 'jogando agora' : `esperando · você de ${e.color === 'w' ? 'brancas' : e.color === 'b' ? 'pretas' : 'cor aleatória'}`} · <span class="mono">{showCode(e.code)}</span></span>
                      </span>
                      <button class={`btn sm${mine || !full ? ' primary' : ''}`} onClick={() => join(e.code)}>{mine ? 'Voltar' : full ? <><Px n="eye" />Assistir</> : 'Entrar'}</button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      <p class="small muted" style={{ marginTop: 18, maxWidth: '70ch' }}>
        Como funciona: as salas passam por servidores públicos gratuitos (MQTT), sem guardar nada seu além dos lances. Partidas online não mudam seu Elo dos bots, mas ficam no histórico para você analisar com o Clawd.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- a sala

export function OnlineRoomScreen({ code }: { code: string }) {
  const k = parseCode(code);
  if (!k) {
    return (
      <div class="empty" style={{ marginTop: 40 }}>
        <span style={{ display: 'inline-block', width: 72, height: 72 }}><Clawd mood="think" /></span>
        <p style={{ margin: '10px 0 14px' }}>Esse código de sala não parece certo.</p>
        <button class="btn primary" onClick={() => go('online')}>Voltar</button>
      </div>
    );
  }
  return <RoomView key={k} code={k} />;
}

type Listener = (e: RoomEvent) => void;

function RoomView({ code }: { code: string }) {
  const [snap, setSnap] = useState<RoomSnap | null>(null);
  const roomRef = useRef<Room | null>(null);
  const evRef = useRef<Listener | null>(null);

  useEffect(() => {
    const onEvent = (e: RoomEvent) => evRef.current?.(e);
    const r = takeRoom(code) ?? Room.open(code, myPlayer(), setSnap, onEvent);
    r.listen(setSnap, onEvent);
    roomRef.current = r;
    update((st) => { st.online.room = code; });
    return () => { r.dispose(); };
  }, [code]);

  // sala que não existe mais: esquece
  useEffect(() => {
    if (snap && (snap.phase === 'notfound' || snap.phase === 'closed')) update((st) => { if (st.online.room === code) st.online.room = null; });
  }, [snap?.phase]);

  const room = roomRef.current;
  if (!snap || !room) return <Connecting code={code} />;
  const leave = () => { cancelInviteForRoom(code); room.leave(); update((st) => { st.online.room = null; }); go('online'); };

  switch (snap.phase) {
    case 'connecting':
      return <Connecting code={code} broker={snap.broker.name} />;
    case 'error':
      return (
        <Notice mood="sad" title="Sem conexão com o servidor" text={`Não consegui falar com o servidor ${snap.broker.name} (${snap.error ?? 'erro'}). Vou continuar tentando sozinho.`}>
          <button class="btn primary" onClick={() => room.retryNow()}>Tentar agora</button>
          <button class="btn ghost" onClick={() => go('online')}>Voltar</button>
        </Notice>
      );
    case 'notfound':
      return (
        <Notice mood="think" title={`Não achei a sala ${showCode(code)}`} text="Confira o código com quem te convidou. Salas são criadas na hora, pelo botão Criar sala.">
          <button class="btn primary" onClick={() => go('online')}>Voltar</button>
        </Notice>
      );
    case 'closed':
      return (
        <Notice mood="sleep" title="Sala encerrada" text="Quem criou essa sala já fechou. Que tal criar uma nova?">
          <button class="btn primary" onClick={() => go('online')}>Jogar online</button>
        </Notice>
      );
    case 'joining':
      return (
        <Notice mood="think" title={`Entrando na sala de ${snap.meta?.host.name ?? '…'}`} text={snap.oppOnline ? 'Só um instante…' : `${snap.meta?.host.name ?? 'O anfitrião'} parece estar com o app fechado. Assim que abrir, a partida começa.`}>
          <button class="btn ghost" onClick={() => go('online')}>Voltar</button>
        </Notice>
      );
    case 'waiting':
      return <Waiting snap={snap} room={room} onCancel={leave} />;
    default:
      return <OnlineGameWrap snap={snap} room={room} evRef={evRef} onLeave={leave} />;
  }
}

/** Canto da tela: o Clawd e o nome de quem está assistindo (quem chega aparece com um "pulo"). */
function Watchers({ list, meId }: { list: Player[]; meId: string }) {
  const [open, setOpen] = useState(true);
  const seen = useRef(new Set<string>());
  const fresh = new Set(list.filter((p) => !seen.current.has(p.id)).map((p) => p.id));
  useEffect(() => { for (const p of list) seen.current.add(p.id); });
  // alguém novo chegou: abre de novo para todo mundo ver quem é
  const ids = list.map((p) => p.id).join();
  useEffect(() => { if (fresh.size && !fresh.has(meId)) setOpen(true); }, [ids]);
  // no celular o canto cobre parte da tela: mostra quem chegou e recolhe sozinho depois de uns segundos
  useEffect(() => {
    if (!open || !matchMedia('(max-width: 860px)').matches) return;
    const t = setTimeout(() => setOpen(false), 7000);
    return () => clearTimeout(t);
  }, [open, ids]);
  if (!list.length) return null;
  const shown = list.slice(0, 5);
  const more = list.length - shown.length;
  return (
    <aside class={`watchers${open ? ' open' : ''}`} aria-label={`${list.length} ${list.length === 1 ? 'pessoa assistindo' : 'pessoas assistindo'}`}>
      <button class="watchers-head" onClick={() => setOpen(!open)} title={open ? 'Esconder' : 'Ver quem está assistindo'} aria-expanded={open}>
        <Px n="eye" /> {list.length} assistindo
        <span class="watchers-tog" aria-hidden="true">{open ? '–' : '+'}</span>
      </button>
      {open && (
        <div class="watchers-list">
          {shown.map((p, i) => (
            <div key={p.id} class={`watcher${fresh.has(p.id) ? ' pop' : ''}`} style={{ '--i': i } as any} title={p.id === meId ? 'você está assistindo' : `${p.name} está assistindo`}>
              <span class="watcher-av"><Clawd color={p.look.color} acc={p.look.acc} mood="think" fit="auto" /></span>
              <span class="watcher-name">{p.id === meId ? 'você' : p.name}</span>
            </div>
          ))}
          {more > 0 && <div class="watcher more"><span class="watcher-av more">+{more}</span><span class="watcher-name">outros</span></div>}
        </div>
      )}
    </aside>
  );
}

function Connecting({ code, broker }: { code: string; broker?: string }) {
  return (
    <Notice mood="think" title={`Conectando à sala ${showCode(code)}…`} text={`servidor: ${broker ?? brokerFor(code).name}`}>
      <span class="thinking big"><i /><i /><i /></span>
    </Notice>
  );
}

function Notice({ mood, title, text, children }: { mood: any; title: string; text: string; children?: any }) {
  return (
    <div class="online-notice fade-in">
      <span class="notice-av"><Clawd mood={mood} /></span>
      <h2>{title}</h2>
      <p class="muted">{text}</p>
      <div class="row wrap" style={{ justifyContent: 'center', gap: 8, marginTop: 14 }}>{children}</div>
    </div>
  );
}

function Waiting({ snap, room, onCancel }: { snap: RoomSnap; room: Room; onCancel: () => void }) {
  const m = snap.meta!;
  const link = siteLink('online/' + snap.code);
  const msg: TutorMsg = {
    file: 'sala.ts', mood: 'happy',
    lines: [
      '> sala criada!',
      `// mande o link ou o código *${showCode(snap.code)}*.`,
      '// quando seu amigo entrar, a partida começa sozinha.',
      m.listed ? '// ela também aparece na lista de *Salas* do online.' : '~// sala privada: só entra quem tiver o código.~',
    ],
  };
  return (
    <div class="online waiting fade-in">
      <div class="kicker">sala {showCode(snap.code)} · {tcLabel(m.tc)}</div>
      <h1 style={{ margin: '6px 0 14px' }}>Esperando o adversário<span class="dots"><i>.</i><i>.</i><i>.</i></span></h1>
      <div class="waiting-grid">
        <div class="card center code-card">
          <div class="small muted">código da sala</div>
          <CodeTiles code={snap.code} />
          <div class="grid c2" style={{ marginTop: 16 }}>
            <button class="btn primary" onClick={() => invite(snap.code)}>Convidar amigo</button>
            <button class="btn" onClick={async () => toast((await copyText(link)) ? 'Link copiado!' : link)}>Copiar link</button>
          </div>
          <p class="small muted" style={{ marginTop: 12, wordBreak: 'break-all' }}>{link}</p>
          <p class="small muted">Você joga de {m.colorChoice === 'r' ? 'cor sorteada' : m.hostColor === 'w' ? 'brancas' : 'pretas'} · <span class={`conn ${snap.conn}`}>{snap.conn === 'online' ? 'conectado' : 'reconectando…'}</span></p>
        </div>
        <div>
          <Tutor msg={msg} color={m.host.look.color} acc={m.host.look.acc} />
          {snap.owner && <RoomRules snap={snap} room={room} />}
          <button class="btn ghost" style={{ marginTop: 14 }} onClick={onCancel}>Cancelar sala</button>
        </div>
      </div>
    </div>
  );
}

/** Dono, esperando o adversário: muda o relógio e a cor (vale para quem entrar e para a lista de salas). */
function RoomRules({ snap, room }: { snap: RoomSnap; room: Room }) {
  const m = snap.meta!;
  const set = (tc: TC | null, color: 'w' | 'b' | 'r') => {
    if (!room.setOptions(tc, color)) { toast('Alguém já entrou: mude no fim da partida.'); return; }
    // vira o padrão das próximas salas também
    update((st) => { st.online.tc = tcToClock(tc); st.online.side = color; });
  };
  return (
    <div class="card room-rules">
      <b>Regras da partida</b>
      <p class="small muted" style={{ margin: '2px 0 10px' }}>Você é o dono da sala: dá para mudar até seu amigo entrar.</p>
      <div class="small muted" style={{ margin: '4px 0 6px' }}>Relógio</div>
      <TimePicker value={tcToClock(m.tc)} onChange={(v) => set(tcOf(v), m.colorChoice)} />
      <div class="small muted" style={{ margin: '12px 0 6px' }}>Você joga de</div>
      <Seg value={m.colorChoice} onChange={(v) => set(m.tc, v as 'w' | 'b' | 'r')} options={[{ v: 'w', label: '♔ Brancas' }, { v: 'r', label: 'Aleatório' }, { v: 'b', label: '♚ Pretas' }]} />
    </div>
  );
}

// ---------------------------------------------------------------- a partida online

function OnlineGameWrap({ snap, room, evRef, onLeave }: { snap: RoomSnap; room: Room; evRef: { current: Listener | null }; onLeave: () => void }) {
  // a voz continua ligada entre as revanches; sai da sala, desliga
  const [voice] = useState(() => new Voice(room, voiceVolume()));
  useEffect(() => () => voice.dispose(), [voice]);
  // saiu do lugar de jogador (o dono trocou): desliga a voz
  const seated = snap.role === 'host' || snap.role === 'guest';
  useEffect(() => { if (!seated) voice.leave(); }, [seated]);
  // o dono mudou o relógio: avisa quem não é o dono
  const tcNow = tcToClock(snap.meta?.tc ?? null);
  const tcWas = useRef(tcNow);
  useEffect(() => {
    if (tcNow === tcWas.current) return;
    tcWas.current = tcNow;
    if (!snap.owner) toast(`O dono da sala mudou o relógio: ${tcLabel(snap.meta?.tc ?? null)}`);
  }, [tcNow]);
  // cada partida (revanche) recomeça o estado da tela
  return <OnlineGame key={snap.game?.g ?? 0} snap={snap} room={room} evRef={evRef} onLeave={onLeave} voice={voice} />;
}

function OnlineGame({ snap, room, evRef, onLeave, voice }: { snap: RoomSnap; room: Room; evRef: { current: Listener | null }; onLeave: () => void; voice: Voice }) {
  const game = snap.game!;
  const meta = snap.meta!;
  const player = snap.role === 'host' || snap.role === 'guest';
  const myColor = snap.myColor ?? 'w';
  const opp = snap.opp;
  const [orientation, setOrientation] = useState<'w' | 'b'>(myColor);
  const [view, setView] = useState<number | null>(null);
  const [msg, setMsg] = useState<TutorMsg | null>(null);
  const [resultOpen, setResultOpen] = useState(true);
  const [confirmResign, setConfirmResign] = useState(false);
  const [, force] = useState(0);
  const msgRef = useRef<TutorMsg | null>(null);
  const seenMoves = useRef(-1);
  const seenChat = useRef(snap.chat.length ? snap.chat[snap.chat.length - 1].n : 0);
  const offlineSince = useRef<number | null>(null);
  const recorded = useRef(false);
  const s = getState();

  const say = (m: TutorMsg, opts: { reset?: boolean } = {}) => {
    const next = opts.reset ? m : appendMsg(msgRef.current, m);
    msgRef.current = next;
    setMsg(next);
  };
  const nameOf = (id: string) => (id === snap.me.id ? 'você' : id === meta.host.id ? meta.host.name : meta.guest?.id === id ? meta.guest.name : 'alguém');
  const sideName = (c: 'w' | 'b') => (c === 'w' ? snap.white?.name : snap.black?.name) ?? (c === 'w' ? 'brancas' : 'pretas');

  // eventos da sala (alguém saiu, recusou o empate...)
  // roleta do adversário (o que ele escolheu aparece no Clawd dele)
  const [oppEmo, setOppEmo] = useState<{ id: string; a: ClawdAnim } | null>(null);
  const oppEmoT = useRef<number>();
  useEffect(() => () => clearTimeout(oppEmoT.current), []);
  evRef.current = (e) => {
    if (e.k === 'declined') { toast(`${opp?.name ?? 'O adversário'} recusou o empate.`); say({ file: 'online.ts', mood: 'idle', lines: [`> ${opp?.name}: "não, vamos jogar!"`], quiet: true }); }
    else if (e.k === 'left' && e.id === opp?.id) say({ file: 'online.ts', mood: 'sad', lines: [`! ${opp.name} saiu da sala.`] });
    else if (e.k === 'watch') say({ file: 'online.ts', mood: 'happy', lines: [`> ${e.who.name} está assistindo.`], quiet: true });
    else if (e.k === 'emote') {
      setOppEmo(null);
      requestAnimationFrame(() => setOppEmo({ id: e.id, a: e.a as ClawdAnim }));
      emoteSound(e.a);
      clearTimeout(oppEmoT.current);
      oppEmoT.current = window.setTimeout(() => setOppEmo(null), EMOTE_MS);
    }
  };

  // saudação
  useEffect(() => {
    if (!player) {
      say({ file: 'online.ts', mood: 'happy', lines: [`> assistindo: ${snap.white?.name} (brancas) × ${snap.black?.name} (pretas)`, `// relógio: ${tcLabel(meta.tc)}`] }, { reset: true });
    } else if (game.moves.length === 0) {
      sfx.start();
      say({ file: 'online.ts', mood: 'happy', lines: [
        `> partida online contra *${opp?.name}* (${opp?.rating})`,
        `// você joga de ${myColor === 'w' ? 'brancas' : 'pretas'} · relógio: ${tcLabel(meta.tc)}`,
        '// aqui eu só narro: sem dicas do motor. é você contra ' + (opp?.name ?? 'seu amigo') + '!',
      ] }, { reset: true });
    } else {
      say({ file: 'online.ts', mood: 'idle', lines: ['> partida retomada.', game.result ? '// essa partida já terminou.' : `// vez ${game.turn === myColor ? 'sua' : 'de ' + (opp?.name ?? 'seu adversário')}.`] }, { reset: true });
    }
    seenMoves.current = game.moves.length;
  }, []);

  // narra os lances novos (os seus e os do adversário)
  useEffect(() => {
    const n = game.moves.length;
    if (seenMoves.current < 0 || n <= seenMoves.current) { seenMoves.current = n; return; }
    const c = new Chess(game.fens[seenMoves.current]);
    const lines: string[] = [];
    for (let i = seenMoves.current; i < n; i++) {
      const color = c.turn();
      const m = playUci(c, game.moves[i]);
      if (!m) break;
      if (i === n - 1) moveSound(m.san, !player || color === myColor);
      const who = player ? (color === myColor ? 'você' : opp?.name ?? 'adversário') : sideName(color);
      lines.push(`$ ${who}: {${moveText(m)}}`);
    }
    seenMoves.current = n;
    setView(null);
    if (lines.length) say({ file: 'online.ts', mood: 'idle', lines, quiet: true });
  }, [game.moves.length]);

  // chat: só um "blip" quando chega mensagem de outra pessoa (o texto fica no painel do chat)
  useEffect(() => {
    const fresh = snap.chat.filter((c) => c.n > seenChat.current);
    if (!fresh.length) return;
    seenChat.current = fresh[fresh.length - 1].n;
    if (fresh.some((c) => c.from !== snap.me.id) && !getState().settings.muteChat) sfx.notify();
  }, [snap.chat.length ? snap.chat[snap.chat.length - 1].n : 0]);

  // propostas
  useEffect(() => {
    if (snap.drawOffer === 'theirs') {
      sfx.notify();
      say({ file: 'online.ts', mood: 'think', lines: [`? ${opp?.name} propõe *empate*.`], actions: [{ label: 'aceitar', onClick: () => room.acceptDraw() }, { label: 'recusar', kind: 'ghost', onClick: () => room.declineDraw() }] });
    }
  }, [snap.drawOffer]);
  useEffect(() => {
    if (snap.rematch === 'theirs') { sfx.notify(); say({ file: 'online.ts', mood: 'happy', lines: [`? ${opp?.name} quer *revanche*!`], actions: [{ label: 'aceitar revanche', onClick: () => room.rematch() }] }); }
  }, [snap.rematch]);

  // começo da partida (1º lance): avisa o servidor, para o Elo online valer mesmo se alguém sumir
  const gameKey = `${snap.code}-${meta.created}-${game.g}`.replace(/[^A-Za-z0-9-]/g, '');
  useEffect(() => {
    if (player && opp?.user && game.moves.length > 0 && !game.result) void reportStart(gameKey, myColor, opp.user);
  }, [gameKey, game.moves.length > 0, opp?.user]);

  // fim da partida: guarda no histórico e comenta
  const res = game.result;
  useEffect(() => {
    if (!res) return;
    if (res.r === '*') { say({ file: 'fim.ts', mood: 'idle', lines: ['> partida cancelada (ninguém jogou ainda).'] }, { reset: true }); return; }
    if (!player) { say({ file: 'fim.ts', mood: 'happy', lines: [`> fim: ${res.r === '1/2-1/2' ? 'empate' : (res.r === '1-0' ? sideName('w') : sideName('b')) + ' venceu'} (${res.why}).`] }); return; }
    if (recorded.current) return;
    recorded.current = true;
    const sc = userScore(res.r as Result, myColor);
    const id = recordOnlineGame({ code: snap.code, g: game.g, color: myColor, moves: game.moves, result: res.r as Result, reason: res.why, opp: opp!, tc: meta.tc });
    // Elo online (só entre duas contas): o servidor confere com o que o outro aparelho mandou
    if (opp?.user && cloudInfo().session) {
      void reportOnline({ key: gameKey, color: myColor, opp: opp.user, result: res.r, reason: res.why, moves: game.moves, tc: meta.tc }).then((r) => {
        if (!r) return;
        if (r.status === 'rated' && r.before != null && r.after != null) {
          const d = r.after - r.before;
          say({ file: 'ranking.ts', mood: d >= 0 ? 'happy' : 'idle', lines: [`> Elo online: ${r.before} → *${r.after}* (${d >= 0 ? '+' : ''}${d})`, '// veja sua posição em Ranking.'], quiet: true });
        } else if (r.status === 'pending') say({ file: 'ranking.ts', mood: 'idle', lines: ['// Elo online: esperando o aparelho do adversário confirmar o resultado.'], quiet: true });
        else say({ file: 'ranking.ts', mood: 'sad', lines: ['! os dois aparelhos mandaram resultados diferentes: essa partida não conta no ranking.'], quiet: true });
      });
    }
    if (sc === 1) sfx.win(); else if (sc === 0) sfx.lose(); else sfx.draw();
    say({
      file: 'fim.ts', mood: sc === 1 ? 'cheer' : sc === 0 ? 'sad' : 'idle',
      lines: [sc === 1 ? `+ Vitória por ${res.why}!` : sc === 0 ? `! Derrota por ${res.why}.` : `> Empate (${res.why}).`, '// a partida foi para o seu histórico.', '// bora analisar? é assim que se melhora.'],
      actions: [{ label: 'analisar()', onClick: () => go('analise/' + id) }],
    }, { reset: true });
  }, [!!res]);

  // relógio e presença
  const running = !!snap.clock?.running;
  const lowWarned = useRef(false);
  if (game.moves.length === 0) lowWarned.current = false;
  useInterval(() => {
    force((x) => x + 1);
    if (player && snap.clock && snap.clock.running === myColor && !lowWarned.current && Room.remaining(snap.clock, myColor) < 10000) { lowWarned.current = true; sfx.lowTime(); }
  }, running || (player && !snap.oppOnline) ? 200 : null);
  if (player && !snap.oppOnline && !res) { if (offlineSince.current == null) offlineSince.current = snap.oppSeen || Date.now(); } else offlineSince.current = null;
  const offlineFor = offlineSince.current != null ? Date.now() - offlineSince.current : 0;

  // título da aba avisa quando é a sua vez com o app em segundo plano
  useEffect(() => {
    const base = 'Xadrez com o Clawd';
    const apply = () => { document.title = player && !res && game.turn === myColor && document.hidden ? '♟ Sua vez! · ' + base : base; };
    apply();
    document.addEventListener('visibilitychange', apply);
    return () => { document.removeEventListener('visibilitychange', apply); document.title = base; };
  }, [game.turn, !!res]);

  // teclado: navegar pelos lances
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft') setView((v) => Math.max(0, (v ?? game.fens.length - 1) - 1));
      else if (e.key === 'ArrowRight') setView((v) => (v == null || v + 1 >= game.fens.length - 1 ? null : v + 1));
      else if (e.key === 'f') setOrientation((o) => (o === 'w' ? 'b' : 'w'));
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [game.fens.length]);

  const fen = game.fens[game.fens.length - 1];
  const shownFen = view == null ? fen : game.fens[view];
  const shownLast = view == null ? game.moves[game.moves.length - 1] : view > 0 ? game.moves[view - 1] : null;
  const cap = capturedPieces(shownFen);
  const movable = player && view == null && !res && game.turn === myColor ? myColor : 'none';
  const endFx = res && res.r !== '*' && view == null ? endVisuals(fen, res.r, res.why) : null;
  const canAbort = player && !res && game.moves.length < 2;

  function onMove(uci: string) {
    if (!room.move(uci)) toast('Esse lance não foi aceito agora.');
  }

  // ausente (sem jogar na vez dele por 1 minuto, ou desconectado): o Clawd dorme; no começo, o seu acena
  const idleTurn = useIdle(game.moves.length, !res && game.moves.length > 0, 60000);
  const greeting = useGreeting(player && game.moves.length === 0);
  const [wheel, setWheel] = useState(false);
  const [emo, launchEmo] = useEmote((a) => { room.emote(a); });
  useEffect(() => { if (player && game.moves.length === 0) { const t = setTimeout(() => skinSound(shownAcc(getState().online.acc, getState())), 500); return () => clearTimeout(t); } }, []);
  const Bar = ({ color, top }: { color: 'w' | 'b'; top: boolean }) => {
    const p = color === 'w' ? snap.white : snap.black;
    const pcs = color === 'w' ? cap.byWhite : cap.byBlack;
    const adv = color === 'w' ? cap.diff : -cap.diff;
    const isOpp = player && p?.id === opp?.id;
    const t = snap.clock ? Room.remaining(snap.clock, color) : null;
    return (
      <div class="player-bar">
        {(() => {
          const mine = player && p?.id === snap.me.id;
          const em = mine ? emo : oppEmo && p?.id === oppEmo.id ? oppEmo.a : null;
          const av = <Clawd color={p?.look.color} acc={p?.look.acc} mood={res ? 'idle' : game.turn === color ? 'think' : 'idle'} fit="auto"
            anim={em ?? (!res && ((isOpp && !snap.oppOnline) || (idleTurn && game.turn === color)) ? 'asleep' : greeting && p?.id === snap.me.id ? 'greet' : undefined)} />;
          return mine
            ? <button type="button" class={`avatar me-tap${em ? ' emoting' : ''}`} onClick={() => setWheel(true)} title="Emotes (o adversário vê)" aria-label="Abrir os emotes">{av}</button>
            : <div class={`avatar${em ? ' emoting' : ''}`} style={{ position: 'relative' }}>{av}</div>;
        })()}
        <div class="grow">
          <div class="pname">
            {p?.id === snap.me.id ? `${p.name} (você)` : p?.name ?? '…'}<small title={p?.or ? 'Elo online' : 'Elo contra os bots (sem conta, não tem Elo online)'}>{p?.or ?? p?.rating}</small>
            {isOpp && <span class={`presence${snap.oppOnline ? ' on' : ''}`} title={snap.oppOnline ? 'online' : 'offline'}>{snap.oppOnline ? 'online' : 'offline'}</span>}
          </div>
          <Captured pieces={pcs} color={color === 'w' ? 'b' : 'w'} adv={adv} />
        </div>
        {t != null && <div class={`clock${snap.clock?.running === color ? ' run' : ''}${t < 20000 ? ' low' : ''}`}>{fmtClock(t)}</div>}
      </div>
    );
  };

  const sc = res && player && res.r !== '*' ? userScore(res.r as Result, myColor) : null;
  const recId = `on-${snap.code}-${game.g}`;
  const rematchBtn = snap.rematch === 'mine'
    ? <button class="btn" disabled>Revanche pedida…</button>
    : <button class={`btn${snap.rematch === 'theirs' ? ' primary' : ''}`} onClick={() => room.rematch()}>{snap.rematch === 'theirs' ? 'Aceitar revanche' : 'Revanche'}</button>;

  return (
    <div class="game-layout online-game">
      {wheel && <EmoteWheel onPick={(w) => launchEmo(w.anim)} onClose={() => setWheel(false)} />}
      <Watchers list={snap.watchers} meId={snap.me.id} />
      <div class="board-col">
        {Bar({ color: orientation === 'w' ? 'b' : 'w', top: true })}
        <div class="board-with-eval">
          <Board fen={shownFen} orientation={orientation} movable={movable} onMove={onMove} lastMove={shownLast} marks={endFx ? endFx.marks : {}} fallen={endFx?.fallen} />
        </div>
        {Bar({ color: orientation, top: false })}
        <div class="opening-name">
          {view != null ? <span>vendo o lance {view} — <a href="#" onClick={(e) => { e.preventDefault(); setView(null); }}>voltar ao jogo</a></span>
            : !player ? 'assistindo · ' + tcLabel(meta.tc) : res ? '' : game.turn === myColor ? 'sua vez' : `vez de ${opp?.name ?? 'seu adversário'}`}
        </div>
      </div>
      <div class="side-col">
        <div class="online-head">
          <span class="chip sky mono">sala {showCode(snap.code)}</span>
          <span class="chip" title={meta.tc ? clockExplain(`${Math.round(meta.tc.base / 60000)}+${Math.round(meta.tc.inc / 1000)}`) : ''}>{tcLabel(meta.tc)}</span>
          <span class={`conn ${snap.conn}`}>{snap.conn === 'online' ? 'conectado' : snap.conn === 'connecting' ? 'conectando…' : 'sem conexão'}</span>
        </div>
        {res && !resultOpen && player && res.r !== '*' && (
          <div class={`result-strip ${sc === 1 ? 'win' : sc === 0 ? 'loss' : 'draw'}`}>
            <b>{sc === 1 ? 'Vitória' : sc === 0 ? 'Derrota' : 'Empate'}</b>
            <span class="muted small">por {res.why}</span>
            <span class="grow" />
            <button class="btn sm primary" onClick={() => go('analise/' + recId)}>Analisar</button>
            {rematchBtn}
            <button class="btn sm ghost" onClick={() => setResultOpen(true)}>Resultado</button>
          </div>
        )}
        {res && res.r === '*' && player && (
          <div class="result-strip draw">
            <b>Partida cancelada</b><span class="grow" />
            {rematchBtn}
            <button class="btn sm ghost" onClick={onLeave}>Sair</button>
          </div>
        )}
        {snap.owner && (res || !game.moves.length) && <SeatPanel key={res ? 'fim' : 'antes'} snap={snap} room={room} />}
        {!player && (
          <div class="offer-strip"><span class="grow small"><Px n="eye" /> Você está assistindo.{snap.owner ? ' No fim da partida você escolhe quem joga a próxima (pode ser você).' : ' O dono da sala pode te chamar para jogar no fim da partida.'}</span></div>
        )}
        {player && !res && offlineFor > 45000 && game.turn !== myColor && (
          <div class="offer-strip">
            <span class="grow small">{opp?.name} está offline há {Math.round(offlineFor / 1000)} s.</span>
            <button class="btn sm primary" onClick={() => room.claimAbandon()}>Reivindicar vitória</button>
          </div>
        )}
        <Tutor msg={msg} color={snap.me.look.color} acc={snap.me.look.acc} />
        {player && opp && <VoiceBar voice={voice} oppName={opp.name} />}
        <ChatPanel lines={snap.chat} me={snap.me.id} nameOf={nameOf} canWrite={!!player} oppName={opp?.name ?? 'seu adversário'}
          onSend={(t) => room.send(t)} onQuick={(i) => room.say(i)} />
        <div class="toolbar">
          <button class="btn sm" onClick={() => setOrientation(orientation === 'w' ? 'b' : 'w')}><Icon name="flip" /> Virar</button>
          <DrawTools />
          {player && !res && (canAbort
            ? <button class="btn sm" onClick={() => room.abort()}><Icon name="x" /> Cancelar partida</button>
            : <>
                <button class="btn sm" disabled={snap.drawOffer === 'mine'} onClick={() => { room.offerDraw(); toast('Empate proposto.'); }}>{snap.drawOffer === 'mine' ? '½ Proposto' : '½ Empate'}</button>
                <button class="btn sm" onClick={() => setConfirmResign(true)}><Icon name="flag" /> Desistir</button>
              </>)}
          {(res || !player) && <button class="btn sm" onClick={onLeave}><Icon name="x" /> Sair da sala</button>}
        </div>
        <MoveList sans={game.sans} cur={view == null ? game.sans.length - 1 : view - 1} onPick={(p) => setView(p + 1 >= game.fens.length - 1 ? null : p + 1)} />
        <div class="row" style={{ justifyContent: 'space-between' }}>
          <span class="small muted"><Px n="globe" /> Online · {snap.broker.name}</span>
          <span class="small muted"><kbd>←</kbd> <kbd>→</kbd> navegar · <kbd>f</kbd> virar</span>
        </div>
      </div>

      {confirmResign && (
        <Modal onClose={() => setConfirmResign(false)}>
          <h3>Desistir da partida?</h3>
          <p class="muted" style={{ margin: '8px 0 16px' }}>{opp?.name} vence. A partida vai para o seu histórico.</p>
          <div class="row" style={{ justifyContent: 'flex-end' }}>
            <button class="btn ghost" onClick={() => setConfirmResign(false)}>Continuar jogando</button>
            <button class="btn primary" onClick={() => { setConfirmResign(false); room.resign(); }}>Desistir</button>
          </div>
        </Modal>
      )}

      {res && res.r !== '*' && player && resultOpen && opp && (
        <ResultCard
          sc={sc!} reason={res.why} plies={game.moves.length} myColor={myColor} delay={resultDelay(res.why)}
          me={{ name: snap.me.name, color: snap.me.look.color, acc: snap.me.look.acc, elo: snap.me.rating }}
          opp={{ name: opp.name, color: opp.look.color, acc: opp.look.acc, elo: opp.rating }}
          note="Partida online: não muda seu Elo dos bots."
          onClose={() => setResultOpen(false)}
        >
          <button class="btn primary lg" onClick={() => go('analise/' + recId)}><Px n="search" />Analisar com o Clawd</button>
          <div class="grid c2">
            {rematchBtn}
            <button class="btn" onClick={onLeave}>Sair da sala</button>
          </div>
          {snap.owner && <button class="btn ghost" onClick={() => setResultOpen(false)}><Px n="people" />Escolher quem joga</button>}
        </ResultCard>
      )}
    </div>
  );
}

/** Dono da sala, no fim da partida (ou antes do 1º lance): escolhe quem joga, com que peças e o relógio. */
function SeatPanel({ snap, room }: { snap: RoomSnap; room: Room }) {
  const people = snap.people;
  const before = !snap.game?.result; // ninguém jogou ainda: só ajusta as regras desta
  const [open, setOpen] = useState(false);
  // padrão: no fim, como numa revanche (as cores trocam); antes do 1º lance, como está
  const [w, setW] = useState((before ? snap.white?.id : snap.black?.id) ?? '');
  const [b, setB] = useState((before ? snap.black?.id : snap.white?.id) ?? '');
  const [tc, setTc] = useState(tcToClock(snap.meta?.tc ?? null));
  const [rand, setRand] = useState(false);
  const watching = people.filter((p) => p.id !== snap.white?.id && p.id !== snap.black?.id);
  const label = (p: Player) => `${p.name}${p.id === snap.me.id ? ' (você)' : p.id === snap.white?.id || p.id === snap.black?.id ? '' : ' (assistindo)'}`;
  if (!open) {
    return (
      <div class="offer-strip">
        <span class="grow small">Você é o dono da sala{before ? ': antes do 1º lance ainda dá para mudar o relógio e as peças' : ''}{watching.length ? ` · ${watching.length} ${watching.length === 1 ? 'pessoa assistindo' : 'pessoas assistindo'}` : ''}.</span>
        <button class="btn sm" onClick={() => setOpen(true)}><Px n="people" />{before ? 'Mudar regras' : 'Próxima partida'}</button>
      </div>
    );
  }
  const pick = (v: string, set: (x: string) => void) => (
    <select class="seat-select" value={v} onChange={(e) => set((e.target as HTMLSelectElement).value)}>
      <option value="">—</option>
      {people.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
    </select>
  );
  const ok = w && b && w !== b && people.some((p) => p.id === w) && people.some((p) => p.id === b);
  return (
    <div class="card seat-panel">
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <b>{before ? 'Regras desta partida' : 'Próxima partida'}</b>
        <button class="btn sm ghost" onClick={() => setOpen(false)}>Fechar</button>
      </div>
      <p class="small muted" style={{ margin: '4px 0 10px' }}>Pode ser você, quem jogou ou quem está assistindo. Quem ficar de fora assiste.</p>
      <div class="seat-rows">
        <label>{rand ? 'Jogador 1' : '♔ Brancas'} {pick(w, setW)}</label>
        <label>{rand ? 'Jogador 2' : '♚ Pretas'} {pick(b, setB)}</label>
      </div>
      <div class="row small" style={{ gap: 8, margin: '10px 0', flexWrap: 'wrap' }}>
        <label class="row" style={{ gap: 8 }}><input type="checkbox" checked={rand} onChange={(e) => setRand((e.target as HTMLInputElement).checked)} /> sortear as cores</label>
        {!rand && <button type="button" class="btn sm ghost" onClick={() => { setW(b); setB(w); }}>⇄ trocar as peças</button>}
      </div>
      <div class="small muted" style={{ margin: '4px 0 6px' }}>Relógio</div>
      <TimePicker value={tc} onChange={setTc} />
      <div style={{ height: 12 }} />
      <button class="btn primary block" disabled={!ok} onClick={() => { if (room.setSeats(w, b, rand ? 'r' : 'w', tcOf(tc))) { setOpen(false); toast(before ? 'Regras atualizadas!' : 'Nova partida!'); } else toast(before ? 'Não deu: a partida já começou.' : 'Não deu: confira os jogadores.'); }}>{before ? 'Usar essas regras' : 'Começar nova partida'}</button>
      {w && w === b && <p class="small" style={{ color: 'var(--red)', marginTop: 6 }}>Escolha duas pessoas diferentes.</p>}
    </div>
  );
}

/** Para a tela inicial: um convite rápido para o modo online. */
/** Chat da partida: texto livre + reações rápidas. "Silenciar" esconde as mensagens do adversário. */
function ChatPanel({ lines, me, nameOf, canWrite, oppName, onSend, onQuick }: {
  lines: ChatLine[]; me: string; nameOf: (id: string) => string; canWrite: boolean; oppName: string; onSend: (t: string) => boolean; onQuick: (i: number) => void;
}) {
  const muted = useStore().settings.muteChat === true;
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const shown = muted ? lines.filter((c) => c.from === me) : lines;
  const lastN = shown.length ? shown[shown.length - 1].n : 0;
  useLayoutEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [lastN]);
  const send = () => {
    if (!cleanChat(text)) return;
    if (onSend(text)) setText('');
    else toast('Calma! Espere uns segundos para mandar mais.');
  };
  return (
    <div class="chat">
      <div class="chat-head">
        <b>Chat</b>
        <span class="grow" />
        <button class="btn sm ghost" title={muted ? 'mostrar as mensagens dele' : 'esconder as mensagens dele'}
          onClick={() => update((st) => { st.settings.muteChat = !muted; })}>{muted ? <><Px n="speakerOff" />Silenciado</> : <><Px n="bell" />Silenciar</>}</button>
      </div>
      <div class="chat-list" ref={listRef} aria-live="polite">
        {!shown.length && <div class="chat-empty">{muted ? 'Chat silenciado.' : canWrite ? `Diga oi para ${oppName}!` : 'Nenhuma mensagem ainda.'}</div>}
        {shown.map((c) => (
          <div key={c.n} class={`chat-line${c.from === me ? ' mine' : ''}${c.quick ? ' quick' : ''}`}>
            <span class="chat-who">{nameOf(c.from)}</span>
            <span class="chat-text">{c.text}</span>
          </div>
        ))}
      </div>
      {canWrite && (
        <>
          <form class="chat-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <input type="text" value={text} maxLength={CHAT_MAX} placeholder="Escreva uma mensagem…" enterKeyHint="send" autocomplete="off"
              onInput={(e) => setText((e.target as HTMLInputElement).value)} />
            <button class="btn sm primary" type="submit" disabled={!cleanChat(text)}>Enviar</button>
          </form>
          <div class="reactions" aria-label="reações rápidas">
            {REACTIONS.map((r, i) => <button key={i} class="btn sm ghost" onClick={() => onQuick(i)}>{r}</button>)}
          </div>
        </>
      )}
    </div>
  );
}

export function OnlineBanner() {
  const s = useStore();
  const room = s.online.room;
  const look = useMemo(() => ({ color: s.online.color, acc: shownAcc(s.online.acc, s) }), [s.online.color, s.online.acc, s.unlocked]);
  return (
    <a class="card hover online-banner fade-in d2" href={room ? '#/online/' + room : '#/online'}>
      <span class="ob-av"><Clawd color={look.color} acc={look.acc} mood="happy" /></span>
      <span class="ob-av two"><Clawd color="#6A9BCC" acc="cap" mood="happy" /></span>
      <span class="grow">
        <span class="kicker">{room ? 'partida online' : 'novo · modo online'}</span>
        <h3>{room ? `Voltar para a sala ${showCode(room)}` : 'Jogue com seus amigos'}</h3>
        <span class="muted small">{room ? 'Sua partida continua de onde parou.' : 'Crie uma sala, mande o link e jogue do celular contra o PC (ou o contrário).'}</span>
      </span>
      <span class="btn primary">{room ? 'Voltar' : 'Jogar online'}</span>
    </a>
  );
}
