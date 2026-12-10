import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Clawd, type Mood } from './pixel';
import type { Accessory } from '../data/bots';

/**
 * Fim de partida: efeitos no tabuleiro (casa do rei derrotado em vermelho, rei deitando,
 * brilho no rei vencedor) e o cartão de resultado, que aparece depois de alguns segundos
 * para dar tempo de ver como a partida terminou.
 */

/** Casa do rei de uma cor numa FEN. */
export function kingSquare(fen: string, color: 'w' | 'b'): string | null {
  const rows = fen.split(' ')[0].split('/');
  const k = color === 'w' ? 'K' : 'k';
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (/\d/.test(ch)) { f += +ch; continue; }
      if (ch === k) return 'abcdefgh'[f] + (8 - r);
      f++;
    }
  }
  return null;
}

/** Efeitos de tabuleiro para o resultado. `result` no formato "1-0" / "0-1" / "1/2-1/2". */
export function endVisuals(fen: string, result: string, reason: string): { marks: Record<string, string>; fallen?: string } {
  const marks: Record<string, string> = {};
  if (result !== '1-0' && result !== '0-1') return { marks };
  const loser = result === '1-0' ? 'b' : 'w';
  const ks = kingSquare(fen, loser);
  const ws = kingSquare(fen, loser === 'w' ? 'b' : 'w');
  if (ws) marks[ws] = 'winner';
  if (!ks) return { marks };
  marks[ks] = reason === 'xeque-mate' ? 'mated' : 'fallen-sq';
  return { marks, fallen: ks };
}

/** Quanto esperar antes do cartão de resultado (o xeque-mate merece a animação inteira). */
export const resultDelay = (reason: string) => (reason === 'xeque-mate' ? 2300 : reason === 'abandono' || reason.startsWith('tempo') ? 1500 : 900);

const CONFETTI = ['#D97757', '#E7B33C', '#788C5D', '#6A9BCC', '#E8957A', '#F0EEE6'];

/** Confete de pixels (só CSS), para as vitórias. */
export function Confetti({ n = 36 }: { n?: number }) {
  const bits = Array.from({ length: n }, (_, i) => {
    const left = (i * 37 + 11) % 100;
    const delay = ((i * 53) % 90) / 100;
    const dur = 1.6 + ((i * 29) % 70) / 100;
    const size = 6 + ((i * 7) % 3) * 3;
    const drift = ((i * 41) % 60) - 30;
    return <i key={i} style={{ left: `${left}%`, width: size, height: size, background: CONFETTI[i % CONFETTI.length], animationDelay: `${delay}s`, animationDuration: `${dur}s`, '--drift': `${drift}px` } as any} />;
  });
  return <div class="confetti" aria-hidden="true">{bits}</div>;
}

export interface Side { name: string; color?: string; acc?: Accessory; elo?: number | string }

/** Cartão de resultado. sc = pontos do jogador (1, ½ ou 0). */
export function ResultCard({ sc, reason, plies, me, opp, myColor, delta, after, note, delay = 0, onClose, children }: {
  sc: number; reason: string; plies?: number; me: Side; opp: Side; myColor: 'w' | 'b';
  delta?: number | null; after?: number; note?: string; delay?: number; onClose: () => void; children?: ComponentChildren;
}) {
  const [show, setShow] = useState(delay <= 0);
  useEffect(() => {
    if (delay <= 0) return;
    const t = setTimeout(() => setShow(true), delay);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  const win = sc === 1, loss = sc === 0;
  const myMood: Mood = win ? 'cheer' : loss ? 'sad' : 'happy';
  const oppMood: Mood = win ? 'sad' : loss ? 'cheer' : 'happy';
  const score = (x: number) => (x === 0.5 ? '½' : String(x));
  const moves = plies != null ? Math.ceil(plies / 2) : null;
  return (
    <div class="modal-back result-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {win && <Confetti />}
      <div class={`modal result-card ${win ? 'win' : loss ? 'loss' : 'draw'}`} role="dialog" aria-label="resultado da partida">
        <div class="result-kicker">{win ? 'fim de jogo · você venceu' : loss ? 'fim de jogo' : 'fim de jogo · empate'}</div>
        <h2 class="result-title">{win ? 'Vitória!' : loss ? 'Derrota' : 'Empate'}</h2>
        <p class="muted result-reason">por {reason}{moves ? ` em ${moves} lance${moves > 1 ? 's' : ''}` : ''}</p>
        <div class="result-faceoff">
          <div class={`fo ${win ? 'up' : ''}`}>
            <div class="fo-av"><Clawd mood={myMood} color={me.color} acc={me.acc} /></div>
            <b>{me.name}</b>
            <span class="muted small">{myColor === 'w' ? 'brancas' : 'pretas'}{me.elo != null ? ` · ${me.elo}` : ''}</span>
          </div>
          <div class="fo-score mono">{score(sc)}<span>–</span>{score(1 - sc)}</div>
          <div class={`fo ${loss ? 'up' : ''}`}>
            <div class="fo-av"><Clawd mood={oppMood} color={opp.color} acc={opp.acc} /></div>
            <b>{opp.name}</b>
            <span class="muted small">{myColor === 'w' ? 'pretas' : 'brancas'}{opp.elo != null ? ` · ${opp.elo}` : ''}</span>
          </div>
        </div>
        {delta != null && <p class="mono result-delta" style={{ color: delta >= 0 ? 'var(--olive)' : 'var(--red)' }}>Elo {after} ({delta >= 0 ? '+' : ''}{delta})</p>}
        {note && <p class="small muted center" style={{ marginTop: 6 }}>{note}</p>}
        <div class="grid" style={{ marginTop: 16 }}>{children}</div>
        <button class="btn ghost block" style={{ marginTop: 8 }} onClick={onClose}>Ver o tabuleiro</button>
      </div>
    </div>
  );
}
