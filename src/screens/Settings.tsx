import { useEffect, useState } from 'preact/hooks';
import { useStore, update, exportData, importData, resetAll, type BoardTheme, type ThemeName } from '../store';
import { Board } from '../ui/Board';
import { Seg, Switch, Modal, toast } from '../ui/common';
import { Clawd } from '../ui/pixel';
import { Bubble } from '../ui/Tutor';
import { sfx } from '../ui/sound';
import { saveFile } from '../native';
import type { Notation } from '../chess/util';
import { PERSONAS, persona, tutorLook, type Skin } from '../tutor/persona';
import { mv } from '../tutor/explain';
import { LOOK_COLORS } from './Online';

const SKINS: Skin[] = ['auto', 'none', 'gentleman', 'mustache', 'monocle', 'glasses', 'tophat', 'hat', 'cap', 'beret', 'crown', 'halo', 'headband', 'bow', 'sprout', 'visor'];

const BOARDS: { id: BoardTheme; name: string; l: string; d: string }[] = [
  { id: 'claude', name: 'Claude', l: '#F3E9DC', d: '#CF8468' },
  { id: 'kraft', name: 'Kraft', l: '#EFE0C4', d: '#B88B66' },
  { id: 'oliva', name: 'Oliva', l: '#ECE9DC', d: '#7F9163' },
  { id: 'ardosia', name: 'Ardósia', l: '#D6D2C6', d: '#6B6A64' },
  { id: 'papel', name: 'Papel', l: '#FBF8F1', d: '#D9CDB8' },
];
const PREVIEW = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';

let deferredPrompt: any = null;
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });

export function SettingsScreen() {
  const s = useStore();
  const st = s.settings;
  const set = <K extends keyof typeof st>(k: K, v: (typeof st)[K]) => update((x) => { x.settings[k] = v; });
  const [confirm, setConfirm] = useState(false);
  const [promoInfo, setPromoInfo] = useState(false);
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
    f.text().then((t) => { try { importData(t); toast('Progresso importado!'); } catch (err) { toast('Arquivo inválido.'); } });
  }

  return (
    <div style={{ maxWidth: 980 }}>
      <div class="kicker">ajustes</div>
      <h1 style={{ margin: '6px 0 18px' }}>Ajustes</h1>
      <div class="grid c2" style={{ alignItems: 'start' }}>
        <div class="card">
          <h3>Aparência</h3>
          <div class="settings-row">
            <div class="lbl"><b>Tema</b><small>claro, escuro ou igual ao sistema</small></div>
            <Seg<ThemeName> value={st.theme} onChange={(v) => set('theme', v)} options={[{ v: 'auto', label: 'Auto' }, { v: 'light', label: 'Claro' }, { v: 'dark', label: 'Escuro' }]} />
          </div>
          <div class="settings-row">
            <div class="lbl"><b>Tabuleiro</b><small>{BOARDS.find((b) => b.id === st.board)?.name}</small></div>
            <div class="row" style={{ gap: 8 }}>
              {BOARDS.map((b) => (
                <button key={b.id} class={`board-swatch${st.board === b.id ? ' on' : ''}`} title={b.name} aria-label={b.name} onClick={() => set('board', b.id)}>
                  <i style={{ background: b.l }} /><i style={{ background: b.d }} /><i style={{ background: b.d }} /><i style={{ background: b.l }} />
                </button>
              ))}
            </div>
          </div>
          <div class="settings-row">
            <div class="lbl"><b>Lances nas falas do Clawd</b><small>{st.moveWords !== false ? 'ex.: "dama captura o peão em h6"' : 'ex.: "Dxh6"'}</small></div>
            <Seg<string> value={st.moveWords !== false ? 'w' : 'n'} onChange={(v) => set('moveWords', v === 'w')} options={[{ v: 'w', label: 'Por extenso' }, { v: 'n', label: 'Notação' }]} />
          </div>
          <div class="settings-row">
            <div class="lbl"><b>Notação</b><small>na lista de lances · <a href="#/licao/notacao">como ler</a></small></div>
            <Seg<Notation> value={st.notation} onChange={(v) => set('notation', v)} options={[{ v: 'pt', label: 'Cf3 (PT)' }, { v: 'en', label: 'Nf3 (EN)' }, { v: 'fig', label: '♘f3' }]} />
          </div>
          <div class="settings-row">
            <div class="lbl"><b>Coordenadas</b><small>letras e números na borda</small></div>
            <Switch on={st.coords} onChange={(v) => set('coords', v)} />
          </div>
          <div class="settings-row">
            <div class="lbl"><b>Mostrar lances possíveis</b><small>pontinhos ao selecionar uma peça</small></div>
            <Switch on={st.showLegal} onChange={(v) => set('showLegal', v)} />
          </div>
          <div class="settings-row">
            <div class="lbl"><b>Animação das peças</b></div>
            <Seg value={st.anim} onChange={(v) => set('anim', v)} options={[{ v: 0, label: 'Sem' }, { v: 120, label: 'Rápida' }, { v: 180, label: 'Normal' }, { v: 300, label: 'Lenta' }]} />
          </div>
        </div>

        <div class="card" style={{ display: 'grid', gap: 14 }}>
          <div style={{ maxWidth: 340, width: '100%', margin: '0 auto' }}>
            <Board fen={PREVIEW} lastMove="d1h5" arrows={[{ from: 'h5', to: 'f7', color: 'red' }]} marks={{ f7: 'mark-target' }} />
          </div>
          <div class="row" style={{ alignItems: 'flex-start', gap: 10 }}>
            <span style={{ width: 54, height: 54, flex: 'none' }}><Clawd mood="think" color={look.color} acc={look.acc} face={look.face} /></span>
            <div class="grow" style={{ '--who': look.color }}><Bubble key={`${st.typeSpeed}-${st.moveWords}-${st.notation}-${st.persona}`} msg={{ file: 'preview.ts', mood: 'think', lines: previewLines }} /></div>
          </div>
        </div>
      </div>

      <div class="card" style={{ marginTop: 18 }}>
        <h3>Clawd tutor</h3>
        <p class="small muted" style={{ margin: '4px 0 12px' }}>A personalidade muda o jeito de falar (bronca, elogio, piadas). As explicações dos lances continuam as mesmas.</p>
        <div class="persona-grid">
          {PERSONAS.map((x) => (
            <button key={x.id} class={`persona-card${st.persona === x.id ? ' on' : ''}`} style={{ '--who': x.color }} onClick={() => update((s2) => { s2.settings.persona = x.id; s2.settings.skin = 'auto'; s2.settings.skinColor = ''; })}>
              <span class="pc-sprite"><Clawd mood="idle" color={x.color} acc={x.acc} face={x.face} /></span>
              <b><span class="dot" />{x.name}</b>
              <small>{x.desc}</small>
            </button>
          ))}
        </div>
        <div class="pixel-note small" style={{ marginTop: 12 }}><span style={{ color: p.color }}>// {p.name.toLowerCase()}:</span> {p.sample}</div>
        <div class="settings-row">
          <div class="lbl"><b>Skin</b><small>acessório do Clawd · "padrão" usa o da personalidade</small></div>
        </div>
        <div class="skin-row">
          {SKINS.map((k) => (
            <button key={k} class={`acc-btn${k === 'auto' ? ' auto' : ''}${(st.skin || 'auto') === k ? ' on' : ''}`} title={k} onClick={() => set('skin', k)}>
              {k === 'auto' ? 'padrão' : <Clawd mood="idle" color={look.color} acc={k} face={look.face} />}
            </button>
          ))}
        </div>
        <div class="settings-row">
          <div class="lbl"><b>Cor</b><small>"padrão" usa a cor da personalidade</small></div>
          <div class="swatches">
            <button class={`acc-btn auto${!st.skinColor ? ' on' : ''}`} style={{ height: 28, padding: '0 8px', fontSize: 12 }} onClick={() => set('skinColor', '')}>padrão</button>
            {LOOK_COLORS.map((c) => <button key={c} class={`swatch${st.skinColor === c ? ' on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => set('skinColor', c)} />)}
          </div>
        </div>
        <div class="settings-row">
          <div class="lbl"><b>Narrador separado (PC)</b><small>em telas largas, um Clawd de microfone narra os lances do bot e o tutor fica só com as dicas</small></div>
          <Switch on={st.splitNarrator !== false} onChange={(v) => set('splitNarrator', v)} />
        </div>
      </div>

      <div class="grid c2" style={{ marginTop: 18, alignItems: 'start' }}>
        <div class="card">
          <h3>Jogo e tutor</h3>
          <div class="settings-row">
            <div class="lbl"><b>Sons</b><small>lances, capturas, xeques</small></div>
            <Switch on={st.sound} onChange={(v) => { set('sound', v); if (v) setTimeout(() => sfx.move(), 50); }} />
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
            <div class="lbl"><b>Velocidade do Clawd</b><small>texto do balão</small></div>
            <Seg value={st.typeSpeed} onChange={(v) => set('typeSpeed', v)} options={[{ v: 28, label: 'Calma' }, { v: 14, label: 'Normal' }, { v: 6, label: 'Rápida' }, { v: 0, label: 'Instantânea' }]} />
          </div>
          <div class="settings-row">
            <div class="lbl"><b>Seu nome</b></div>
            <div class="row" style={{ gap: 6 }}>
              <input value={name} maxLength={24} onInput={(e) => setName((e.target as HTMLInputElement).value)} style={{ width: 170 }} />
              <button class="btn sm" disabled={name.trim() === s.name} onClick={() => { update((x) => { x.name = name.trim(); }); toast('Nome salvo.'); }}>Salvar</button>
            </div>
          </div>
        </div>

        <div class="card">
          <h3>Seus dados</h3>
          <p class="small muted" style={{ margin: '6px 0 4px' }}>Tudo fica salvo neste aparelho (sem conta, sem anúncios). Para levar seu progresso do PC para o celular, exporte aqui e importe no outro.</p>
          <div class="settings-row">
            <div class="lbl"><b>Exportar progresso</b><small>{s.games.length} partidas, {s.puzzleHistory.length} puzzles</small></div>
            <button class="btn sm" onClick={download}>Baixar .json</button>
          </div>
          <div class="settings-row">
            <div class="lbl"><b>Importar progresso</b><small>substitui o progresso atual</small></div>
            <label class="btn sm">Escolher arquivo<input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={upload} /></label>
          </div>
          {!isApp && (
            <div class="settings-row">
              <div class="lbl"><b>Instalar no computador</b><small>abre em janela própria e funciona offline</small></div>
              <button class="btn sm" disabled={!canInstall} title={canInstall ? '' : 'Use o menu do navegador: “Instalar app”'} onClick={async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; setCanInstall(false); }}>{canInstall ? 'Instalar' : 'Pelo menu do navegador'}</button>
            </div>
          )}
          <div class="settings-row">
            <div class="lbl"><b>Apagar tudo</b><small>zera Elo, partidas, aulas e puzzles</small></div>
            <button class="btn sm" style={{ color: 'var(--red)' }} onClick={() => setConfirm(true)}>Apagar</button>
          </div>
        </div>
      </div>

      <div class="card flat" style={{ marginTop: 18 }}>
        <h3>Sobre</h3>
        <p class="small muted" style={{ marginTop: 8, lineHeight: 1.7 }}>
          Motor: <b>Stockfish 18</b> (GPLv3) rodando no seu aparelho via WebAssembly. Peças: <b>cburnett</b> (CC BY-SA 3.0), recoloridas.
          Puzzles: banco aberto do <b>Lichess</b> (CC0). Fontes: Source Serif 4, Hanken Grotesk, JetBrains Mono, Pixelify Sans, Silkscreen (OFL).
          Feito para aprender — sem anúncios, sem rastreamento.
        </p>
      </div>

      {confirm && (
        <Modal onClose={() => setConfirm(false)}>
          <h3>Apagar todo o progresso?</h3>
          <p class="muted" style={{ margin: '10px 0 18px' }}>Isso não pode ser desfeito. Exporte antes se quiser guardar uma cópia.</p>
          <div class="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button class="btn" onClick={() => setConfirm(false)}>Cancelar</button>
            <button class="btn primary" style={{ background: 'var(--red)', borderColor: 'var(--red)', boxShadow: 'none' }} onClick={() => { resetAll(); setConfirm(false); toast('Progresso apagado.'); }}>Apagar tudo</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
