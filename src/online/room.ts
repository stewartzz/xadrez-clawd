import { Chess } from 'chess.js';
import { playUci, gameResultText } from '../chess/util';
import { Mqtt, randomId, type MqttStatus } from './mqtt';
import type { Accessory } from '../data/bots';

/**
 * Modo online sem servidor próprio: cada sala vive num broker MQTT público.
 *
 *   xadrezclawd/v1/r/<CÓDIGO>/m        dados da sala (retida, escrita pelo anfitrião)
 *   xadrezclawd/v1/r/<CÓDIGO>/j        pedido para entrar (retida, escrita pelo convidado)
 *   xadrezclawd/v1/r/<CÓDIGO>/s/<id>   estado de cada jogador (retida): lances, relógio, propostas
 *   xadrezclawd/v1/r/<CÓDIGO>/e        eventos passageiros: presença, reações
 *   xadrezclawd/v1/r/<CÓDIGO>/v        sinalização do chat de voz (WebRTC)
 *   xadrezclawd/v1/lobby/<CÓDIGO>      salas na lista pública (retida; renovada pelo dono e por quem joga)
 *
 * Quem joga são os dois "lugares" da sala: no começo, o dono (host) e quem entrou (guest);
 * ao fim de uma partida o dono pode trocar (meta.p), inclusive saindo ele mesmo para assistir.
 * Com conta, o jogador carrega uma marca da conta (acct): em outro aparelho, a mesma conta
 * volta para o mesmo lugar na sala, em vez de entrar como espectador.
 *
 * Cada jogador só escreve no próprio estado; a partida é a junção dos dois (ver deriveGame).
 * Como tudo fica retido no broker, quem fecha o app e volta continua de onde parou.
 */

export const PREFIX = 'xadrezclawd/v1';
export const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem I, O, 0 e 1

export interface Broker { id: string; name: string; url: string }
export const PUBLIC_BROKERS: Broker[] = [
  { id: 'hivemq', name: 'HiveMQ', url: 'wss://broker.hivemq.com:8884/mqtt' },
  { id: 'emqx', name: 'EMQX', url: 'wss://broker.emqx.io:8084/mqtt' },
  { id: 'mosquitto', name: 'Mosquitto', url: 'wss://test.mosquitto.org:8081/mqtt' },
];
/** Lista de brokers (para testes, dá para apontar para um broker local em localStorage). */
export function brokers(): Broker[] {
  try {
    const dev = localStorage.getItem('xadrez-tutor:broker');
    if (dev) return [{ id: 'local', name: 'local', url: dev }];
  } catch { /* */ }
  return PUBLIC_BROKERS;
}
/** O código da sala diz em qual broker ela está (primeira letra). */
export const brokerIndex = (code: string) => CODE_ABC.indexOf(code[0]) % brokers().length;
export const brokerFor = (code: string) => brokers()[brokerIndex(code)];
export function newCode(index: number): string {
  for (;;) {
    const c = randomId(6, CODE_ABC);
    if (brokerIndex(c) === index) return c;
  }
}
/** Aceita "K7Q-X2M", "k7qx2m" ou o link do convite inteiro. */
export function parseCode(input: string): string | null {
  const m = /online\/([A-Za-z0-9-]{6,7})/.exec(input);
  const raw = (m ? m[1] : input).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (raw.length !== 6 || [...raw].some((ch) => !CODE_ABC.includes(ch))) return null;
  return raw;
}
export const showCode = (c: string) => `${c.slice(0, 3)}-${c.slice(3)}`;

/** Último toque/tecla do jogador neste aparelho: sala com alguém mexendo no jogo está viva. */
let lastInput = 0;
if (typeof window !== 'undefined') {
  const mark = () => { lastInput = Date.now(); };
  window.addEventListener('pointerdown', mark, { passive: true });
  window.addEventListener('keydown', mark, { passive: true });
  // voltou para o jogo: reaparece na lista na hora
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { mark(); active?.wake(); } });
}

// ---------------------------------------------------------------- tipos

export interface Look { color: string; acc: Accessory }
export interface Player {
  id: string; name: string; rating: number; look: Look; /** marca da conta (mesma em todos os aparelhos) */ acct?: string;
  /** nome de usuário da conta (perfil público e Elo online) */ user?: string; /** Elo online */ or?: number;
}
export interface TC { base: number; inc: number } // ms
export interface Meta {
  v: 1; code: string; host: Player; guest: Player | null; tc: TC | null;
  hostColor: 'w' | 'b'; colorChoice: 'w' | 'b' | 'r'; listed: boolean; created: number; closed?: boolean;
  /** quem joga a partir da partida g0 (escolhido pelo dono); sem isso, host e guest */
  p?: [Player, Player];
  g0?: number;
}
export type ResultCode = '1-0' | '0-1' | '1/2-1/2' | '*';
export interface Claim { kind: 'resign' | 'flag' | 'agree' | 'abort' | 'abandon'; r: ResultCode; why: string; n: number; by: string }
export type Offer = { k: 'draw'; n: number } | { k: 'rematch'; g: number };
export interface PState {
  v: 1; id: string; g: number; moves: string[];
  left: number | null; // seu tempo depois do seu último lance
  mt: number; // quando você fez o último lance (relógio do seu aparelho)
  claim: Claim | null; offer: Offer | null; t: number;
}
export interface LobbyEntry { v: 1; code: string; host: Player; tc: TC | null; color: 'w' | 'b' | 'r'; t: number; /** quem está jogando (sala cheia: quem entra assiste) */ players?: Player[]; /** última atividade de verdade (lance, chat, toque na tela) */ a?: number }

export const flip = (c: 'w' | 'b') => (c === 'w' ? 'b' : 'w');
/** Os dois lugares de quem joga: os escolhidos pelo dono ou, no começo, o dono e quem entrou. */
export function seatsOf(meta: Meta): [Player, Player | null] {
  return meta.p ? [meta.p[0], meta.p[1]] : [meta.host, meta.guest];
}
/** Cor de um jogador na partida g (as cores trocam a cada revanche). O 1º lugar tem hostColor nas partidas pares. */
export function colorOf(meta: Meta, id: string, g: number): 'w' | 'b' | null {
  const [a, b] = seatsOf(meta);
  const first = g % 2 === 0 ? meta.hostColor : flip(meta.hostColor);
  if (id === a.id) return first;
  if (b && id === b.id) return flip(first);
  return null;
}

// ---------------------------------------------------------------- validação das mensagens

const isStr = (x: unknown, max = 200): x is string => typeof x === 'string' && x.length <= max;
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
// qualquer id curto de acessório: um que esta versão não conhece aparece como "sem acessório"
// (assim uma skin nova de quem atualizou não impede de jogar com quem ainda não atualizou)
const okAcc = (a: unknown) => isStr(a, 24) && /^[a-z][a-z0-9-]*$/.test(a);
function okPlayer(p: any): p is Player {
  return !!p && isStr(p.id, 40) && isStr(p.name, 40) && isNum(p.rating) && !!p.look && isStr(p.look.color, 7) && /^#[0-9a-fA-F]{6}$/.test(p.look.color) && okAcc(p.look.acc)
    && (p.acct === undefined || (isStr(p.acct, 24) && /^[0-9a-f]+$/.test(p.acct)))
    && (p.user === undefined || (isStr(p.user, 20) && /^[a-z0-9._]{3,20}$/.test(p.user)))
    && (p.or === undefined || (isNum(p.or) && p.or > 0 && p.or < 5000));
}
function okTc(t: any): t is TC | null { return t === null || (t && isNum(t.base) && isNum(t.inc) && t.base > 0 && t.base <= 3 * 3600e3 && t.inc >= 0 && t.inc <= 60e3); }
export function parseMeta(s: string): Meta | null {
  try {
    const m = JSON.parse(s);
    if (m?.v !== 1 || !isStr(m.code, 8) || !okPlayer(m.host) || !(m.guest === null || okPlayer(m.guest)) || !okTc(m.tc) || (m.hostColor !== 'w' && m.hostColor !== 'b')) return null;
    if (m.p !== undefined && !(Array.isArray(m.p) && m.p.length === 2 && okPlayer(m.p[0]) && okPlayer(m.p[1]) && m.p[0].id !== m.p[1].id)) return null;
    if (m.g0 !== undefined && !(isNum(m.g0) && m.g0 >= 0 && m.g0 < 10000)) return null;
    return m;
  } catch { return null; }
}
export function parseState(s: string): PState | null {
  try {
    const p = JSON.parse(s);
    if (p?.v !== 1 || !isStr(p.id, 40) || !isNum(p.g) || p.g < 0 || !Array.isArray(p.moves) || p.moves.length > 600 || !p.moves.every((u: unknown) => isStr(u, 5) && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u as string))) return null;
    if (!(p.left === null || isNum(p.left)) || !isNum(p.t)) return null;
    if (p.claim && !(isStr(p.claim.kind, 10) && ['1-0', '0-1', '1/2-1/2', '*'].includes(p.claim.r) && isStr(p.claim.why, 60) && isNum(p.claim.n) && isStr(p.claim.by, 40))) return null;
    if (p.offer && !((p.offer.k === 'draw' && isNum(p.offer.n)) || (p.offer.k === 'rematch' && isNum(p.offer.g)))) return null;
    return { v: 1, id: p.id, g: p.g, moves: p.moves, left: p.left, mt: isNum(p.mt) ? p.mt : p.t, claim: p.claim ?? null, offer: p.offer ?? null, t: p.t };
  } catch { return null; }
}
export function parseLobby(s: string): LobbyEntry | null {
  try {
    const e = JSON.parse(s);
    if (e?.v !== 1 || !isStr(e.code, 8) || !okPlayer(e.host) || !okTc(e.tc) || !['w', 'b', 'r'].includes(e.color) || !isNum(e.t)) return null;
    if (e.players !== undefined && !(Array.isArray(e.players) && e.players.length <= 2 && e.players.every(okPlayer))) return null;
    if (e.a !== undefined && !isNum(e.a)) return null;
    return e;
  } catch { return null; }
}

// ---------------------------------------------------------------- a partida a partir dos dois estados

export interface GameView {
  g: number;
  moves: string[];
  sans: string[];
  fens: string[];
  turn: 'w' | 'b';
  result: { r: ResultCode; why: string; kind: Claim['kind'] | 'rules'; by?: string } | null;
}

const isPrefix = (a: string[], b: string[]) => a.length <= b.length && a.every((x, i) => b[i] === x);

/** Pode dar xeque-mate com o que tem? (para "perdeu no tempo, mas o outro só tem o rei" = empate) */
export function canMate(fen: string, color: 'w' | 'b'): boolean {
  const c = new Chess(fen);
  const mine = c.board().flat().filter((p) => p && p.color === color && p.type !== 'k');
  if (mine.length === 0) return false;
  if (mine.length === 1 && (mine[0]!.type === 'n' || mine[0]!.type === 'b')) return false;
  return true;
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Junta os estados dos dois jogadores numa partida só.
 * - lances: a lista mais longa da qual a outra é prefixo; se divergirem, vale a versão de quem tinha a vez
 * - resultado: fim pelas regras (mate, afogamento...) ou a primeira reivindicação válida
 *   (desistência, tempo, empate combinado, partida cancelada, abandono)
 */
export function deriveGame(meta: Meta, states: PState[]): GameView {
  const g = states.reduce((m, s) => Math.max(m, s.g), meta.g0 ?? 0);
  const cur = states.filter((s) => s.g === g);
  let moves: string[] = [];
  for (const s of cur) {
    if (isPrefix(moves, s.moves)) moves = s.moves;
    else if (!isPrefix(s.moves, moves)) {
      // divergência: o lance no ponto de divergência pertence a quem tinha a vez
      let k = 0;
      while (k < moves.length && k < s.moves.length && moves[k] === s.moves[k]) k++;
      const side = k % 2 === 0 ? 'w' : 'b';
      if (colorOf(meta, s.id, g) === side) moves = s.moves;
    }
  }
  // valida: para no primeiro lance ilegal
  const c = new Chess(START);
  const fens = [c.fen()];
  const sans: string[] = [];
  const ok: string[] = [];
  for (const u of moves) {
    const m = playUci(c, u);
    if (!m) break;
    ok.push(u); sans.push(m.san); fens.push(c.fen());
  }
  moves = ok;

  // reivindicações válidas, na ordem em que aconteceram
  const claims = cur.map((s) => s.claim).filter((x): x is Claim => !!x && x.n >= 0 && x.n <= moves.length).filter((cl) => {
    if (cl.kind === 'flag' || cl.kind === 'abandon') {
      const loser = cl.r === '1-0' ? 'b' : cl.r === '0-1' ? 'w' : null;
      const byColor = colorOf(meta, cl.by, g);
      // contra o adversário: só vale se ele não jogou depois
      if (byColor && loser && byColor !== loser) return cl.n === moves.length;
      if (cl.r === '1/2-1/2' && cl.kind === 'flag' && byColor && cl.n % 2 === (byColor === 'w' ? 1 : 0)) return cl.n === moves.length;
    }
    return true;
  }).sort((a, b) => a.n - b.n || (a.by < b.by ? -1 : 1));

  let result: GameView['result'] = null;
  const first = claims[0];
  const rules = (n: number) => {
    const cc = new Chess(fens[n]);
    const r = gameResultText(cc);
    return r.result === '*' ? null : r;
  };
  if (first && first.n < moves.length) {
    // a reivindicação veio antes dos lances seguintes (que não valem)
    moves = moves.slice(0, first.n); sans.length = first.n; fens.length = first.n + 1;
    result = { r: first.r, why: first.why, kind: first.kind, by: first.by };
  } else {
    const nat = rules(moves.length);
    if (nat) result = { r: nat.result as ResultCode, why: nat.reason, kind: 'rules' };
    else if (first) result = { r: first.r, why: first.why, kind: first.kind, by: first.by };
  }
  const turn = (fens[fens.length - 1].split(' ')[1] as 'w' | 'b');
  return { g, moves, sans, fens, turn, result };
}

// ---------------------------------------------------------------- a sala (conexão + estado)

export type Phase = 'connecting' | 'error' | 'notfound' | 'closed' | 'joining' | 'waiting' | 'playing' | 'over';
export type Role = 'host' | 'guest' | 'spectator';

export interface ClockView { w: number; b: number; running: 'w' | 'b' | null; since: number }
export interface ChatLine { n: number; from: string; text: string; /** reação rápida (não texto livre) */ quick?: boolean }

/** Tamanho máximo de uma mensagem do chat. */
export const CHAT_MAX = 200;

/** Limpa o texto do chat: sem caracteres de controle, espaços juntos, no máximo CHAT_MAX. */
export function cleanChat(t: string): string {
  // eslint-disable-next-line no-control-regex
  return t.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
}
export interface RoomSnap {
  phase: Phase;
  conn: MqttStatus;
  error?: string;
  code: string;
  broker: Broker;
  role: Role | null;
  meta: Meta | null;
  me: Player;
  myColor: 'w' | 'b' | null;
  white: Player | null;
  black: Player | null;
  opp: Player | null;
  game: GameView | null;
  clock: ClockView | null;
  oppOnline: boolean;
  oppSeen: number;
  drawOffer: 'none' | 'mine' | 'theirs';
  rematch: 'none' | 'mine' | 'theirs';
  chat: ChatLine[];
  lastMoveAt: number;
  /** você criou a sala (escolhe quem joga ao fim de cada partida) */
  owner: boolean;
  /** para o dono: quem pode jogar a próxima (jogadores, você e quem está assistindo) */
  people: Player[];
  /** quem está assistindo agora (você incluído, se estiver assistindo) */
  watchers: Player[];
}

export const REACTIONS = ['Olá!', 'Boa jogada!', 'Ops…', 'Ufa…', 'Boa partida!', 'Obrigado!', 'Revanche?', 'Que jogo!'];

export interface CreateOpts { tc: TC | null; color: 'w' | 'b' | 'r'; listed: boolean }

const HB_MS = 5000;
const ONLINE_MS = 15000;
const TURN_KEY = 'xadrez-tutor:online-turn';

export class Room {
  readonly code: string;
  readonly broker: Broker;
  private mq: Mqtt;
  private me: Player;
  private meta: Meta | null = null;
  private join: Player | null = null;
  private mine: PState | null = null;
  private theirs = new Map<string, PState>();
  private seen = new Map<string, number>();
  private chat: ChatLine[] = [];
  private chatN = 0;
  private chatIds = new Set<string>();
  private sent: number[] = [];
  private declined = -1;
  private conn: MqttStatus = 'connecting';
  private error: string | undefined;
  private notFound = false;
  private hbTimer = 0;
  private tickTimer = 0;
  private lobbyTimer = 0;
  /** última atividade conhecida nesta sala (entrar, chat, regras); os lances vêm dos estados */
  private act = Date.now();
  private foundTimer = 0;
  private joinSent = 0;
  private lastLen = -1;
  private lastG = -1;
  private lastMoveAt = Date.now();
  private turnSince = Date.now();
  private disposed = false;
  private onlineAt = 0;
  private memo: { key: string; game: GameView } | null = null;
  private onChange: (s: RoomSnap) => void;
  private onEvent?: (e: RoomEvent) => void;
  private rtcSubs = new Set<(from: string, d: any) => void>();
  /** quem está na sala (espectadores dão sinal de vida com o próprio perfil) */
  private people = new Map<string, Player>();

  private constructor(code: string, me: Player, mq: Mqtt | null, onChange: (s: RoomSnap) => void, onEvent?: (e: RoomEvent) => void, meta?: Meta) {
    this.code = code;
    this.broker = brokerFor(code);
    this.me = me;
    this.onChange = onChange;
    this.onEvent = onEvent;
    if (meta) { this.meta = meta; this.mine = this.fresh(0); }
    this.mq = mq ?? new Mqtt({ url: this.broker.url, onStatus: (s, i) => this.status(s, i), onMessage: (m) => this.message(m.topic, m.payload, m.retain) });
    if (mq) mq.setHandlers((s, i) => this.status(s, i), (m) => this.message(m.topic, m.payload, m.retain));
    this.mq.subscribe(`${PREFIX}/r/${code}/#`, 1);
    this.hbTimer = window.setInterval(() => this.heartbeat(), HB_MS);
    this.tickTimer = window.setInterval(() => this.tick(), 250);
    active = this;
    if (mq) this.status(mq.status);
    else this.emit();
  }

  /** A tela da sala assume os avisos (a sala criada na tela anterior continua a mesma conexão). */
  listen(onChange: (s: RoomSnap) => void, onEvent?: (e: RoomEvent) => void) {
    this.onChange = onChange;
    this.onEvent = onEvent;
    this.emit();
  }

  retryNow() { this.mq.retryNow(); }
  get isDisposed() { return this.disposed; }

  /** Entra (ou volta) numa sala existente. */
  static open(code: string, me: Player, onChange: (s: RoomSnap) => void, onEvent?: (e: RoomEvent) => void) {
    return new Room(code, me, null, onChange, onEvent);
  }

  /** Cria uma sala: tenta os brokers em ordem até um responder. */
  static async create(me: Player, opts: CreateOpts, onChange: (s: RoomSnap) => void, onEvent?: (e: RoomEvent) => void): Promise<Room> {
    const list = brokers();
    let lastErr = '';
    for (let i = 0; i < list.length; i++) {
      const code = newCode(i);
      // sem "testamento" apagando a sala da lista: se o dono cair, quem joga continua renovando
      // a entrada (e ela expira sozinha em 2,5 min se todos sumirem)
      const mq = new Mqtt({ url: list[i].url });
      try {
        await Promise.race([mq.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('tempo esgotado')), 7000))]);
      } catch (e) {
        lastErr = (e as Error).message;
        mq.close({ graceful: false });
        continue;
      }
      const hostColor = opts.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : opts.color;
      const meta: Meta = { v: 1, code, host: me, guest: null, tc: opts.tc, hostColor, colorChoice: opts.color, listed: opts.listed, created: Date.now() };
      return new Room(code, me, mq, onChange, onEvent, meta);
    }
    throw new Error(lastErr || 'sem conexão');
  }

  // ------------------------------------------------ conexão

  private status(s: MqttStatus, info?: string) {
    this.conn = s;
    if (s === 'offline' && info) this.error = info;
    if (s === 'online') {
      this.error = undefined;
      this.onlineAt = Date.now();
      // sem resposta da sala alguns segundos depois de conectar: o código não existe
      if (!this.meta && !this.foundTimer) this.foundTimer = window.setTimeout(() => { this.notFound = !this.meta; this.emit(); }, 5000);
      // republica o que é seu (se o broker reiniciou, a sala volta a existir)
      if (this.meta && this.isOwner()) this.publishMeta();
      if (this.mine) this.publishMine();
      this.publishLobby();
      this.heartbeat();
    }
    this.emit();
  }

  private topic(x: string) { return `${PREFIX}/r/${this.code}/${x}`; }

  private message(topic: string, payload: string, retained = false) {
    if (this.disposed) return;
    const base = `${PREFIX}/r/${this.code}/`;
    if (!topic.startsWith(base)) return;
    const k = topic.slice(base.length);
    if (k === 'm') {
      const m = payload ? parseMeta(payload) : null;
      if (!m || m.code !== this.code) return;
      // o anfitrião é a fonte dos dados da sala: ignora o eco antigo de uma versão já superada
      if (this.meta && this.isOwner() && m.guest === null && this.meta.guest) return;
      const first = !this.meta;
      this.meta = m;
      this.adopt();
      if (first) this.heartbeat(); // quem chega para assistir aparece logo para o dono
      this.notFound = false;
      if (!retained && m.host.id !== this.me.id) this.seen.set(m.host.id, Date.now()); // o anfitrião está aí agora
      // acabou de ser aceito (mensagem ao vivo): não há estado seu guardado de antes
      if (!retained && this.role() === 'guest' && !this.mine) { this.mine = this.fresh(0); this.publishMine(); this.heartbeat(); }
    } else if (k === 'j') {
      try {
        const j = payload ? JSON.parse(payload) : null;
        if (j && okPlayer(j.player)) { this.join = j.player; if (!retained) this.seen.set(j.player.id, Date.now()); }
      } catch { /* */ }
    } else if (k.startsWith('s/')) {
      const st = payload ? parseState(payload) : null;
      if (!st || st.id !== k.slice(2)) return;
      if (st.id === this.me.id) {
        // o seu estado guardado no broker (de outra sessão/aparelho) vale se for mais novo
        if (!this.mine || st.t > this.mine.t) this.mine = st;
      } else {
        this.theirs.set(st.id, st);
        if (!retained) this.seen.set(st.id, Date.now());
      }
    } else if (k === 'v') {
      // sinalização do chat de voz (WebRTC): só entre os dois jogadores, endereçada a você
      if (retained || payload.length > 20000) return;
      try {
        const v = JSON.parse(payload);
        if (!v || !isStr(v.from, 40) || v.from === this.me.id || v.to !== this.me.id || !this.isPlayer(v.from)) return;
        this.seen.set(v.from, Date.now());
        for (const f of this.rtcSubs) f(v.from, v.d);
      } catch { /* */ }
      return;
    } else if (k === 'e') {
      try {
        const e = JSON.parse(payload);
        if (!e || !isStr(e.from, 40) || e.from === this.me.id) return;
        const before = this.seen.get(e.from) ?? 0;
        this.seen.set(e.from, e.k === 'bye' ? 0 : Date.now());
        if (e.k === 'hb' && okPlayer(e.p) && e.p.id === e.from) {
          // alguém começou a assistir agora (não estava na sala há pouco)
          const fresh = !this.people.has(e.from) || Date.now() - before > ONLINE_MS;
          this.people.set(e.from, e.p);
          if (fresh && !this.isPlayer(e.from)) this.onEvent?.({ k: 'watch', who: e.p });
        }
        if (e.k === 'say' && isNum(e.i) && REACTIONS[e.i]) this.pushChat(e.from, REACTIONS[e.i], true);
        else if (e.k === 'emo' && isStr(e.a, 12) && ROOM_EMOTES.includes(e.a) && this.isPlayer(e.from) && e.from !== this.me.id) this.onEvent?.({ k: 'emote', id: e.from, a: e.a });
        else if (e.k === 'txt' && isStr(e.t, CHAT_MAX * 2) && isStr(e.id, 20) && this.isPlayer(e.from) && !this.chatIds.has(e.id)) {
          // só os dois jogadores escrevem; o QoS 1 pode entregar repetido
          this.chatIds.add(e.id);
          const t = cleanChat(e.t);
          if (t) this.pushChat(e.from, t);
        }
        else if (e.k === 'decline') this.onEvent?.({ k: 'declined' });
        else if (e.k === 'bye') this.onEvent?.({ k: 'left', id: e.from });
      } catch { return; }
    }
    this.react();
    this.emit();
  }

  // ------------------------------------------------ papéis e estados

  /** 'host'/'guest' = você joga (1º/2º lugar); 'spectator' = assiste; null = ainda entrando. */
  role(): Role | null {
    const m = this.meta;
    if (!m) return null;
    const [a, b] = seatsOf(m);
    if (a.id === this.me.id) return 'host';
    if (b?.id === this.me.id) return 'guest';
    if (!b) return null; // ainda entrando
    return 'spectator';
  }

  /** Quem criou a sala: aceita quem entra e escolhe quem joga. */
  isOwner() { return !!this.meta && this.meta.host.id === this.me.id; }

  /** Mesma conta em outro aparelho: assume o lugar (e a dona da sala) em vez de assistir. */
  private adopt() {
    const m = this.meta;
    const acct = this.me.acct;
    if (!m || !acct) return;
    const [a, b] = seatsOf(m);
    if ([a, b, m.host].some((p) => p?.id === this.me.id)) return;
    const hit = [a, b, m.host].find((p) => p && p.acct === acct);
    if (!hit) return;
    this.me = { ...this.me, id: hit.id };
    const st = this.theirs.get(hit.id);
    this.theirs.delete(hit.id);
    if (st && (!this.mine || st.t > this.mine.t)) this.mine = st;
    this.memo = null;
  }

  private fresh(g: number): PState {
    g = Math.max(g, this.meta?.g0 ?? 0);
    return { v: 1, id: this.me.id, g, moves: [], left: this.meta?.tc ? this.meta.tc.base : null, mt: Date.now(), claim: null, offer: null, t: Date.now() };
  }

  private publishMeta() {
    if (this.meta) this.mq.publish(this.topic('m'), JSON.stringify(this.meta), { retain: true, qos: 1 });
  }
  private publishMine() {
    if (!this.mine) return;
    this.mine.t = Math.max(Date.now(), this.mine.t + 1);
    this.mq.publish(this.topic('s/' + this.me.id), JSON.stringify(this.mine), { retain: true, qos: 1 });
  }
  /** A sala na lista pública: o dono e quem joga renovam a cada minuto (sala cheia aparece para assistir). */
  private publishLobby() {
    const m = this.meta;
    if (!m || this.disposed) return;
    const r = this.role();
    if (!this.isOwner() && r !== 'host' && r !== 'guest') return;
    const topic = `${PREFIX}/lobby/${this.code}`;
    clearTimeout(this.lobbyTimer);
    // jogo minimizado (aba escondida, app em segundo plano): não renova; a sala some sozinha da lista
    const away = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    if (m.listed && !m.closed && away) {
      this.lobbyTimer = window.setTimeout(() => this.publishLobby(), 60000);
    } else if (m.listed && !m.closed) {
      const [a, b] = seatsOf(m);
      const act = Math.max(this.act, lastInput, ...this.states().map((s) => s.mt));
      const e: LobbyEntry = { v: 1, code: this.code, host: m.host, tc: m.tc, color: m.colorChoice === 'r' ? 'r' : flip(m.hostColor), t: Date.now(), players: b ? [a, b] : [a], a: Math.min(act, Date.now()) };
      this.mq.publish(topic, JSON.stringify(e), { retain: true, qos: 1 });
      this.lobbyTimer = window.setTimeout(() => this.publishLobby(), 60000);
    } else if (this.isOwner()) {
      this.mq.publish(topic, '', { retain: true, qos: 1 });
    }
  }

  /** O jogo voltou para a tela: renova a sala na lista pública. */
  wake() { if (!this.disposed) this.publishLobby(); }

  /** Sinal de vida a cada 5 s. Quem não joga manda o próprio perfil (o dono vê quem está assistindo). */
  private heartbeat() {
    if (this.disposed || !this.meta) return;
    const r = this.role();
    const playing = r === 'host' || r === 'guest';
    this.mq.publish(this.topic('e'), JSON.stringify(playing ? { k: 'hb', from: this.me.id } : { k: 'hb', from: this.me.id, p: this.me }), { qos: 0 });
  }

  private pushChat(from: string, text: string, quick = false) {
    this.act = Date.now();
    this.chat = [...this.chat.slice(-59), { n: ++this.chatN, from, text, ...(quick ? { quick } : {}) }];
  }

  private isPlayer(id: string) {
    const m = this.meta;
    if (!m) return false;
    const [a, b] = seatsOf(m);
    return a.id === id || b?.id === id;
  }

  /** Limite anti-enxurrada: 5 mensagens a cada 10 s. */
  private flood(): boolean {
    const now = Date.now();
    this.sent = this.sent.filter((t) => now - t < 10000);
    if (this.sent.length >= 5) return true;
    this.sent.push(now);
    return false;
  }

  private oppId(): string | null {
    const m = this.meta;
    if (!m) return null;
    const r = this.role();
    const [a, b] = seatsOf(m);
    if (r === 'host') return b?.id ?? null;
    if (r === 'guest') return a.id;
    return null;
  }

  /** A partida atual (guardada enquanto os estados não mudam). */
  private game(): GameView | null {
    const m = this.meta;
    if (!m) return null;
    const [a, b] = seatsOf(m);
    if (!b) return null;
    const st = this.states();
    const key = a.id + b.id + (m.g0 ?? 0) + st.map((x) => x.id + ':' + x.t).join('|');
    if (this.memo?.key !== key) this.memo = { key, game: deriveGame(m, st) };
    return this.memo.game;
  }

  private states(): PState[] {
    const m = this.meta;
    if (!m) return [];
    const out: PState[] = [];
    for (const id of seatsOf(m).map((p) => p?.id)) {
      if (!id) continue;
      const s = id === this.me.id ? this.mine : this.theirs.get(id);
      if (s) out.push(s);
    }
    return out;
  }

  /** Reações automáticas a mudanças: aceitar quem entrou, avançar para a revanche, pedir para entrar. */
  private react() {
    const m = this.meta;
    if (!m || m.closed) return;
    const role = this.role();
    // dono: aceita o primeiro que pedir para entrar (a mesma conta em outro aparelho não conta)
    if (this.isOwner() && !m.guest && this.join && this.join.id !== m.host.id && !(this.join.acct && this.join.acct === m.host.acct)) {
      this.meta = { ...m, guest: this.join };
      this.publishMeta();
      this.publishLobby();
      this.heartbeat();
      this.onEvent?.({ k: 'joined', who: this.join });
      return;
    }
    // convidado: o anfitrião atualiza nome/visual se você mudou
    if (role === null && !m.guest && Date.now() - this.joinSent > 4000) {
      this.joinSent = Date.now();
      this.mq.publish(this.topic('j'), JSON.stringify({ player: this.me, t: Date.now() }), { retain: true, qos: 1 });
    }
    if ((role === 'host' || role === 'guest') && this.mine) {
      // o dono trocou quem joga: começa a partida nova
      if (this.mine.g < (m.g0 ?? 0)) { this.mine = this.fresh(m.g0 ?? 0); this.publishMine(); return; }
      const opp = this.theirs.get(this.oppId() ?? '');
      // o outro já está numa partida mais nova (revanche aceita)
      if (opp && opp.g > this.mine.g) { this.mine = this.fresh(opp.g); this.publishMine(); return; }
      const game = this.game();
      if (!game) return;
      // os dois pediram revanche
      if (game.result && opp && this.mine.g === game.g && opp.g === game.g && this.mine.offer?.k === 'rematch' && opp.offer?.k === 'rematch' && this.mine.offer.g === game.g && opp.offer.g === game.g) {
        this.mine = this.fresh(game.g + 1);
        this.publishMine();
      }
    }
  }

  // ------------------------------------------------ relógio

  private clockView(game: GameView): ClockView | null {
    const m = this.meta;
    if (!m?.tc) return null;
    const leftOf = (c: 'w' | 'b') => {
      const p = this.playerOf(c, game.g);
      const s = p ? (p.id === this.me.id ? this.mine : this.theirs.get(p.id)) : null;
      return s && s.g === game.g && s.left != null ? s.left : m.tc!.base;
    };
    const running = game.moves.length >= 2 && !game.result ? game.turn : null;
    const myColor = colorOf(m, this.me.id, game.g);
    let since = this.lastMoveAt;
    if (running && myColor) since = running === myColor ? this.turnSince : (this.mine?.mt ?? this.lastMoveAt);
    return { w: leftOf('w'), b: leftOf('b'), running, since };
  }

  /** Tempo restante agora. */
  static remaining(c: ClockView, color: 'w' | 'b', now = Date.now()) {
    return c.running === color ? c[color] - (now - c.since) : c[color];
  }

  private playerOf(color: 'w' | 'b', g: number): Player | null {
    const m = this.meta;
    if (!m) return null;
    const [a, b] = seatsOf(m);
    return colorOf(m, a.id, g) === color ? a : b;
  }

  /** Marca quando começou a sua vez (fica salvo para sobreviver a um recarregamento). */
  private trackTurn(game: GameView) {
    const n = game.moves.length;
    if (n === this.lastLen && game.g === this.lastG) return;
    this.lastLen = n; this.lastG = game.g;
    this.lastMoveAt = Date.now();
    const m = this.meta!;
    const myColor = colorOf(m, this.me.id, game.g);
    if (!myColor || game.turn !== myColor) return;
    try {
      const saved = JSON.parse(localStorage.getItem(TURN_KEY) || 'null');
      if (saved && saved.code === this.code && saved.g === game.g && saved.n === n) { this.turnSince = saved.since; return; }
    } catch { /* */ }
    this.turnSince = Date.now();
    try { localStorage.setItem(TURN_KEY, JSON.stringify({ code: this.code, g: game.g, n, since: this.turnSince })); } catch { /* */ }
  }

  private tick() {
    const m = this.meta;
    if (!m || this.disposed) return;
    const role = this.role();
    if (role !== 'host' && role !== 'guest') return;
    // voltando para a sala: espera o seu estado guardado chegar antes de criar um novo
    if (!this.mine && this.conn === 'online' && Date.now() - this.onlineAt > 1500) {
      this.mine = this.fresh(0);
      this.publishMine();
      this.react();
      this.emit();
    }
    if (!m.tc) return;
    const game = this.game();
    if (!game || game.result) return;
    const ck = this.clockView(game);
    if (!ck?.running || !this.mine) return;
    const myColor = colorOf(m, this.me.id, game.g)!;
    const left = Room.remaining(ck, ck.running);
    const fen = game.fens[game.fens.length - 1];
    if (ck.running === myColor && left <= 0) {
      // seu tempo acabou
      const r: ResultCode = canMate(fen, flip(myColor)) ? (myColor === 'w' ? '0-1' : '1-0') : '1/2-1/2';
      this.claim({ kind: 'flag', r, why: r === '1/2-1/2' ? 'tempo (sem material para mate)' : 'tempo', n: game.moves.length, by: this.me.id });
    } else if (ck.running !== myColor) {
      // o tempo do adversário acabou e ele não reclamou (pode estar sem conexão)
      const grace = this.oppOnline() ? 5000 : 2000;
      if (left <= -grace) {
        const r: ResultCode = canMate(fen, myColor) ? (myColor === 'w' ? '1-0' : '0-1') : '1/2-1/2';
        this.claim({ kind: 'flag', r, why: r === '1/2-1/2' ? 'tempo (sem material para mate)' : 'tempo', n: game.moves.length, by: this.me.id });
      }
    }
  }

  private oppOnline() {
    const id = this.oppId();
    return !!id && Date.now() - (this.seen.get(id) ?? 0) < ONLINE_MS;
  }

  // ------------------------------------------------ ações

  private claim(c: Claim) {
    if (!this.mine) return;
    this.mine = { ...this.mine, claim: c, offer: null };
    this.publishMine();
    this.emit();
  }

  private current(): { m: Meta; game: GameView; myColor: 'w' | 'b' } | null {
    const m = this.meta;
    const role = this.role();
    if (!m || !this.mine || (role !== 'host' && role !== 'guest') || !seatsOf(m)[1]) return null;
    const game = this.game();
    if (!game) return null;
    const myColor = colorOf(m, this.me.id, game.g);
    if (!myColor) return null;
    return { m, game, myColor };
  }

  move(uci: string): boolean {
    const cur = this.current();
    if (!cur || cur.game.result || cur.game.turn !== cur.myColor || !this.mine) return false;
    const c = new Chess(cur.game.fens[cur.game.fens.length - 1]);
    if (!playUci(c, uci)) return false;
    const n = cur.game.moves.length;
    let left = this.mine.g === cur.game.g ? this.mine.left : cur.m.tc?.base ?? null;
    if (cur.m.tc && left != null && n >= 2) {
      left = left - (Date.now() - this.turnSince) + cur.m.tc.inc;
      if (left - cur.m.tc.inc <= 0) { this.tick(); return false; } // estourou o tempo antes de jogar
    }
    const offer = this.mine.offer?.k === 'draw' && n - this.mine.offer.n <= 1 ? this.mine.offer : null;
    this.mine = { ...this.mine, g: cur.game.g, moves: [...cur.game.moves, uci], left, mt: Date.now(), offer };
    this.publishMine();
    this.emit();
    return true;
  }

  resign() {
    const cur = this.current();
    if (!cur || cur.game.result) return;
    this.claim({ kind: 'resign', r: cur.myColor === 'w' ? '0-1' : '1-0', why: 'abandono', n: cur.game.moves.length, by: this.me.id });
  }

  /** Antes de cada lado fazer o primeiro lance, dá para cancelar sem resultado. */
  abort() {
    const cur = this.current();
    if (!cur || cur.game.result || cur.game.moves.length >= 2) return;
    this.claim({ kind: 'abort', r: '*', why: 'cancelada', n: cur.game.moves.length, by: this.me.id });
  }

  claimAbandon() {
    const cur = this.current();
    if (!cur || cur.game.result || cur.game.turn === cur.myColor || this.oppOnline()) return;
    const r: ResultCode = cur.myColor === 'w' ? '1-0' : '0-1';
    this.claim({ kind: 'abandon', r, why: 'abandono (o adversário saiu)', n: cur.game.moves.length, by: this.me.id });
  }

  offerDraw() {
    const cur = this.current();
    if (!cur || cur.game.result || !this.mine) return;
    this.mine = { ...this.mine, offer: { k: 'draw', n: cur.game.moves.length } };
    this.publishMine();
    this.emit();
  }

  acceptDraw() {
    const cur = this.current();
    if (!cur || cur.game.result || this.drawState(cur.game) !== 'theirs') return;
    this.claim({ kind: 'agree', r: '1/2-1/2', why: 'acordo', n: cur.game.moves.length, by: this.me.id });
  }

  declineDraw() {
    const cur = this.current();
    const opp = this.theirs.get(this.oppId() ?? '');
    if (!cur || !opp || opp.offer?.k !== 'draw') return;
    this.declined = opp.offer.n;
    this.mq.publish(this.topic('e'), JSON.stringify({ k: 'decline', from: this.me.id }), { qos: 0 });
    this.emit();
  }

  rematch() {
    const cur = this.current();
    if (!cur || !cur.game.result || !this.mine) return;
    this.mine = { ...this.mine, g: cur.game.g, offer: { k: 'rematch', g: cur.game.g } };
    this.publishMine();
    this.react();
    this.emit();
  }

  /** Dono, sala ainda sem adversário: muda o relógio e a cor dele. */
  setOptions(tc: TC | null, color: 'w' | 'b' | 'r'): boolean {
    const m = this.meta;
    if (!m || !this.isOwner() || m.guest || m.p || !okTc(tc)) return false;
    const hostColor = color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
    this.meta = { ...m, tc, colorChoice: color, hostColor };
    this.memo = null;
    if (this.mine) { this.mine = this.fresh(this.mine.g); this.publishMine(); }
    this.publishMeta();
    this.publishLobby();
    this.emit();
    return true;
  }

  /** Dono, no fim da partida (ou antes do 1º lance): escolhe quem joga a próxima, a cor do 1º e o relógio (undefined = o mesmo). */
  setSeats(aId: string, bId: string, colorA: 'w' | 'b' | 'r', tc?: TC | null): boolean {
    const m = this.meta;
    if (!m || !this.isOwner() || aId === bId || (tc !== undefined && !okTc(tc))) return false;
    const game = this.game();
    if (game && !game.result && game.moves.length) return false;
    const pool = this.candidates();
    const A = pool.find((p) => p.id === aId), B = pool.find((p) => p.id === bId);
    if (!A || !B) return false;
    const g0 = (game?.g ?? m.g0 ?? 0) + 1;
    const c = colorA === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : colorA;
    this.meta = { ...m, p: [A, B], g0, hostColor: g0 % 2 === 0 ? c : flip(c), guest: m.guest ?? B, ...(tc !== undefined ? { tc } : {}) };
    this.memo = null;
    this.publishMeta();
    if (this.isPlayer(this.me.id)) { this.mine = this.fresh(g0); this.publishMine(); }
    this.publishLobby();
    this.heartbeat();
    this.emit();
    return true;
  }

  /** Quem pode jogar: quem está jogando, o dono e quem está assistindo agora. */
  private candidates(): Player[] {
    const m = this.meta;
    if (!m) return [];
    const out = new Map<string, Player>();
    const add = (p: Player | null | undefined) => { if (p && !out.has(p.id)) out.set(p.id, p); };
    const [a, b] = seatsOf(m);
    add(a); add(b);
    add(m.host.id === this.me.id ? this.me : m.host);
    const now = Date.now();
    for (const [id, p] of this.people) if (now - (this.seen.get(id) ?? 0) < 20000) add(p);
    return [...out.values()];
  }

  /** Mensagem de texto livre. Devolve false se não foi enviada (vazia, espectador ou rápido demais). */
  send(text: string): boolean {
    const t = cleanChat(text);
    if (!t || !this.isPlayer(this.me.id) || this.flood()) return false;
    const id = Math.random().toString(36).slice(2, 12);
    this.chatIds.add(id);
    this.mq.publish(this.topic('e'), JSON.stringify({ k: 'txt', t, id, from: this.me.id }), { qos: 1 });
    this.pushChat(this.me.id, t);
    this.emit();
    return true;
  }

  // ------------------------------------------------ chat de voz (sinalização)

  /** Quem é você e quem é o adversário (só para jogadores). */
  voicePeers(): { me: string; opp: string } | null {
    const opp = this.oppId();
    return this.isPlayer(this.me.id) && opp ? { me: this.me.id, opp } : null;
  }
  onRtc(f: (from: string, d: any) => void): () => void { this.rtcSubs.add(f); return () => { this.rtcSubs.delete(f); }; }
  sendRtc(d: unknown) {
    const p = this.voicePeers();
    if (!p || this.disposed) return;
    this.mq.publish(this.topic('v'), JSON.stringify({ from: p.me, to: p.opp, d }), { qos: 1 });
  }

  say(i: number) {
    if (!REACTIONS[i] || this.flood()) return;
    this.mq.publish(this.topic('e'), JSON.stringify({ k: 'say', i, from: this.me.id }), { qos: 0 });
    this.pushChat(this.me.id, REACTIONS[i], true);
    this.emit();
  }

  /** Animação da roleta: o adversário (e quem assiste) vê o seu Clawd fazer. */
  emote(a: string): boolean {
    if (!ROOM_EMOTES.includes(a) || this.flood()) return false;
    this.mq.publish(this.topic('e'), JSON.stringify({ k: 'emo', a, from: this.me.id }), { qos: 0 });
    return true;
  }

  /** Sai da sala. O anfitrião que sai antes de alguém entrar encerra a sala. */
  leave() {
    const m = this.meta;
    if (m && this.isOwner() && !m.guest) {
      this.meta = { ...m, closed: true };
      this.publishMeta();
      this.publishLobby();
    }
    this.mq.publish(this.topic('e'), JSON.stringify({ k: 'bye', from: this.me.id }), { qos: 0 });
    this.dispose();
  }

  /** Fecha a conexão (sem encerrar a sala: dá para voltar depois). */
  dispose() {
    if (this.disposed) return;
    const m = this.meta;
    // sala na lista pública: some da lista enquanto você não está nela
    if (m && m.listed && !m.guest && this.isOwner()) this.mq.publish(`${PREFIX}/lobby/${this.code}`, '', { retain: true, qos: 1 });
    this.disposed = true;
    clearInterval(this.hbTimer); clearInterval(this.tickTimer); clearTimeout(this.lobbyTimer); clearTimeout(this.foundTimer);
    this.mq.close();
    if (active === this) active = null;
  }

  // ------------------------------------------------ retrato para a interface

  private drawState(game: GameView): 'none' | 'mine' | 'theirs' {
    if (game.result) return 'none';
    const n = game.moves.length;
    const opp = this.theirs.get(this.oppId() ?? '');
    if (opp && opp.g === game.g && opp.offer?.k === 'draw' && n - opp.offer.n <= 1 && opp.offer.n !== this.declined) return 'theirs';
    if (this.mine && this.mine.g === game.g && this.mine.offer?.k === 'draw' && n - this.mine.offer.n <= 1) return 'mine';
    return 'none';
  }

  snapshot(): RoomSnap {
    const m = this.meta;
    const role = this.role();
    let phase: Phase;
    let game: GameView | null = null;
    if (!m) phase = this.notFound ? 'notfound' : this.conn === 'offline' && this.error ? 'error' : 'connecting';
    else if (m.closed && !m.guest) phase = 'closed';
    else if (!seatsOf(m)[1]) phase = role === 'host' ? 'waiting' : 'joining';
    else {
      game = this.game()!;
      this.trackTurn(game);
      phase = game.result ? 'over' : 'playing';
      if (role === null) phase = 'joining';
    }
    const g = game?.g ?? 0;
    const myColor = m ? colorOf(m, this.me.id, g) : null;
    const seats = m ? seatsOf(m) : null;
    const white = seats ? (colorOf(m!, seats[0].id, g) === 'w' ? seats[0] : seats[1]) : null;
    const black = seats ? (colorOf(m!, seats[0].id, g) === 'b' ? seats[0] : seats[1]) : null;
    const oppId = this.oppId();
    const opp = seats && oppId ? (oppId === seats[0].id ? seats[0] : seats[1]) : null;
    const oppState = oppId ? this.theirs.get(oppId) : undefined;
    let rematch: RoomSnap['rematch'] = 'none';
    if (game?.result) {
      if (this.mine?.offer?.k === 'rematch' && this.mine.offer.g === game.g) rematch = 'mine';
      else if (oppState?.offer?.k === 'rematch' && oppState.offer.g === game.g) rematch = 'theirs';
    }
    return {
      phase, conn: this.conn, error: this.error, code: this.code, broker: this.broker, role, meta: m, me: this.me,
      myColor, white, black, opp, game, clock: game ? this.clockView(game) : null,
      oppOnline: this.oppOnline(), oppSeen: oppId ? this.seen.get(oppId) ?? 0 : 0,
      drawOffer: game ? this.drawState(game) : 'none', rematch, chat: this.chat, lastMoveAt: this.lastMoveAt,
      owner: this.isOwner(), people: this.isOwner() ? this.candidates() : [],
      watchers: this.watchers(role),
    };
  }

  /** Espectadores com sinal de vida recente (a mesma conta em dois aparelhos conta uma vez). */
  private watchers(role: Role | null): Player[] {
    if (!this.meta) return [];
    const now = Date.now();
    const out = new Map<string, Player>();
    if (role === 'spectator') out.set(this.me.acct ?? this.me.id, this.me);
    for (const [id, p] of this.people) {
      if (this.isPlayer(id) || now - (this.seen.get(id) ?? 0) >= ONLINE_MS) continue;
      const k = p.acct ?? id;
      if (!out.has(k)) out.set(k, p);
    }
    return [...out.values()];
  }

  private emit() {
    if (!this.disposed) this.onChange(this.snapshot());
  }
}

export type RoomEvent = { k: 'joined'; who: Player } | { k: 'declined' } | { k: 'left'; id: string } | { k: 'watch'; who: Player } | { k: 'emote'; id: string; a: string };

/** Animações da roleta que a sala aceita (as outras são ignoradas). */
export const ROOM_EMOTES = ['greet', 'yay', 'wait', 'error', 'asleep', 'shades', 'angry', 'ponder', 'laugh', 'cry', 'love', 'gg'];

/** A sala aberta agora (a tela de criar passa a conexão para a tela da sala). */
let active: Room | null = null;
export function takeRoom(code: string): Room | null {
  return active && active.code === code && !active.isDisposed ? active : null;
}

function okPlayerExport(p: unknown): p is Player { return okPlayer(p); }
export { okPlayerExport as isPlayer };
