// Salvar para sempre / apagar uma partida do histórico (a lixeira automática leva as outras em 30 dias).
import { useState } from 'preact/hooks';
import { daysLeft, deleteGames, setKeep, RECYCLE_DAYS, type GameRecord } from '../store';
import { Icon, Modal, toast } from './common';
import { usePublished, publishGame, unpublishGame } from '../sync/social';
import { useCloud } from './Account';
import { opponentOf, userScore } from '../chess/session';

export function leftText(g: GameRecord): string {
  const d = daysLeft(g);
  return d === null ? 'salva para sempre' : d === 0 ? 'vai para a lixeira hoje' : d === 1 ? 'vai para a lixeira amanhã' : `vai para a lixeira em ${d} dias`;
}

/** Botão de "salvar para sempre" (alfinete). `compact`: só o ícone, para listas. */
export function KeepButton({ g, compact = false }: { g: GameRecord; compact?: boolean }) {
  const on = !!g.keep;
  const label = on ? `Salva para sempre (toque para tirar: aí ela tem mais ${RECYCLE_DAYS} dias)` : 'Salvar para sempre';
  return (
    <button class={`btn ${compact ? 'icon ghost keep-btn' : 'sm'}${on ? ' on' : ''}`} aria-pressed={on} aria-label={label} title={label}
      onClick={(e) => {
        e.stopPropagation();
        setKeep(g.id, !on);
        const d = daysLeft({ ...g, keep: false, keepAt: Date.now() }) ?? 0;
        toast(on ? `Tirada dos salvos: vai para a lixeira ${d > 1 ? `em ${d} dias` : d === 1 ? 'amanhã' : 'hoje'}.` : 'Partida salva para sempre.');
      }}>
      <Icon name={on ? 'pin' : 'pinOff'} />{!compact && (on ? ' Salva' : ' Salvar para sempre')}
    </button>
  );
}

/** Botão de apagar, com confirmação. */
export function DeleteButton({ g, compact = false, onDone }: { g: GameRecord; compact?: boolean; onDone?: () => void }) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <button class={`btn ${compact ? 'icon ghost del-btn' : 'sm ghost'}`} aria-label="Apagar partida" title="Apagar partida"
        onClick={(e) => { e.stopPropagation(); setAsk(true); }}>
        <Icon name="trash" />{!compact && ' Apagar'}
      </button>
      {ask && (
        <Modal onClose={() => setAsk(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <h3>Apagar esta partida?</h3>
            <p class="muted" style={{ margin: '8px 0 16px' }}>Ela sai do histórico{g.keep ? ' (mesmo estando salva)' : ''} em todos os seus aparelhos. Seu Elo não muda.</p>
            <div class="row" style={{ justifyContent: 'flex-end' }}>
              <button class="btn ghost" onClick={() => setAsk(false)}>Cancelar</button>
              <button class="btn primary" onClick={() => { setAsk(false); deleteGames([g.id]); toast('Partida apagada.'); onDone?.(); }}>Apagar</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Publicar no perfil (aparece para todo mundo no seu perfil do ranking). Só com conta. */
export function PublishButton({ g, compact = false }: { g: GameRecord; compact?: boolean }) {
  const cloud = useCloud();
  const pub = usePublished();
  const [ask, setAsk] = useState(false);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  if (!cloud.session) return null;
  const on = !!pub?.has(g.id);
  const label = on ? 'Publicada no seu perfil (toque para tirar)' : 'Publicar no seu perfil';
  const open = () => {
    const sc = userScore(g.result as any, g.color);
    const opp = opponentOf(g).name;
    setTitle(sc === 1 ? `Vitória contra ${opp}` : sc === 0 ? `Derrota contra ${opp}` : `Empate contra ${opp}`);
    setAsk(true);
  };
  const doPublish = async () => {
    setBusy(true);
    try { await publishGame(g, title); toast('Partida publicada no seu perfil.'); setAsk(false); }
    catch (e: any) { toast(e?.message || 'Não deu para publicar.'); }
    setBusy(false);
  };
  return (
    <>
      <button class={`btn ${compact ? 'icon ghost pub-btn' : 'sm'}${on ? ' on' : ''}`} aria-pressed={on} aria-label={label} title={label} disabled={pub === null}
        onClick={async (e) => {
          e.stopPropagation();
          if (!on) { open(); return; }
          try { await unpublishGame(g.id); toast('Partida tirada do seu perfil.'); } catch (err: any) { toast(err?.message || 'Não deu para tirar.'); }
        }}>
        <Icon name="globe" />{!compact && (on ? ' Publicada' : ' Publicar')}
      </button>
      {ask && (
        <Modal onClose={() => setAsk(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Publicar no perfil</h3>
            <p class="small muted">Todo mundo que abrir o seu perfil no ranking vai poder ver e analisar esta partida. Dá para tirar depois.</p>
            <label class="small muted" for="pub-title" style={{ display: 'block', margin: '10px 0 6px' }}>Título</label>
            <input id="pub-title" type="text" maxLength={80} value={title} style={{ width: '100%' }} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && doPublish()} />
            <div class="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
              <button class="btn ghost" onClick={() => setAsk(false)}>Cancelar</button>
              <button class="btn primary" disabled={busy} onClick={doPublish}>{busy ? 'Publicando…' : 'Publicar'}</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
