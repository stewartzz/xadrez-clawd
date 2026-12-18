import { useEffect, useRef, useState } from 'preact/hooks';
import { Px } from '../ui/px';
import { useStore, update, exportData, importData, resetAll, type BoardTheme, type ThemeName } from '../store';
import { AccountCard } from '../ui/Account';
import { overwriteCloud } from '../sync/cloud';
import { Board, DRAW_COLORS, type DrawColor } from '../ui/Board';
import { Seg, Switch, Modal, toast, Icon, useRoute } from '../ui/common';
import { Clawd } from '../ui/pixel';
import { Bubble } from '../ui/Tutor';
import { sfx, tutorVoice, typeTick } from '../ui/sound';
import { saveFile } from '../native';
import type { Notation } from '../chess/util';
import { PERSONAS, persona, tutorLook, savedSkin } from '../tutor/persona';
import type { Accessory } from '../data/bots';
import { mv } from '../tutor/explain';
import { LOOK_COLORS } from './Online';
import { SKINS2 } from '../ui/skins2';
import { UNLOCKS, RARITY, isUnlocked, reqText, progress, statsOf } from '../data/unlocks';
import { UpdateCard } from '../ui/Update';
import { SHOP_SKINS } from '../ui/skins-shop';
import { NeonPicker } from '../ui/Neon';
import { DmSettings } from '../ui/DmNotify';
import { SHOP_BOARDS, SOUND_PACKS, CHECK_PACKS, ITEM, isOwned, soundPack, checkPack } from '../data/shop';
import { CoinIcon } from '../ui/Coins';
import { previewPack, previewCheck } from '../ui/sound';

const SKINS: { a: Accessory; n: string }[] = [
  { a: 'none', n: 'sem acessório' }, { a: 'gentleman', n: 'monóculo e bigode' }, { a: 'mustache', n: 'bigode' }, { a: 'monocle', n: 'monóculo' },
  { a: 'sunglasses', n: 'óculos escuros' }, { a: 'glasses', n: 'óculos' }, { a: 'bowtie', n: 'gravata-borboleta' }, { a: 'grad', n: 'capelo de formatura' },
  { a: 'tophat', n: 'cartola' }, { a: 'hat', n: 'chapéu de palha' }, { a: 'wizard', n: 'mago' }, { a: 'santa', n: 'gorro de Natal' },
  { a: 'chef', n: 'chef' }, { a: 'viking', n: 'viking' }, { a: 'pirate', n: 'pirata' }, { a: 'headphones', n: 'fones' },
  { a: 'cap', n: 'boné' }, { a: 'beret', n: 'boina' }, { a: 'crown', n: 'coroa' }, { a: 'halo', n: 'auréola' },
  { a: 'headband', n: 'faixa' }, { a: 'bow', n: 'laço' }, { a: 'sprout', n: 'brotinho' }, { a: 'visor', n: 'visor' },
];
const SKINS_NEW: { a: Accessory; n: string }[] = SKINS2.map((k) => ({ a: k.id, n: k.n }));
const SKINS_SHOP: { a: Accessory; n: string }[] = SHOP_SKINS.map((k) => ({ a: k.id, n: k.n }));
const ALL_SKINS = [...SKINS, ...SKINS_NEW, ...SKINS_SHOP];
// posição antes do lance da dama: o preview anima Dd1-h5 quando a velocidade muda
const PREVIEW_BEFORE = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 4 4';

const BOARDS: { id: BoardTheme; name: string; l: string; d: string }[] = [
  { id: 'claude', name: 'Claude', l: '#F3E9DC', d: '#CF8468' },
  { id: 'kraft', name: 'Kraft', l: '#EFE0C4', d: '#B88B66' },
  { id: 'oliva', name: 'Oliva', l: '#ECE9DC', d: '#7F9163' },
  { id: 'ardosia', name: 'Ardósia', l: '#D6D2C6', d: '#6B6A64' },
  { id: 'papel', name: 'Papel', l: '#FBF8F1', d: '#D9CDB8' },
];
const PREVIEW = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';

const TABS = [
  { id: 'tutor', label: 'Tutor', icon: 'heart' },
  { id: 'tabuleiro', label: 'Tabuleiro', icon: 'play' },
  { id: 'leitura', label: 'Leitura', icon: 'book' },
  { id: 'sons', label: 'Sons', icon: 'bolt' },
  { id: 'conta', label: 'Conta', icon: 'gear' },
] as const;
type Tab = (typeof TABS)[number]['id'];

let deferredPrompt: any = null;
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });

export function SettingsScreen() {
  const s = useStore();
  const st = s.settings;
  const route = useRoute();
  const tab: Tab = TABS.some((t) => t.id === route[1]) ? (route[1] as Tab) : 'tutor';
  const set = <K extends keyof typeof st>(k: K, v: (typeof st)[K]) => update((x) => { x.settings[k] = v; });
  const [confirm, setConfirm] = useState(false);
  const [promoInfo, setPromoInfo] = useState(false);
  const [boardFen, setBoardFen] = useState(PREVIEW);
  const [boardKey, setBoardKey] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    // mostra a animação nova: volta a dama para d1 e joga de novo
    // remonta o tabuleiro com a dama em d1 (sem animar) e depois joga Dh5 na velocidade nova
    setBoardKey((k) => k + 1);
    setBoardFen(PREVIEW_BEFORE);
    const t = setTimeout(() => setBoardFen(PREVIEW), 350);
    return () => clearTimeout(t);
  }, [st.anim]);
  // oficina de skin: rascunho até apertar "Salvar"
  const saved = savedSkin();
  const [draft, setDraft] = useState(saved);
  useEffect(() => setDraft(savedSkin()), [st.persona, JSON.stringify(st.skins?.[st.persona] ?? null)]);
  const dirty = draft.acc !== saved.acc || draft.color !== saved.color;
  const custom = !!st.skins?.[st.persona];
  const look = tutorLook();
  const p = persona();
  // o preview segue os ajustes: lances por extenso ou em notação, e o jeito de falar da personalidade
  const fenB = PREVIEW.replace(' w ', ' b ');
  const previewLines = [
    p.lines.threat[0] ?? '',
    `! cuidado, ameaça de mate: ${mv(PREVIEW, 'h5f7')}!`,
    `// defenda f7 com ${mv(fenB, 'g7g6')} ou ${mv(fenB, 'd8e7')}.`,
  ].filter(Boolean);
  const [name, setName] = useState(s.name);
  const [canInstall, setCanInstall] = useState(!!deferredPrompt);
  useEffect(() => {
    const h = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  const isApp = location.hostname === 'appassets.androidplatform.net' || matchMedia('(display-mode: standalone)').matches;

  function download() {
    // no APK abre o "Salvar como" do Android; no navegador, baixa o arquivo
    saveFile(`xadrez-clawd-${new Date().toISOString().slice(0, 10)}.json`, 'application/json', exportData());
  }
  function upload(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    f.text().then((t) => { try { importData(t); void overwriteCloud(); toast('Progresso importado!'); } catch (err) { toast('Arquivo inválido.'); } });
  }

  const sw = (
    <div class="settings-row">
      <div class="lbl"><b>Sons</b><small>lances, capturas, xeques e avisos</small></div>
      <Switch on={st.sound} onChange={(v) => { set('sound', v); if (v) setTimeout(() => sfx.move(), 50); }} />
    </div>
  );
  const vol = (k: 'volume' | 'tutorVolume' | 'typeVolume', label: string, hint: string, test: () => void) => (
    <div class="settings-row">
      <div class="lbl"><b>{label}</b><small>{Math.round((st[k] ?? 1) * 100)}% · {hint}</small></div>
      <input type="range" class="vol" min={0} max={100} step={5} value={Math.round((st[k] ?? 1) * 100)} aria-label={label}
        onInput={(e) => set(k, +(e.target as HTMLInputElement).value / 100)} onChange={test} />
    </div>
  );
  const stats = statsOf(s);
  const owned = SKINS_NEW.filter((k) => isUnlocked(k.a, s)).length;
  const draftLock = !isUnlocked(draft.acc, s) ? UNLOCKS[draft.acc] : undefined;
  // a skin de fábrica da personalidade (ex.: o monóculo do Lorde) vale mesmo sem comprar
  const draftShop = !isUnlocked(draft.acc, s) && draft.acc !== p.acc ? ITEM[`skin:${draft.acc}`] : undefined;
  const draftRar = UNLOCKS[draft.acc] ? RARITY[UNLOCKS[draft.acc].r] : undefined;

  return (
    <div style={{ maxWidth: 980 }}>
      <div class="kicker">ajustes</div>
      <h1 style={{ margin: '6px 0 14px' }}>Ajustes</h1>
      <nav class="set-tabs" role="tablist">
        {TABS.map((t) => (
          <a key={t.id} role="tab" aria-selected={tab === t.id} class={tab === t.id ? 'on' : ''} href={`#/ajustes/${t.id}`}>
            <Icon name={t.icon} />{t.label}
          </a>
        ))}
      </nav>

      {tab === 'tutor' && (
        <div class="set-pane">
          <div class="card">
            <h3>Personalidade</h3>
            <p class="small muted" style={{ margin: '4px 0 12px' }}>Muda o jeito de falar do Clawd (bronca, elogio, piadas) e a voz dele. As explicações dos lances continuam as mesmas.</p>
            <div class="persona-grid">
              {PERSONAS.map((x) => (
                <button key={x.id} class={`persona-card${st.persona === x.id ? ' on' : ''}`} style={{ '--who': savedSkin(x.id).color }} onClick={() => { set('persona', x.id); if (st.sound) tutorVoice(x.id, 'happy', true); }}>
                  <span class="pc-sprite"><Clawd mood="idle" color={savedSkin(x.id).color} acc={savedSkin(x.id).acc} face={x.face} fit="auto" /></span>
                  <b><span class="dot" />{x.name}</b>
                  <small>{x.desc}</small>
                </button>
              ))}
            </div>
            <div class="pixel-note small" style={{ marginTop: 12 }}><span style={{ color: p.color }}>// {p.name.toLowerCase()}:</span> {p.sample}</div>
            {p.swear && (
              <div class="settings-row">
                <div class="lbl"><b>Palavrões do Bravo</b><small>desligado, ele continua bravo, mas sem palavrão</small></div>
                <Switch on={st.swears !== false} onChange={(v) => set('swears', v)} />
              </div>
            )}
            {p.heavy && st.swears !== false && (
              <div class="settings-row">
                <div class="lbl"><b>Xingamento pesado (+18)</b><small>sem dó: “seu burro”, “acéfalo”, “tu tá cego?”… nas falas e no chat com IA. desligado por padrão</small></div>
                <Switch on={!!st.heavySwears} onChange={(v) => set('heavySwears', v)} />
              </div>
            )}
            <div class="settings-row">
              <div class="lbl"><b>Narrador separado (PC)</b><small>em telas largas, um Clawd de microfone narra os lances do bot e o tutor fica só com as dicas</small></div>
              <Switch on={st.splitNarrator !== false} onChange={(v) => set('splitNarrator', v)} />
            </div>
          </div>

          <div class="card">
            <h3>Skin do {p.name}</h3>
            <p class="small muted" style={{ margin: '4px 0 0' }}>Cada personalidade guarda a sua. As clássicas são livres; as da coleção nova você conquista jogando.</p>
            <div class="skin-shop" style={{ '--who': draft.color }}>
              <div class={`skin-stage${draftLock || draftShop ? ' locked' : ''}`} style={draftRar ? { '--rar': draftRar.color } : undefined}>
                <span class="skin-big"><Clawd mood="happy" color={draft.color} acc={draft.acc} face={p.face} fit="auto" /></span>
                <b>{ALL_SKINS.find((k) => k.a === draft.acc)?.n ?? ''}</b>
                {draftRar && <span class="rar-tag">{draftRar.name}</span>}
                {draftShop ? (
                  <div class="lock-req">
                    <span><Px n="lock" /> na lojinha</span>
                    <a class="btn sm" href="#/loja/skin" style={{ marginTop: 6 }}><CoinIcon /> {draftShop.price} · ver na loja</a>
                  </div>
                ) : draftLock ? (
                  <div class="lock-req">
                    <span><Px n="lock" /> {reqText(draftLock)}</span>
                    {(() => { const [a, b] = progress(draftLock, stats); return <><div class="upd-bar"><i style={{ width: `${Math.min(100, (a / b) * 100)}%` }} /></div><small>{Math.min(a, b)} / {b}</small></>; })()}
                  </div>
                ) : (
                  <div class="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button class="btn primary sm" disabled={!dirty} onClick={() => { update((x) => { x.settings.skins = { ...(x.settings.skins || {}), [p.id]: { acc: draft.acc, color: draft.color } }; }); toast(`Skin do ${p.name} salva!`); }}>Salvar skin</button>
                    <button class="btn sm" disabled={!custom && !dirty} onClick={() => { update((x) => { const k = { ...(x.settings.skins || {}) }; delete k[p.id]; x.settings.skins = k; }); setDraft({ acc: p.acc, color: p.color }); }}>Padrão</button>
                  </div>
                )}
                {dirty && !draftLock && !draftShop && <small class="skin-unsaved">não salvo</small>}
              </div>
              <div class="grow" style={{ minWidth: 0 }}>
                <div class="skin-group">Clássicas</div>
                <div class="skin-row">
                  {SKINS.map((k) => {
                    const it = ITEM[`skin:${k.a}`], got = !it || k.a === p.acc || isUnlocked(k.a, s);
                    return (
                      <button key={k.a} class={`acc-btn${got ? '' : ' locked'}${draft.acc === k.a ? ' on' : ''}`} style={it ? { '--rar': RARITY[it.r].color } : undefined}
                        title={got ? k.n : `${k.n} · ${it?.price} moedas na lojinha`} aria-label={got ? k.n : `${k.n}, na lojinha`} onClick={() => setDraft({ ...draft, acc: k.a })}>
                        <Clawd mood="idle" color={draft.color} acc={k.a} face={p.face} />
                        {!got && <i class="lock-ico" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
                <div class="skin-group coll">
                  <span>Coleção nova</span>
                  <span class="coll-count">{owned}/{SKINS_NEW.length}</span>
                </div>
                <div class="upd-bar coll-bar"><i style={{ width: `${(owned / SKINS_NEW.length) * 100}%` }} /></div>
                <div class="skin-row">
                  {SKINS_NEW.map((k) => {
                    const u = UNLOCKS[k.a], got = isUnlocked(k.a, s);
                    return (
                      <button key={k.a} class={`acc-btn rar${got ? '' : ' locked'}${draft.acc === k.a ? ' on' : ''}`} style={{ '--rar': RARITY[u?.r ?? 'comum'].color }}
                        title={got ? k.n : `${k.n} · bloqueada: ${u ? reqText(u) : ''}`} aria-label={got ? k.n : `${k.n}, bloqueada`} onClick={() => setDraft({ ...draft, acc: k.a })}>
                        <Clawd mood="idle" color={draft.color} acc={k.a} face={p.face} fit />
                        {!got && <i class="lock-ico" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
                <div class="skin-group coll">
                  <span>Da lojinha</span>
                  <a class="coll-count" href="#/loja/skin">{SKINS_SHOP.filter((k) => isUnlocked(k.a, s)).length}/{SKINS_SHOP.length} · loja →</a>
                </div>
                <div class="skin-row">
                  {SKINS_SHOP.map((k) => {
                    const it = ITEM[`skin:${k.a}`], got = isUnlocked(k.a, s);
                    return (
                      <button key={k.a} class={`acc-btn rar${got ? '' : ' locked'}${draft.acc === k.a ? ' on' : ''}`} style={{ '--rar': RARITY[it?.r ?? 'comum'].color }}
                        title={got ? k.n : `${k.n} · ${it?.price ?? ''} moedas na lojinha`} aria-label={got ? k.n : `${k.n}, na lojinha`} onClick={() => setDraft({ ...draft, acc: k.a })}>
                        <Clawd mood="idle" color={draft.color} acc={k.a} face={p.face} fit />
                        {!got && <i class="lock-ico" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
                <div class="lbl" style={{ margin: '14px 0 8px' }}><b>Cor</b></div>
                <div class="swatches">
                  {[p.color, ...LOOK_COLORS.filter((c) => c.toLowerCase() !== p.color.toLowerCase()), '#D9483B', '#A07A4E', '#E7B33C', '#3D3D3A'].filter((c, i, a) => a.indexOf(c) === i).map((c) => (
                    <button key={c} class={`swatch${draft.color === c ? ' on' : ''}`} style={{ background: c }} aria-label={c === p.color ? 'cor da personalidade' : c} onClick={() => setDraft({ ...draft, color: c })} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'tabuleiro' && (
        <div class="grid c2 set-pane" style={{ alignItems: 'start' }}>
          <div class="card">
            <h3>Visual</h3>
            <div class="settings-row">
              <div class="lbl"><b>Tema</b><small>claro, escuro ou igual ao sistema</small></div>
              <Seg<ThemeName> value={st.theme} onChange={(v) => set('theme', v)} options={[{ v: 'auto', label: 'Auto' }, { v: 'light', label: 'Claro' }, { v: 'dark', label: 'Escuro' }]} />
            </div>
            <div class="settings-row">
              <div class="lbl"><b>Tabuleiro</b><small>{BOARDS.find((b) => b.id === st.board)?.name ?? SHOP_BOARDS.find((b) => b.id === st.board)?.n}</small></div>
              <div class="row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {BOARDS.map((b) => (
                  <button key={b.id} class={`board-swatch${st.board === b.id ? ' on' : ''}`} title={b.name} aria-label={b.name} onClick={() => set('board', b.id)}>
                    <i style={{ background: b.l }} /><i style={{ background: b.d }} /><i style={{ background: b.d }} /><i style={{ background: b.l }} />
                  </button>
                ))}
                {SHOP_BOARDS.map((b) => {
                  const got = isOwned(`board:${b.id}`, s);
                  return (
                    <button key={b.id} class={`board-swatch${st.board === b.id && got ? ' on' : ''}${got ? '' : ' locked'}`} title={got ? b.n : `${b.n} · ${b.price} moedas na lojinha`} aria-label={got ? b.n : `${b.n}, na lojinha`}
                      onClick={() => (got ? set('board', b.id) : (location.hash = '#/loja/board'))}>
                      <i style={{ background: b.l }} /><i style={{ background: b.d }} /><i style={{ background: b.d }} /><i style={{ background: b.l }} />
                      {!got && <span class="lock-ico" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
            {st.board === 'neon' && isOwned('board:neon', s) && (
              <div class="settings-row">
                <div class="lbl"><b>Cores do Neon</b><small>o brilho da moldura e das peças</small></div>
                <NeonPicker />
              </div>
            )}
            <div class="settings-row">
              <div class="lbl"><b>Coordenadas</b><small>letras e números na borda</small></div>
              <Switch on={st.coords} onChange={(v) => set('coords', v)} />
            </div>
            <div class="settings-row">
              <div class="lbl"><b>Animação das peças</b></div>
              <Seg value={st.anim} onChange={(v) => set('anim', v)} options={[{ v: 0, label: 'Sem' }, { v: 120, label: 'Rápida' }, { v: 180, label: 'Normal' }, { v: 300, label: 'Lenta' }]} />
            </div>
            <div class="settings-row">
              <div class="lbl"><b>Peça balança ao arrastar</b><small>{st.anim === 0 ? 'precisa da animação ligada' : 'fica pendurada no dedo/mouse, balançando'}</small></div>
              <Switch on={st.sway ?? true} onChange={(v) => set('sway', v)} />
            </div>
            <div class="settings-row">
              <div class="lbl"><b>Cor das setas</b><small>botão direito arrastando desenha · Shift verde · Ctrl vermelha · Alt azul · no celular, use o botão “Setas”</small></div>
              <Seg<DrawColor> value={st.arrowColor ?? 'gold'} onChange={(v) => set('arrowColor', v)} options={DRAW_COLORS.map((k) => ({ v: k.c, label: k.label[0].toUpperCase() + k.label.slice(1) }))} />
            </div>
            <h3 style={{ marginTop: 18 }}>Jogando</h3>
            <div class="settings-row">
              <div class="lbl"><b>Mostrar lances possíveis</b><small>pontinhos ao selecionar uma peça</small></div>
              <Switch on={st.showLegal} onChange={(v) => set('showLegal', v)} />
            </div>
            <div class="settings-row">
              <div class="lbl">
                <b>Promover sempre a dama<button class={`info-btn${promoInfo ? ' on' : ''}`} aria-label="O que é isso?" onClick={() => setPromoInfo(!promoInfo)}>?</button></b>
                <small>{st.autoQueen ? 'o peão vira dama na hora' : 'o jogo pergunta qual peça você quer'}</small>
                {promoInfo && <div class="info-tip">Quando um <b>peão chega na última fileira</b> do tabuleiro, ele se transforma em outra peça: é a <b>promoção</b>. Você pode escolher dama, torre, bispo ou cavalo, e quase sempre a <b>dama</b> é a melhor (é a peça mais forte). Ligado: o peão vira dama na hora. Desligado: aparece um menu para você escolher, útil nos raros casos em que um cavalo dá xeque-mate ou a dama daria empate por afogamento.</div>}
              </div>
              <Switch on={st.autoQueen} onChange={(v) => set('autoQueen', v)} />
            </div>
            <div class="settings-row">
              <div class="lbl"><b>Notação</b><small>na lista de lances · <a href="#/licao/notacao">como ler</a></small></div>
              <Seg<Notation> value={st.notation} onChange={(v) => set('notation', v)} options={[{ v: 'pt', label: 'Cf3 (PT)' }, { v: 'en', label: 'Nf3 (EN)' }, { v: 'fig', label: '♘f3' }]} />
            </div>
          </div>
          <div class="card set-preview">
            <div style={{ maxWidth: 340, width: '100%', margin: '0 auto' }}>
              <Board key={boardKey} fen={boardFen} lastMove={boardFen === PREVIEW ? 'd1h5' : null} arrows={boardFen === PREVIEW ? [{ from: 'h5', to: 'f7', color: 'red' }] : []} marks={boardFen === PREVIEW ? { f7: 'mark-target' } : {}} />
            </div>
          </div>
        </div>
      )}

      {tab === 'leitura' && (
        <div class="grid c2 set-pane" style={{ alignItems: 'start' }}>
          <div class="card">
            <h3>Balões do Clawd</h3>
            <div class="settings-row">
              <div class="lbl"><b>Lances nas falas</b><small>{st.moveWords !== false ? 'ex.: "dama captura o peão em h6"' : 'ex.: "Dxh6"'}</small></div>
              <Seg<string> value={st.moveWords !== false ? 'w' : 'n'} onChange={(v) => set('moveWords', v === 'w')} options={[{ v: 'w', label: 'Por extenso' }, { v: 'n', label: 'Notação' }]} />
            </div>
            <div class="settings-row">
              <div class="lbl"><b>Velocidade do texto</b><small>como o balão vai sendo escrito</small></div>
              <Seg value={st.typeSpeed} onChange={(v) => set('typeSpeed', v)} options={[{ v: 28, label: 'Calma' }, { v: 14, label: 'Normal' }, { v: 6, label: 'Rápida' }, { v: 0, label: 'Instantânea' }]} />
            </div>
            <div class="settings-row">
              <div class="lbl"><b>Letra dos balões</b><small>a do tutor e do narrador; “Normal” é mais fácil de ler</small></div>
              <Seg value={st.bubbleFont ?? 'pixel'} onChange={(v) => set('bubbleFont', v)} options={[{ v: 'pixel', label: 'Pixel' }, { v: 'normal', label: 'Normal' }]} />
            </div>
            <div class="settings-row">
              <div class="lbl"><b>Tamanho do texto</b><small>balões, chat e respostas do tutor</small></div>
              <Seg value={st.textSize ?? 1} onChange={(v) => set('textSize', v)} options={[{ v: 1, label: 'Normal' }, { v: 1.2, label: 'Grande' }, { v: 1.4, label: 'Enorme' }]} />
            </div>
          </div>
          <div class="card set-preview">
            <div class="small muted" style={{ marginBottom: 8 }}>prévia</div>
            <div class="row" style={{ alignItems: 'flex-start', gap: 10 }}>
              <span style={{ width: 54, height: 54, flex: 'none' }}><Clawd mood="think" color={look.color} acc={look.acc} face={look.face} fit="auto" /></span>
              <div class="grow" style={{ '--who': look.color }}><Bubble key={`${st.typeSpeed}-${st.typeTicks}-${st.moveWords}-${st.notation}-${st.persona}`} msg={{ file: 'preview.ts', mood: 'think', lines: previewLines }} onTick={() => typeTick(st.persona)} /></div>
            </div>
          </div>
        </div>
      )}

      {tab === 'sons' && (
        <div class="grid c2 set-pane" style={{ alignItems: 'start' }}>
          <div class="card">
            <h3>Volume</h3>
            {sw}
            {st.sound && vol('volume', 'Volume geral', 'todos os sons do jogo', () => sfx.move())}
            {st.sound && (
              <div class="settings-row">
                <div class="lbl"><b>Som das peças</b><small>mais pacotes na <a href="#/loja/sound">lojinha</a></small></div>
                <Seg<string> value={soundPack(s) ?? ''} onChange={(v) => { set('soundPack', v || undefined); previewPack(v || undefined); }}
                  options={[{ v: '', label: 'Madeira' }, ...SOUND_PACKS.filter((x) => isOwned(`sound:${x.id}`, s)).map((x) => ({ v: x.id, label: x.n }))]} />
              </div>
            )}
            {st.sound && CHECK_PACKS.some((x) => isOwned(`check:${x.id}`, s)) && (
              <div class="settings-row">
                <div class="lbl"><b>Som do xeque</b><small>e do xeque-mate · mais na <a href="#/loja/check">lojinha</a></small></div>
                <Seg<string> value={checkPack(s) ?? ''} onChange={(v) => { set('checkPack', v || undefined); previewCheck(v || undefined); }}
                  options={[{ v: '', label: 'Clássico' }, ...CHECK_PACKS.filter((x) => isOwned(`check:${x.id}`, s)).map((x) => ({ v: x.id, label: x.n }))]} />
              </div>
            )}
            {st.sound && (
              <div class="settings-row">
                <div class="lbl"><b>Voz do tutor</b><small>um resmungo quando fala e o tique baixinho enquanto escreve</small></div>
                <Switch on={st.tutorVoice !== false} onChange={(v) => { set('tutorVoice', v); if (v) setTimeout(() => tutorVoice(st.persona, 'happy', true), 50); }} />
              </div>
            )}
            {st.sound && st.tutorVoice !== false && vol('tutorVolume', 'Volume da voz', `o resmungo do ${p.name}`, () => tutorVoice(st.persona, 'happy', true))}
            {st.sound && st.tutorVoice !== false && (
              <div class="set-row">
                <div class="grow"><b>Som da digitação</b><span class="small muted">quando o texto do tutor aparece. Com o texto instantâneo, toca uma vez só.</span></div>
                <Seg value={st.typeTicks ?? 'word'} onChange={(v) => set('typeTicks', v)} options={[{ v: 'word', label: 'A cada palavra' }, { v: 'letter', label: 'A cada letra' }, { v: 'off', label: 'Sem som' }]} />
              </div>
            )}
            {st.sound && st.tutorVoice !== false && (st.typeTicks ?? 'word') !== 'off' && vol('typeVolume', 'Volume da digitação', 'o tique da caixinha de texto', () => { [0, 70, 140, 210].forEach((t) => setTimeout(() => typeTick(st.persona), t)); })}
            {!st.sound && <p class="small muted">Com os sons desligados, o jogo fica em silêncio (a voz do adversário no chat de voz online tem controle próprio, na partida).</p>}
          </div>
          {st.sound && (
            <div class="card">
              <h3>Testar sons</h3>
              <div class="sound-test">
                {([['seu lance', sfx.move], ['adversário', sfx.moveOpp], ['captura', sfx.capture], ['roque', sfx.castle], ['xeque', sfx.check], ['promoção', sfx.promote],
                  ['ilegal', sfx.illegal], ['notificação', sfx.notify], ['início', sfx.start], ['fim', sfx.end], ['vitória', sfx.win], ['derrota', sfx.lose], ['pouco tempo', sfx.lowTime],
                  ['skin nova', sfx.star], ['voz do tutor', () => { if (!tutorVoice(st.persona, 'happy', true)) sfx.blip(); }],
                  ['digitação', () => { [0, 70, 140, 210, 280].forEach((t) => setTimeout(() => typeTick(st.persona), t)); }]] as [string, () => void][])
                  .map(([n, f]) => <button key={n} class="btn sm ghost" onClick={f}>▶ {n}</button>)}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'conta' && (
        <div class="grid c2 set-pane" style={{ alignItems: 'start' }}>
          <div class="card" id="conta">
            <h3>Conta</h3>
            <p class="small muted" style={{ margin: '6px 0 10px' }}>Entre com a mesma conta no PC e no celular para ter o mesmo progresso nos dois. Sem conta, tudo continua salvo só neste aparelho.</p>
            <AccountCard />
            <div class="settings-row">
              <div class="lbl"><b>Seu nome</b><small>aparece nas partidas online</small></div>
              <div class="row" style={{ gap: 6 }}>
                <input type="text" value={name} maxLength={24} onInput={(e) => setName((e.target as HTMLInputElement).value)} style={{ width: 160 }} />
                <button class="btn sm" disabled={name.trim() === s.name} onClick={() => { update((x) => { x.name = name.trim(); }); toast('Nome salvo.'); }}>Salvar</button>
              </div>
            </div>
          </div>

          <DmSettings />
          <div class="card">
            <h3>App e atualizações</h3>
            <UpdateCard />
            {!isApp && (
              <div class="settings-row">
                <div class="lbl"><b>Instalar no computador</b><small>abre em janela própria e funciona offline</small></div>
                <button class="btn sm" disabled={!canInstall} title={canInstall ? '' : 'Use o menu do navegador: “Instalar app”'} onClick={async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; setCanInstall(false); }}>{canInstall ? 'Instalar' : 'Pelo menu do navegador'}</button>
              </div>
            )}
            <h3 style={{ marginTop: 18 }}>Seus dados</h3>
            <p class="small muted" style={{ margin: '6px 0 4px' }}>Cópia de segurança em arquivo (funciona com ou sem conta).</p>
            <div class="settings-row">
              <div class="lbl"><b>Exportar progresso</b><small>{s.games.length} partidas, {s.puzzleHistory.length} puzzles</small></div>
              <button class="btn sm" onClick={download}>Baixar .json</button>
            </div>
            <div class="settings-row">
              <div class="lbl"><b>Importar progresso</b><small>substitui o progresso atual</small></div>
              <label class="btn sm">Escolher arquivo<input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={upload} /></label>
            </div>
            <div class="settings-row">
              <div class="lbl"><b>Apagar tudo</b><small>zera Elo, partidas, aulas e puzzles</small></div>
              <button class="btn sm" style={{ color: 'var(--red)' }} onClick={() => setConfirm(true)}>Apagar</button>
            </div>
          </div>

          <div class="card flat" style={{ gridColumn: '1 / -1' }}>
            <h3>Sobre</h3>
            <p class="small muted" style={{ marginTop: 8, lineHeight: 1.7 }}>
              Motor: <b>Stockfish 18</b> (GPLv3) rodando no seu aparelho via WebAssembly. Peças: <b>cburnett</b> (CC BY-SA 3.0), recoloridas.
              Puzzles: banco aberto do <b>Lichess</b> (CC0). Fontes: Source Serif 4, Hanken Grotesk, JetBrains Mono, Pixelify Sans, Silkscreen (OFL).
              Feito para aprender — sem anúncios, sem rastreamento.
            </p>
          </div>
        </div>
      )}

      {confirm && (
        <Modal onClose={() => setConfirm(false)}>
          <h3>Apagar todo o progresso?</h3>
          <p class="muted" style={{ margin: '10px 0 18px' }}>Isso não pode ser desfeito. Exporte antes se quiser guardar uma cópia.</p>
          <div class="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button class="btn" onClick={() => setConfirm(false)}>Cancelar</button>
            <button class="btn primary" style={{ background: 'var(--red)', borderColor: 'var(--red)', boxShadow: 'none' }} onClick={() => { resetAll(); void overwriteCloud(); setConfirm(false); toast('Progresso apagado.'); }}>Apagar tudo</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
