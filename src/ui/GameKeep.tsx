// Salvar para sempre / apagar uma partida do histórico (a lixeira automática leva as outras em 30 dias).
import { useState } from 'preact/hooks';
import { daysLeft, deleteGames, setKeep, RECYCLE_DAYS, type GameRecord } from '../store';
import { Icon, Modal, toast } from './common';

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
