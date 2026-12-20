import { useCloud, RecoveryNudge } from './ui/Account';
import { Px } from './ui/px';
import { UnlockHost } from './ui/Unlocks';
import { UpdateBanner } from './ui/Update';
import { shownAcc } from './data/unlocks';
import { useEffect, useState } from 'preact/hooks';
import { useStore, update } from './store';
import { useRoute, Icon, ToastHost, ThemeToggle, Modal } from './ui/common';
import { Clawd } from './ui/pixel';
import { WheelPicker } from './ui/EmoteWheel';
import { Messages } from './screens/Messages';
import { DmToast } from './ui/DmToast';
import { ChatDock } from './ui/ChatDock';
import { openDock } from './social/inbox';
import { startLive, setLiveStatus, liveStatusOf } from './social/live';
import { startInbox, useInbox } from './social/inbox';
import { applyNeon } from './ui/Neon';
import { setNotation, setWords } from './chess/util';
import { rankFor } from './data/bots';
import { Home } from './screens/Home';
import { PlaySetup } from './screens/PlaySetup';
import { Game } from './screens/Game';
import { Review } from './screens/Review';
import { Puzzles } from './screens/Puzzles';
import { Learn } from './screens/Learn';
import { LessonPlayer } from './screens/Lesson';
import { Progress } from './screens/Progress';
import { SettingsScreen } from './screens/Settings';
import { AnalysisBoard } from './screens/Analysis';
import { Onboarding } from './screens/Onboarding';
import { OnlineHome, OnlineRoomScreen, LookPicker } from './screens/Online';
import { Ranking, PlayerScreen } from './screens/Ranking';
import { Shop } from './screens/Shop';
import { Journey } from './screens/Journey';
import { Daily } from './screens/Daily';
import { CoinHost, CoinChip } from './ui/Coins';

const NAV = [
  { path: '', label: 'Início', icon: 'home' },
  { path: 'jogar', label: 'Jogar', icon: 'play' },
  { path: 'treino', label: 'Treino do dia', icon: 'target' },
  { path: 'jornada', label: 'Jornada', icon: 'map' },
  { path: 'online', label: 'Online', icon: 'globe' },
  { path: 'mensagens', label: 'Mensagens', icon: 'chat' },
  { path: 'aprender', label: 'Aprender', icon: 'learn' },
  { path: 'puzzles', label: 'Puzzles', icon: 'puzzle' },
  { path: 'tabuleiro', label: 'Análise', icon: 'search' },
  { path: 'progresso', label: 'Progresso', icon: 'chart' },
  { path: 'ranking', label: 'Ranking', icon: 'trophy' },
  { path: 'loja', label: 'Lojinha', icon: 'shop' },
  { path: 'ajustes', label: 'Ajustes', icon: 'gear' },
];
const TABS = ['', 'jogar', 'mensagens', 'aprender', 'puzzles', 'progresso', 'ajustes'];

startInbox();
startLive();

/** Conta na nuvem, no rodapé do menu: "☁ @usuario" ou o convite para criar conta. */
function CloudBadge() {
  const c = useCloud();
  if (!c.session) return <a class="cloud-badge off" href="#/ajustes/conta"><Px n="cloud" /> entrar / criar conta</a>;
  return <a class={`cloud-badge sync-${c.status}`} href="#/ajustes/conta" title={c.lastError || ''}><Px n="cloud" /> @{c.session.username}{c.status === 'syncing' ? ' · …' : c.status === 'offline' ? ' · offline' : c.status === 'error' ? ' · erro' : ''}</a>;
}

export function App() {
  const s = useStore();
  const route = useRoute();
  const ib = useInbox();
  const [lookOpen, setLookOpen] = useState(false);
  // "Seu Clawd" também abre de outras telas (no celular o menu lateral some)
  useEffect(() => { const h = () => setLookOpen(true); addEventListener('xadrez:look', h); return () => removeEventListener('xadrez:look', h); }, []);
  setNotation(s.settings.notation);
  setWords(s.settings.moveWords !== false);
  useEffect(() => applyNeon(s.settings.neon), [String(s.settings.neon)]);
  // "online agora": os amigos veem se você está jogando
  useEffect(() => setLiveStatus(liveStatusOf(route)), [route[0], route[1]]);

  useEffect(() => {
    const apply = () => {
      const t = s.settings.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : s.settings.theme;
      document.documentElement.dataset.theme = t;
      // leitura: fonte normal e texto maior nos balões (Ajustes → Leitura)
      document.documentElement.dataset.bfont = s.settings.bubbleFont ?? 'pixel';
      document.documentElement.style.setProperty('--tz', String(s.settings.textSize ?? 1));
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#262624' : '#F5F0E8');
      // no APK: pinta as barras do sistema com a cor do tema
      (window as any).XadrezApp?.setTheme?.(t === 'dark');
    };
    apply();
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, [s.settings.theme, s.settings.bubbleFont, s.settings.textSize]);

  if (!s.onboarded) return <><Onboarding /><ToastHost /></>;

  const [r0 = '', r1] = route;
  let screen;
  switch (r0) {
    case 'jogar': screen = <PlaySetup />; break;
    case 'partida': screen = <Game />; break;
    case 'online': screen = r1 ? <OnlineRoomScreen code={r1} /> : <OnlineHome />; break;
    case 'analise': screen = <Review id={r1} ply={route[2]} />; break;
    case 'puzzles': screen = <Puzzles mode={r1} arg={route[2]} />; break;
    case 'aprender': screen = <Learn />; break;
    case 'licao': screen = <LessonPlayer id={r1} />; break;
    case 'progresso': screen = <Progress />; break;
    case 'ranking': screen = <Ranking kind={r1} />; break;
    case 'jogador': screen = <PlayerScreen uname={r1} />; break;
    case 'loja': screen = <Shop kind={r1} />; break;
    case 'jornada': screen = <Journey view={r1} />; break;
    case 'treino': screen = <Daily />; break;
    case 'mensagens': screen = <Messages peer={r1} />; break;
    case 'ajustes': screen = <SettingsScreen />; break;
    case 'tabuleiro': screen = <AnalysisBoard fen={r1} from={route[2]} />; break;
    default: screen = <Home />;
  }
  const active = (p: string) => (p === '' ? r0 === '' : r0 === p || (p === 'jogar' && r0 === 'partida') || (p === 'aprender' && r0 === 'licao') || (p === 'progresso' && r0 === 'analise') || (p === 'ranking' && r0 === 'jogador'));
  // no celular não há aba "Online": ela fica dentro de "Jogar"
  const activeTab = (p: string) => active(p) || (p === 'jogar' && (r0 === 'online' || r0 === 'jornada')) || (p === 'progresso' && (r0 === 'ranking' || r0 === 'jogador')) || (p === '' && (r0 === 'loja' || r0 === 'treino'));
  const rank = rankFor(s.rating);
  const mini = s.settings.navMini === true;
  const toggleNav = () => update((st) => { st.settings.navMini = !mini; });
  // durante uma partida, "Mensagens" abre a janelinha em vez de sair do jogo
  const playing = r0 === 'partida' || (r0 === 'online' && !!r1);
  const chatClick = (e: MouseEvent) => { if (!playing) return; e.preventDefault(); openDock(null); };
  return (
    <div class={`shell${mini ? ' mini' : ''}`}>
      <nav class="nav">
        <div class="brand-row">
          <button type="button" class="brand-me" onClick={() => setLookOpen(true)} title="Seu Clawd: emotes, cor e acessório" aria-label="Editar o seu Clawd">
            <Clawd mood="idle" color={s.online.color} acc={shownAcc(s.online.acc, s)} fit="auto" />
          </button>
          <a class="brand" href="#/" style={{ background: 'none', boxShadow: 'none' }}>
            <span><b>Xadrez</b><small>COM O CLAWD</small></span>
          </a>
        </div>
        {NAV.map((n) => (
          <a key={n.path} href={'#/' + n.path} class={active(n.path) ? 'on' : ''} title={mini ? n.label : undefined} onClick={n.path === 'mensagens' ? chatClick : undefined}>
            <span class="ni"><Icon name={n.icon} /></span><span class="nl">{n.label}</span>
            {n.path === 'mensagens' && ib.unread > 0 && <i class="nav-badge">{ib.unread > 9 ? '9+' : ib.unread}</i>}
          </a>
        ))}
        <div class="spacer" />
        <ThemeToggle variant="nav" />
        <button type="button" class="nav-item nav-fold" onClick={toggleNav} title={mini ? 'Expandir o menu' : 'Recolher o menu (mais espaço para o tabuleiro)'} aria-label={mini ? 'Expandir o menu' : 'Recolher o menu'}>
          <span class="ni" aria-hidden="true">{mini ? '»' : '«'}</span><span class="nl">Recolher menu</span>
        </button>
        {mini ? (
          <a class="me me-mini" href="#/progresso" title={`${s.name || 'Você'} · ${rank.name} · ${s.rating} Elo`}><b>{s.rating}</b><small>Elo</small></a>
        ) : (
          <div class="me">
            <div class="muted small">{s.name || 'Você'} · {rank.name}</div>
            <b>{s.rating}</b> <span class="muted small">Elo{s.rd > 150 ? ' (provisório)' : ''}</span>
            <CoinChip />
            <CloudBadge />
          </div>
        )}
      </nav>
      <main class="main" key={r0}>{screen}</main>
      <nav class="tabbar">
        {NAV.filter((n) => TABS.includes(n.path)).map((n) => (
          <a key={n.path} href={'#/' + n.path} class={activeTab(n.path) ? 'on' : ''} onClick={n.path === 'mensagens' ? chatClick : undefined}><Icon name={n.icon} />{n.path === 'mensagens' ? 'Chat' : n.label}{n.path === 'mensagens' && ib.unread > 0 && <i class="nav-badge">{ib.unread > 9 ? '9+' : ib.unread}</i>}</a>
        ))}
      </nav>
      {lookOpen && (
        <Modal onClose={() => setLookOpen(false)}>
          <div class="look-modal">
            <h3 style={{ marginBottom: 12 }}>Seu Clawd</h3>
            <WheelPicker />
            <LookPicker />
            <div class="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
              <button class="btn primary" onClick={() => setLookOpen(false)}>Pronto</button>
            </div>
          </div>
        </Modal>
      )}
      <ChatDock route={route} />
      <DmToast route={route} />
      <ToastHost />
      <UnlockHost />
      <CoinHost />
      <UpdateBanner />
      <RecoveryNudge />
    </div>
  );
}
