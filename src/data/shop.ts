import type { ClawdAnim } from '../ui/pixel';
// Moedas e lojinha.
// As moedas não são um contador solto: saem do que o jogador já fez (vitórias contra cada bot,
// puzzles, estrelas das lições, partidas online, recorde da corrida) mais os prêmios avulsos
// (`coinClaims`), menos o que já foi comprado (`owned`). Assim nada se perde nem duplica quando
// dois aparelhos se juntam na nuvem, e quem já jogava antes da loja começa com o saldo do que fez.

import { BOTS } from './bots';
import { RARITY, type Rarity } from './unlocks';
import { SHOP_SKINS, CLASSIC_SHOP } from '../ui/skins-shop';
import { getState, update, type State, type BoardTheme } from '../store';

/** 'hello' (Saudação) saiu da loja: o Aceno virou emote ('wheel'); fica o tipo para saves antigos */
export type ItemKind = 'skin' | 'board' | 'sound' | 'check' | 'emote' | 'fx' | 'hello' | 'wheel';
export interface ShopItem { id: string; kind: ItemKind; key: string; n: string; price: number; r: Rarity; d?: string; /** skin clássica */ cl?: boolean }

export const KINDS: { k: ItemKind; n: string; d: string }[] = [
  { k: 'skin', n: 'Skins', d: 'chapéus e enfeites para o seu Clawd' },
  { k: 'board', n: 'Tabuleiros', d: 'cores novas para as casas' },
  { k: 'sound', n: 'Sons', d: 'o barulho das peças e o som do xeque' },
  { k: 'check', n: 'Xeque', d: 'o som do xeque e do xeque-mate' },
  { k: 'emote', n: 'Comemorações', d: 'o que o Clawd faz quando você vence' },
  { k: 'fx', n: 'Efeitos', d: 'a festa na tela de vitória (cada uma com seu som)' },
  { k: 'wheel', n: 'Emotes', d: 'animações para usar durante a partida: toque no seu Clawd' },
];

const SKIN_PRICE: Record<string, [number, Rarity]> = {
  coelho: [120, 'comum'], abelha: [120, 'comum'], flores: [120, 'comum'], cauboi: [150, 'comum'], helice: [150, 'comum'],
  sombreiro: [180, 'rara'], mineiro: [180, 'rara'], bruxa: [200, 'rara'], cogumelo: [200, 'rara'],
  nuvem: [250, 'epica'], gatinho: [250, 'epica'], unicornio: [300, 'epica'],
  diamante: [600, 'lendaria'],
};

/** Tabuleiros da loja (cores: casa clara, casa escura). Os 5 primeiros do jogo são de graça. */
export const SHOP_BOARDS: { id: BoardTheme; n: string; l: string; d: string; price: number; r: Rarity; desc?: string }[] = [
  { id: 'menta', n: 'Menta', l: '#E6F2EA', d: '#6FA88A', price: 150, r: 'comum' },
  { id: 'rosa', n: 'Rosa', l: '#FBEAF0', d: '#D88CA3', price: 150, r: 'comum' },
  { id: 'oceano', n: 'Oceano', l: '#DDEBF5', d: '#5B8DB8', price: 200, r: 'rara' },
  { id: 'madeira', n: 'Madeira', l: '#EBCB9C', d: '#A8703F', price: 200, r: 'rara' },
  { id: 'noite', n: 'Noite', l: '#B9C2DA', d: '#47527A', price: 250, r: 'epica' },
  { id: 'neon', n: 'Neon', l: '#3A3354', d: '#1C1830', price: 400, r: 'lendaria', desc: 'brilha no escuro, e você escolhe as cores do neon' },
];

export const SOUND_PACKS: { id: string; n: string; d: string; price: number; r: Rarity }[] = [
  { id: 'chip', n: '8-bit', d: 'bipes de videogame antigo', price: 200, r: 'rara' },
  { id: 'bolha', n: 'Bolhas', d: 'cada lance faz "ploc"', price: 200, r: 'rara' },
  { id: 'pedra', n: 'Pedra', d: 'peças pesadas de mármore', price: 200, r: 'rara' },
  { id: 'gota', n: 'Gotas', d: 'pinga uma gotinha a cada lance', price: 150, r: 'comum' },
  { id: 'maquina', n: 'Máquina de escrever', d: 'tec-tec das teclas; plim no roque', price: 200, r: 'rara' },
  { id: 'xilo', n: 'Xilofone', d: 'cada lance é uma notinha', price: 250, r: 'rara' },
  { id: 'vidro', n: 'Cristal', d: 'tilintar de sininho', price: 250, r: 'epica' },
  { id: 'metal', n: 'Ferro', d: 'peças de metal: clanc! na captura', price: 300, r: 'epica' },
  { id: 'espaco', n: 'Espacial', d: 'bipes de nave e raio laser na captura', price: 400, r: 'lendaria' },
];

export const CHECK_PACKS: { id: string; n: string; d: string; price: number; r: Rarity }[] = [
  { id: 'tambor', n: 'Tambor', d: 'batuque no xeque, rufar e prato no mate', price: 150, r: 'comum' },
  { id: 'sino', n: 'Sino', d: 'plim no xeque, sinos e gongo no mate', price: 200, r: 'rara' },
  { id: 'sirene', n: 'Sirene 8-bit', d: 'alarme no xeque, explosão no mate', price: 200, r: 'rara' },
  { id: 'apito', n: 'Apito', d: 'apito de juiz no xeque; três apitos no mate', price: 150, r: 'comum' },
  { id: 'laser', n: 'Laser', d: 'piu-piu no xeque, raio carregado no mate', price: 200, r: 'rara' },
  { id: 'trovao', n: 'Trovão', d: 'estalo de raio no xeque, trovoada no mate', price: 250, r: 'rara' },
  { id: 'fanfarra', n: 'Fanfarra', d: 'tá-dá no xeque, fanfarra inteira no mate', price: 300, r: 'epica' },
  { id: 'magia', n: 'Magia', d: 'brilho mágico no xeque, feitiço explodindo no mate', price: 300, r: 'epica' },
  { id: 'espada', n: 'Espada', d: 'tlim de espada; golpe final no mate', price: 400, r: 'lendaria' },
  { id: 'dragao', n: 'Dragão', d: 'rugido no xeque; rugido e labareda no mate', price: 450, r: 'lendaria' },
];

export const EMOTES: { id: string; n: string; d: string; price: number; r: Rarity }[] = [
  { id: 'pulinho', n: 'Pulinhos', d: 'pula de alegria', price: 100, r: 'comum' },
  { id: 'danca', n: 'Dancinha', d: 'requebra para os lados', price: 200, r: 'rara' },
  // (ids antigos mantidos para quem já comprou)
  { id: 'giro', n: 'Torcida', d: 'soca o ar com os dois braços', price: 250, r: 'epica' },
  { id: 'mortal', n: 'Festa', d: 'pulão com brilhos e comemoração', price: 400, r: 'lendaria' },
  { id: 'confete', n: 'Pula-pula', d: 'pulinhos alternando os braços, com confete', price: 300, r: 'epica' },
  { id: 'fone', n: 'Batidão', d: 'põe o fone e dança no ritmo', price: 450, r: 'lendaria' },
];
/** Comemorações que são animações do próprio Clawd (as outras são só CSS por cima do avatar). */
export const EMOTE_ANIM: Record<string, ClawdAnim> = { confete: 'done', fone: 'dance' };

/** Roleta de animações: toque no seu Clawd na partida e escolha uma (até 6 na roleta). */
export interface WheelEmote { id: string; n: string; anim: ClawdAnim; /** ícone de pixel (ui/px) */ ico: string; d: string; price: number; r: Rarity }
/** As que já vêm com o jogo. */
export const FREE_WHEEL: WheelEmote[] = [
  { id: 'boa', n: 'Boa!', anim: 'yay', ico: 'check', d: 'comemora o lance', price: 0, r: 'comum' },
  { id: 'hmm', n: 'Hmm?', anim: 'wait', ico: 'question', d: 'fica na dúvida', price: 0, r: 'comum' },
  { id: 'ops', n: 'Ops!', anim: 'error', ico: 'bang', d: 'leva um susto', price: 0, r: 'comum' },
];
export const WHEEL: WheelEmote[] = [
  { id: 'aceno', n: 'Aceno', anim: 'greet', ico: 'hand', d: 'dá oi com a mão (e acena sozinho quando a partida começa)', price: 150, r: 'comum' },
  { id: 'soneca', n: 'Soneca', anim: 'asleep', ico: 'zzz', d: 'cochila esperando o adversário', price: 100, r: 'comum' },
  { id: 'choro', n: 'Chorão', anim: 'cry', ico: 'tear', d: 'chora rios (e faz uma poça)', price: 150, r: 'comum' },
  { id: 'pensa', n: 'Pensante', anim: 'ponder', ico: 'bulb', d: 'pensa, pensa... e acende a lâmpada', price: 200, r: 'rara' },
  { id: 'risada', n: 'Risada', anim: 'laugh', ico: 'ha', d: 'cai na gargalhada: HA HA', price: 200, r: 'rara' },
  { id: 'amor', n: 'Apaixonado', anim: 'love', ico: 'heart', d: 'olhos de coração e coraçõezinhos', price: 200, r: 'rara' },
  { id: 'bravo', n: 'Bravo', anim: 'angry', ico: 'vein', d: 'fica vermelho, bate o pé e solta fumaça', price: 250, r: 'epica' },
  { id: 'gg', n: 'Placa GG', anim: 'gg', ico: 'gg', d: 'levanta a placa "GG"', price: 300, r: 'epica' },
  { id: 'oculos', n: 'Thug Life', anim: 'shades', ico: 'shades', d: 'os óculos escuros caem do céu e encaixam', price: 400, r: 'lendaria' },
];
export const WHEEL_BY: Record<string, WheelEmote | undefined> = Object.fromEntries([...FREE_WHEEL, ...WHEEL].map((w) => [w.id, w]));
export const WHEEL_MAX = 6;

export const WIN_FX: { id: string; n: string; d: string; price: number; r: Rarity }[] = [
  { id: 'coracoes', n: 'Corações', d: 'corações subindo', price: 200, r: 'rara' },
  { id: 'estrelas', n: 'Estrelas', d: 'estrelinhas piscando', price: 250, r: 'rara' },
  { id: 'fogos', n: 'Fogos', d: 'fogos de artifício', price: 300, r: 'epica' },
  { id: 'moedas', n: 'Chuva de moedas', d: 'moedas caindo do céu', price: 400, r: 'lendaria' },
];

export const ITEMS: ShopItem[] = [
  ...SHOP_SKINS.map((k) => { const [price, r] = SKIN_PRICE[k.id] ?? [150, 'comum' as Rarity]; return { id: `skin:${k.id}`, kind: 'skin' as const, key: k.id, n: k.n, price, r }; }),
  ...Object.entries(CLASSIC_SHOP).map(([key, [n, price]]) => ({ id: `skin:${key}`, kind: 'skin' as const, key, n, price, cl: true,
    r: (price >= 250 ? 'epica' : price >= 150 ? 'rara' : 'comum') as Rarity })),
  ...SHOP_BOARDS.map((b) => ({ id: `board:${b.id}`, kind: 'board' as const, key: b.id, n: b.n, price: b.price, r: b.r, d: b.desc })),
  ...SOUND_PACKS.map((x) => ({ id: `sound:${x.id}`, kind: 'sound' as const, key: x.id, n: x.n, price: x.price, r: x.r, d: x.d })),
  ...CHECK_PACKS.map((x) => ({ id: `check:${x.id}`, kind: 'check' as const, key: x.id, n: x.n, price: x.price, r: x.r, d: x.d })),
  ...EMOTES.map((x) => ({ id: `emote:${x.id}`, kind: 'emote' as const, key: x.id, n: x.n, price: x.price, r: x.r, d: x.d })),
  ...WIN_FX.map((x) => ({ id: `fx:${x.id}`, kind: 'fx' as const, key: x.id, n: x.n, price: x.price, r: x.r, d: x.d })),
  ...WHEEL.map((x) => ({ id: `wheel:${x.id}`, kind: 'wheel' as const, key: x.id, n: x.n, price: x.price, r: x.r, d: x.d })),
];
export const ITEM: Record<string, ShopItem | undefined> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export { RARITY };

/** Quem já usava uma skin clássica que passou a ser vendida continua com ela (de graça). */
export function keepClassics() {
  const s = getState();
  const used: (string | undefined)[] = [s.online.acc, ...Object.values(s.settings.skins ?? {}).map((k) => k?.acc)];
  const give = [...new Set(used)].filter((a): a is string => !!a && !!CLASSIC_SHOP[a] && !isOwned(`skin:${a}`, s));
  if (!give.length) return;
  update((x) => { x.owned = { ...(x.owned ?? {}) }; for (const a of give) x.owned[`skin:${a}`] = { t: Date.now(), c: 0 }; });
}

// ------------------------------------------------------------ quanto se ganha

/** Presente de boas-vindas (todo mundo começa com ele). */
export const WELCOME = 100;
/** Vitória contra um bot: mais forte, mais moedas (empate vale metade). */
export const winCoins = (elo: number) => 5 + Math.round(elo / 100);
export const COIN = { puzzle: 3, star: 5, onlineWin: 12, onlineDraw: 5, rushPoint: 2 };

/** Puzzles resolvidos (sem dica). */
export const solvedCount = (s: State) => Math.max(s.solvedMax ?? 0, s.puzzleHistory.reduce((n, p) => n + (p.ok ? 1 : 0), 0));

/** De onde vieram as moedas, por parte. */
export function coinParts(s: State) {
  let bots = 0;
  for (const [id, st] of Object.entries(s.botStats || {})) {
    const b = BOTS.find((x) => x.id === id);
    if (!b) continue;
    const w = winCoins(b.elo);
    bots += (st.w || 0) * w + (st.d || 0) * Math.ceil(w / 2);
  }
  const puzzles = solvedCount(s) * COIN.puzzle;
  const lessons = Object.values(s.lessons || {}).reduce((t, n) => t + (n || 0), 0) * COIN.star;
  const o = s.onlineStats ?? { w: 0, d: 0, l: 0 };
  const online = (o.w || 0) * COIN.onlineWin + (o.d || 0) * COIN.onlineDraw;
  const rush = (s.rushBest || 0) * COIN.rushPoint;
  const extra = Object.values(s.coinClaims ?? {}).reduce((t, n) => t + (n || 0), 0);
  return { welcome: WELCOME, bots, puzzles, lessons, online, rush, extra };
}

export const coinsEarned = (s: State) => Object.values(coinParts(s)).reduce((a, b) => a + b, 0);
export const coinsSpent = (s: State) => Object.values(s.owned ?? {}).reduce((t, o) => t + (o?.c || 0), 0);
/** Saldo (nunca negativo: duas compras em aparelhos diferentes ao mesmo tempo podem passar do saldo). */
export const coinBalance = (s: State) => Math.max(0, coinsEarned(s) - coinsSpent(s));

/** Guarda um prêmio avulso (uma vez por id). Devolve se era novo. */
export function claimCoins(id: string, n: number): boolean {
  if (getState().coinClaims?.[id] != null) return false;
  update((s) => { s.coinClaims = { ...(s.coinClaims ?? {}), [id]: n }; });
  return true;
}

// ------------------------------------------------------------ comprar e usar

export const isOwned = (id: string, s: State): boolean => !!s.owned?.[id] || (id === 'wheel:aceno' && !!s.owned?.['hello:aceno']);

export function buy(id: string): 'ok' | 'owned' | 'poor' | 'unknown' {
  const it = ITEM[id];
  const s = getState();
  if (!it) return 'unknown';
  if (isOwned(id, s)) return 'owned';
  if (coinBalance(s) < it.price) return 'poor';
  update((x) => { x.owned = { ...(x.owned ?? {}), [id]: { t: Date.now(), c: it.price } }; });
  equip(id);
  return 'ok';
}

/** Passa a usar o item (a skin vai para o seu Clawd). */
export function equip(id: string) {
  const it = ITEM[id];
  if (!it || !isOwned(id, getState())) return;
  update((s) => {
    switch (it.kind) {
      case 'skin': s.online = { ...s.online, acc: it.key as any }; break;
      case 'board': s.settings.board = it.key as BoardTheme; break;
      case 'sound': s.settings.soundPack = it.key; break;
      case 'check': s.settings.checkPack = it.key; break;
      case 'emote': s.settings.emote = it.key; break;
      case 'fx': s.settings.winFx = it.key; break;
      case 'hello': s.settings.hello = it.key; break;
      case 'wheel': {
        const w = wheelIds(s);
        if (!w.includes(it.key) && w.length < WHEEL_MAX) s.settings.wheel = [...w, it.key];
        break;
      }
    }
  });
}

// ------------------------------------------------------------ roleta

// quem comprou o Aceno quando ele era "Saudação" continua com ele
const ownsWheel = (id: string, s: State) => isOwned(`wheel:${id}`, s) || (id === 'aceno' && isOwned('hello:aceno', s));
const wheelOk = (id: string, s: State) => FREE_WHEEL.some((f) => f.id === id) || ownsWheel(id, s);
/** Os ids na roleta (na ordem). Sem escolha salva: as compradas (das mais caras), depois as grátis. */
export function wheelIds(s: State): string[] {
  const bought = WHEEL.filter((w) => ownsWheel(w.id, s)).sort((a, b) => b.price - a.price);
  const pick = s.settings.wheel ?? [...bought.map((w) => w.id), ...FREE_WHEEL.map((f) => f.id)];
  return [...new Set(pick)].filter((id) => WHEEL_BY[id] && wheelOk(id, s)).slice(0, WHEEL_MAX);
}
export const wheelOf = (s: State): WheelEmote[] => wheelIds(s).map((id) => WHEEL_BY[id]!);
/** Todas as que você tem (grátis + compradas). */
export const wheelOwned = (s: State): WheelEmote[] => [...FREE_WHEEL, ...WHEEL.filter((w) => ownsWheel(w.id, s))];
/** Põe ou tira da roleta. 'full' quando já tem 6. */
export function toggleWheel(id: string): 'added' | 'removed' | 'full' | 'no' {
  const s = getState();
  if (!wheelOk(id, s)) return 'no';
  const w = wheelIds(s);
  if (w.includes(id)) { update((x) => { x.settings.wheel = w.filter((k) => k !== id); }); return 'removed'; }
  if (w.length >= WHEEL_MAX) return 'full';
  update((x) => { x.settings.wheel = [...w, id]; });
  return 'added';
}

/** Volta para o padrão (o que já vem com o jogo). */
export function unequip(kind: ItemKind) {
  update((s) => {
    if (kind === 'sound') s.settings.soundPack = undefined;
    if (kind === 'check') s.settings.checkPack = undefined;
    if (kind === 'emote') s.settings.emote = undefined;
    if (kind === 'fx') s.settings.winFx = undefined;
    if (kind === 'hello') s.settings.hello = undefined;
    if (kind === 'board') s.settings.board = 'claude';
    if (kind === 'skin') s.online = { ...s.online, acc: 'none' };
    if (kind === 'wheel') s.settings.wheel = undefined;
  });
}

export function inUse(it: ShopItem, s: State): boolean {
  switch (it.kind) {
    case 'skin': return s.online.acc === it.key;
    case 'board': return s.settings.board === it.key;
    case 'sound': return s.settings.soundPack === it.key;
    case 'check': return s.settings.checkPack === it.key;
    case 'emote': return s.settings.emote === it.key;
    case 'fx': return s.settings.winFx === it.key;
    case 'hello': return s.settings.hello === it.key;
    case 'wheel': return wheelIds(s).includes(it.key);
  }
}

/** O que está em uso de verdade (um item que não foi comprado neste save vira o padrão). */
const usable = (kind: ItemKind, key: string | undefined, s: State) => (key && isOwned(`${kind}:${key}`, s) ? key : undefined);
export const shownBoard = (s: State): BoardTheme => (ITEM[`board:${s.settings.board}`] ? (usable('board', s.settings.board, s) as BoardTheme) ?? 'claude' : s.settings.board);
export const soundPack = (s: State) => usable('sound', s.settings.soundPack, s);
export const checkPack = (s: State) => usable('check', s.settings.checkPack, s);
export const emoteOf = (s: State) => usable('emote', s.settings.emote, s);
export const winFxOf = (s: State) => usable('fx', s.settings.winFx, s);
/** Com o Aceno na roleta, o seu Clawd acena sozinho quando a partida começa. */
export const helloOf = (s: State) => (wheelIds(s).includes('aceno') ? 'aceno' : undefined);
