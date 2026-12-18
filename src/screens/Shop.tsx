// Lojinha: gasta as moedas ganhas jogando em skins, tabuleiros, sons, comemorações e efeitos.
import { useState } from 'preact/hooks';
import { ALL_DONE_BONUS, WEEK_CHEST } from '../data/daily';
import { useStore, type State } from '../store';
import { go, toast, Modal } from '../ui/common';
import { Clawd } from '../ui/pixel';
import { Px } from '../ui/px';
import { pieceSvg } from '../ui/pieces';
import { CoinIcon } from '../ui/Coins';
import { WinFx } from '../ui/EndGame';
import { previewPack, previewCheck, sfx, emoteSound, skinSound, skinHasSound, fxSound } from '../ui/sound';
import { tutorLook } from '../tutor/persona';
import { BOTS } from '../data/bots';
import { NeonPicker } from '../ui/Neon';
import {
  ITEMS, KINDS, RARITY, COIN, WELCOME, winCoins, coinBalance, coinParts, isOwned, buy, equip, unequip, inUse,
  type ItemKind, type ShopItem,
  EMOTE_ANIM, FREE_WHEEL, WHEEL_BY, WHEEL_MAX, wheelOf, toggleWheel,
} from '../data/shop';

const BOARD_PREVIEW: (string | null)[] = [null, 'bn', null, null, null, null, 'bp', null, null, 'wp', null, null, 'wn', null, null, null];

function Preview({ it, s, playing }: { it: ShopItem | { kind: ItemKind; key: string }; s: State; playing?: boolean }) {
  const me = s.online.color;
  switch (it.kind) {
    case 'skin': return <Clawd mood="happy" color={me} acc={it.key as any} fit />;
    case 'board':
      return (
        <div class={`board theme-${it.key} shop-board`}>
          {BOARD_PREVIEW.map((p, i) => (
            <div key={i} class={`sq ${(Math.floor(i / 4) + i) % 2 ? 'dark' : 'light'}`}>
              {p && <div class={`piece ${p[0]}`} dangerouslySetInnerHTML={{ __html: pieceSvg(p[0], p[1]) }} />}
            </div>
          ))}
        </div>
      );
    case 'sound':
    case 'check':
      return (
        <div class={`sound-prev${playing ? ' on' : ''}`} aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ animationDelay: `${i * 0.12}s` }} />)}
        </div>
      );
    case 'emote':
      return <div class={`emote emote-${it.key}`}><Clawd mood={it.key ? 'happy' : 'cheer'} anim={EMOTE_ANIM[it.key]} color={me} acc={s.online.acc} fit="auto" /></div>;
    case 'hello':
      return <div class="emote"><Clawd mood="idle" anim={it.key ? 'greet' : undefined} color={me} acc={s.online.acc} fit="auto" /></div>;
    case 'wheel':
      return <div class="emote"><Clawd mood="idle" anim={WHEEL_BY[it.key]?.anim} color={me} acc={s.online.acc} fit="auto" /></div>;
    case 'fx':
      return <div class="fx-box"><WinFx kind={it.key || undefined} contained /></div>;
  }
}

/** O item que já vem com o jogo, para voltar ao padrão. */
const DEFAULTS: Partial<Record<ItemKind, { n: string; d: string }>> = {
  board: { n: 'Claude', d: 'o tabuleiro de sempre' },
  sound: { n: 'Madeira', d: 'o som de sempre' },
  check: { n: 'Clássico', d: 'o xeque de sempre' },
  emote: { n: 'Braços pra cima', d: 'a comemoração de sempre' },
  fx: { n: 'Confete', d: 'o efeito de sempre' },
  hello: { n: 'Nenhuma', d: 'começa a partida sem acenar' },
};
const defaultInUse = (k: ItemKind, s: State) =>
  k === 'board' ? s.settings.board === 'claude' : k === 'sound' ? !s.settings.soundPack : k === 'check' ? !s.settings.checkPack : k === 'emote' ? !s.settings.emote : k === 'fx' ? !s.settings.winFx : k === 'hello' ? !s.settings.hello : false;

export function Shop({ kind: k }: { kind?: string }) {
  const s = useStore();
  // o xeque fica dentro de "Sons", numa seção separada (o link antigo loja/check cai lá)
  const kind: ItemKind = k === 'check' ? 'sound' : k === 'hello' ? 'wheel' : (KINDS.find((x) => x.k === k)?.k) ?? 'skin';
  const [confirm, setConfirm] = useState<ShopItem | null>(null);
  const [how, setHow] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const bal = coinBalance(s);
  const look = tutorLook();
  const hear = (kind: ItemKind, key: string | undefined) => {
    if (kind === 'check') previewCheck(key); else previewPack(key);
    const tag = `${kind}:${key ?? ''}`;
    setPlaying(tag);
    setTimeout(() => setPlaying((p) => (p === tag ? null : p)), 1700);
  };
  const doBuy = (it: ShopItem) => {
    const r = buy(it.id);
    setConfirm(null);
    if (r === 'ok') { sfx.coin(); toast(`${it.n}: comprado e já em uso!`); }
    else if (r === 'poor') toast('Moedas insuficientes.');
  };

  const wheelBtn = (key: string, on: boolean) => (
    <button class={`si-btn ${on ? 'using' : 'use'}`} onClick={() => {
      const r = toggleWheel(key);
      if (r === 'full') toast(`Já tem ${WHEEL_MAX} emotes equipados: tire um antes.`);
      else if (r === 'added') emoteSound(WHEEL_BY[key]!.anim);
    }} title={on ? 'Desequipar' : 'Equipar'}>{on ? '✓ equipado' : 'Equipar'}</button>
  );
  const inWheel = wheelOf(s).map((w) => w.id);

  function grid(kind: ItemKind) {
    const items = ITEMS.filter((i) => i.kind === kind);
    const audible = kind === 'sound' || kind === 'check';
    return (
      <div class={`shop-grid k-${kind}`}>
        {kind === 'wheel' && FREE_WHEEL.map((w) => (
          <div key={w.id} class="shop-item free">
            <button class="si-prev" onClick={() => emoteSound(w.anim)} aria-label={`Ouvir ${w.n}`}><Preview it={{ kind: 'wheel', key: w.id }} s={s} /></button>
            <div class="si-name"><b><Px n={w.ico} /> {w.n}</b><small>grátis · {w.d}</small></div>
            {wheelBtn(w.id, inWheel.includes(w.id))}
          </div>
        ))}
        {DEFAULTS[kind] && (
          <div class="shop-item free">
            <button class="si-prev" onClick={() => (audible ? hear(kind, undefined) : kind === 'fx' && fxSound(undefined))} aria-label={audible || kind === 'fx' ? 'Ouvir' : DEFAULTS[kind]!.n} tabIndex={audible || kind === 'fx' ? 0 : -1}>
              <Preview it={{ kind, key: kind === 'board' ? 'claude' : '' }} s={s} playing={playing === `${kind}:`} />
              {audible && <span class="si-play">▶ ouvir</span>}
            </button>
            <div class="si-name"><b>{DEFAULTS[kind]!.n}</b><small>grátis · {DEFAULTS[kind]!.d}</small></div>
            {defaultInUse(kind, s)
              ? <span class="si-btn using">✓ em uso</span>
              : <button class="si-btn use" onClick={() => unequip(kind)}>Usar</button>}
          </div>
        )}
        {items.map((it, i) => {
          const own = isOwned(it.id, s), using = own && inUse(it, s), rar = RARITY[it.r];
          const short = it.price - bal;
          const head = kind === 'skin' && (i === 0 || it.cl !== items[i - 1].cl)
            ? <h3 key={`h-${i}`} class="shop-sub">{it.cl ? 'Clássicas' : 'Novas, desenhadas à mão'}</h3> : null;
          return [head, (
            <div key={it.id} class={`shop-item r-${it.r}${own ? ' own' : ''}`} style={{ '--rar': rar.color }}>
              <button class="si-prev" onClick={() => {
                if (audible) return hear(kind, it.key);
                if (kind === 'skin') skinSound(it.key);
                if (kind === 'wheel') emoteSound(WHEEL_BY[it.key]!.anim);
                if (kind === 'fx') fxSound(it.key);
                if (!own) setConfirm(it);
              }} aria-label={audible ? `Ouvir ${it.n}` : it.n}>
                <Preview it={it} s={s} playing={playing === `${kind}:${it.key}`} />
                {audible && <span class="si-play">▶ ouvir</span>}
              </button>
              <div class="si-name"><b>{kind === 'wheel' && <><Px n={WHEEL_BY[it.key]!.ico} /> </>}{it.n}</b><small><span style={{ color: rar.color }}>{rar.name}</span>{kind === 'skin' && skinHasSound(it.key) ? ' · ♪ com som' : ''}{it.d ? ` · ${it.d}` : ''}</small></div>
              {kind === 'wheel' && own ? wheelBtn(it.key, using)
                : using ? <span class="si-btn using">✓ em uso</span>
                : own ? <button class="si-btn use" onClick={() => equip(it.id)}>Usar</button>
                : <button class={`si-btn buy${short > 0 ? ' poor' : ''}`} onClick={() => setConfirm(it)} title={short > 0 ? `Faltam ${short} moedas` : undefined}>
                    <CoinIcon /><b class="mono">{it.price}</b>
                  </button>}
            </div>
          )];
        })}
      </div>
    );
  }

  return (
    <div class="shop">
      <div class="kicker">gaste suas moedas</div>
      <section class="shop-head">
        <div class="shop-keeper" aria-hidden="true">
          <div class="awning" />
          <Clawd mood="happy" color={look.color} acc={look.acc} face={look.face} fit="auto" />
        </div>
        <div class="shop-title">
          <h1>Lojinha</h1>
          <p class="muted">Tudo desenhado à mão, pixel por pixel. As moedas vêm de jogar: bots, puzzles, aulas e partidas online.</p>
        </div>
        <div class="shop-wallet">
          <span class="sw-amt"><CoinIcon /><b class="mono">{bal}</b></span>
          <small>moedas</small>
          <button class="btn sm ghost" onClick={() => setHow(!how)} aria-expanded={how}>{how ? 'Fechar' : 'Como ganhar?'}</button>
        </div>
      </section>

      {how && <HowToEarn s={s} />}

      <nav class="play-tabs shop-tabs" aria-label="Categorias">
        {KINDS.filter((c) => c.k !== 'check').map((c) => {
          const all = ITEMS.filter((i) => i.kind === c.k || (c.k === 'sound' && i.kind === 'check'));
          const got = all.filter((i) => isOwned(i.id, s)).length;
          return (
            <a key={c.k} href={`#/loja/${c.k}`} class={c.k === kind ? 'on' : ''}>
              {c.n}<span class="tab-count">{got}/{all.length}</span>
            </a>
          );
        })}
      </nav>
      <p class="muted small" style={{ margin: '10px 2px 14px' }}>{KINDS.find((x) => x.k === kind)?.d}</p>

      {kind === 'sound' ? (
        <>
          <h3 class="shop-sub">Som das peças</h3>
          {grid('sound')}
          <h3 class="shop-sub" id="xeque">Xeque e xeque-mate</h3>
          <p class="muted small" style={{ margin: '-4px 2px 12px' }}>{KINDS.find((x) => x.k === 'check')?.d}</p>
          {grid('check')}
        </>
      ) : kind === 'wheel' ? (
        <>
          <div class="card wheel-now">
            <b>Equipados ({inWheel.length}/{WHEEL_MAX}):</b>
            <span class="wheel-now-list">{wheelOf(s).map((w, i) => <span key={w.id} title={w.n}><i>{i + 1}</i><Px n={w.ico} /> {w.n}</span>)}</span>
            <small class="muted">Na partida (contra bot ou online), toque no seu Clawd e escolha um emote. Online, o adversário vê.</small>
          </div>
          {grid('wheel')}
        </>
      ) : kind === 'board' ? (
        <>
          {grid('board')}
          {isOwned('board:neon', s) && (
            <div class="card neon-card">
              <b>Cores do Neon</b>
              <NeonPicker />
              <small class="muted">A prévia do Neon acima já muda junto. Vale para todas as partidas.</small>
            </div>
          )}
        </>
      ) : grid(kind)}

      {confirm && (
        <Modal onClose={() => setConfirm(null)}>
          <div class="buy-modal" style={{ '--rar': RARITY[confirm.r].color }}>
            <div class={`buy-prev k-${confirm.kind}`}><Preview it={confirm} s={s} /></div>
            <h3>{confirm.n}</h3>
            <p class="muted small">{RARITY[confirm.r].name}{confirm.d ? ` · ${confirm.d}` : ''}</p>
            {bal >= confirm.price ? (
              <>
                <p>Comprar por <b class="mono">{confirm.price}</b> moedas? Você fica com <b class="mono">{bal - confirm.price}</b>.</p>
                <div class="row" style={{ justifyContent: 'center', gap: 8, marginTop: 14 }}>
                  <button class="btn ghost" onClick={() => setConfirm(null)}>Agora não</button>
                  <button class="btn primary" onClick={() => doBuy(confirm)}><CoinIcon /> Comprar</button>
                </div>
              </>
            ) : (
              <>
                <p>Faltam <b class="mono">{confirm.price - bal}</b> moedas. Que tal uma partida?</p>
                <div class="row" style={{ justifyContent: 'center', gap: 8, marginTop: 14 }}>
                  <button class="btn ghost" onClick={() => setConfirm(null)}>Fechar</button>
                  <button class="btn" onClick={() => go('puzzles')}>Puzzles</button>
                  <button class="btn primary" onClick={() => go('jogar')}>Jogar</button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

function HowToEarn({ s }: { s: State }) {
  const p = coinParts(s);
  const lo = BOTS[0], hi = BOTS[BOTS.length - 1];
  const rows: [string, string, number][] = [
    ['Vitória contra bot', `${winCoins(lo.elo)} (${lo.name}) a ${winCoins(hi.elo)} (${hi.name}); empate vale metade`, p.bots],
    ['Puzzle resolvido', `${COIN.puzzle} cada (sem usar dica)`, p.puzzles],
    ['Estrela nas aulas', `${COIN.star} por estrela`, p.lessons],
    ['Partida online', `vitória ${COIN.onlineWin}, empate ${COIN.onlineDraw}`, p.online],
    ['Recorde da corrida', `${COIN.rushPoint} por ponto do seu recorde`, p.rush],
    ['Presente de boas-vindas', `${WELCOME}`, p.welcome],
  ];
  const jr = Object.entries(s.coinClaims ?? {}).reduce((t, [k, n]) => t + (/^jc?:/.test(k) ? n || 0 : 0), 0);
  rows.splice(1, 0, ['Jornada', '20 a 200 por fase, +10 e +15 pelas outras estrelas, bônus por capítulo', jr]);
  const td = Object.entries(s.coinClaims ?? {}).reduce((t, [k, n]) => t + (/^td(all|w)?:/.test(k) ? n || 0 : 0), 0);
  rows.splice(2, 0, ['Treino do dia', `10 a 15 por missão, +${ALL_DONE_BONUS} ao fechar as três, +${WEEK_CHEST} no baú da semana`, td]);
  if (p.extra - jr - td) rows.push(['Outros prêmios', 'presentes', p.extra - jr - td]);
  return (
    <div class="card how-earn">
      <table>
        <thead><tr><th>Como</th><th>Quanto</th><th class="num">Você ganhou</th></tr></thead>
        <tbody>
          {rows.map(([a, b, n]) => <tr key={a}><td><b>{a}</b></td><td class="muted">{b}</td><td class="num mono">{n}</td></tr>)}
        </tbody>
      </table>
      <p class="muted small" style={{ marginTop: 8 }}>As moedas ficam na sua conta e aparecem em todos os aparelhos em que você entrar.</p>
    </div>
  );
}
