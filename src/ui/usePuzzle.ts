import { useEffect, useRef, useState } from 'preact/hooks';
import { Chess } from 'chess.js';
import { playUci } from '../chess/util';
import { moveSound } from './sound';

export type Accept = 'exact' | 'mate' | 'check' | 'any';
export interface PuzzleSpec {
  fen: string; moves: string[]; opponentFirst: boolean; accept?: Accept;
  /** lances alternativos aceitos no 1º lance do solucionador (encerram o puzzle) */
  alt?: string[];
}
export type PzStatus = 'intro' | 'play' | 'wrong' | 'solved' | 'shown';

/** Estado de um puzzle no tabuleiro: o adversário joga sozinho; você precisa achar os seus lances. */
export function usePuzzle(spec: PuzzleSpec | null, key: string) {
  const [fen, setFen] = useState(spec?.fen ?? '');
  const [idx, setIdx] = useState(0);
  const [status, setStatus] = useState<PzStatus>('intro');
  const [last, setLast] = useState<string | null>(null);
  const [wrong, setWrongState] = useState<{ uci: string; fenBefore: string } | null>(null);
  // refs: retry() pode ser chamado de um setTimeout criado antes do lance errado (closure antiga)
  const wrongRef = useRef<{ uci: string; fenBefore: string } | null>(null);
  const setWrong = (w: { uci: string; fenBefore: string } | null) => { wrongRef.current = w; setWrongState(w); };
  const idxRef = useRef(0);
  idxRef.current = idx;
  const timers = useRef<number[]>([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };

  const solver: 'w' | 'b' = spec ? ((spec.fen.split(' ')[1] === 'w') !== spec.opponentFirst ? 'w' : 'b') : 'w';

  useEffect(() => {
    clear();
    if (!spec) return;
    setFen(spec.fen); setIdx(0); setLast(null); setWrong(null);
    if (spec.opponentFirst) {
      setStatus('intro');
      later(() => {
        const c = new Chess(spec.fen); const m = playUci(c, spec.moves[0]);
        if (m) { moveSound(m.san, false); setFen(c.fen()); setLast(spec.moves[0]); }
        setIdx(1); setStatus('play');
      }, 650);
    } else setStatus('play');
    return clear;
  }, [key]);

  /** Retorna o resultado da tentativa. */
  function attempt(uci: string): 'ok' | 'solved' | 'wrong' | 'ignored' {
    if (!spec || status !== 'play') return 'ignored';
    const c = new Chess(fen);
    const m = playUci(c, uci);
    if (!m) return 'ignored';
    const expected = spec.moves[idx];
    const accept = spec.accept ?? 'exact';
    let ok = uci === expected;
    if (!ok && expected) {
      // qualquer mate serve quando a solução é mate
      const t = new Chess(fen); const em = playUci(t, expected);
      if (em && t.isCheckmate() && c.isCheckmate()) ok = true;
    }
    if (!ok && accept === 'mate' && c.isCheckmate()) ok = true;
    if (!ok && accept === 'check' && c.inCheck()) ok = true;
    if (!ok && accept === 'any') ok = true;
    const viaAlt = !ok && !!spec.alt?.includes(uci) && idx === (spec.opponentFirst ? 1 : 0);
    if (viaAlt) ok = true;
    moveSound(m.san);
    setLast(uci);
    if (!ok) {
      setWrong({ uci, fenBefore: fen });
      setFen(c.fen());
      setStatus('wrong');
      return 'wrong';
    }
    setFen(c.fen());
    const nextIdx = idx + 1;
    if (nextIdx >= spec.moves.length || c.isGameOver() || viaAlt) {
      setIdx(nextIdx); setStatus('solved'); return 'solved';
    }
    // resposta do adversário
    setIdx(nextIdx);
    setStatus('intro');
    later(() => {
      const c2 = new Chess(c.fen()); const r = playUci(c2, spec.moves[nextIdx]);
      if (r) { moveSound(r.san, false); setFen(c2.fen()); setLast(spec.moves[nextIdx]); }
      const ni = nextIdx + 1;
      setIdx(ni);
      if (ni >= spec.moves.length) setStatus('solved'); else setStatus('play');
    }, 420);
    return 'ok';
  }

  /** Volta para antes do lance errado. */
  function retry() {
    const w = wrongRef.current;
    if (!w) return;
    setFen(w.fenBefore); setWrong(null); setStatus('play');
    const i = idxRef.current;
    setLast(i > 0 ? spec!.moves[i - 1] : null);
  }

  /** Mostra a solução lance a lance. */
  function showSolution() {
    if (!spec) return;
    clear();
    let f = wrong ? wrong.fenBefore : fen;
    setWrong(null);
    setStatus('shown');
    let i = idx;
    setFen(f);
    const step = () => {
      if (i >= spec.moves.length) return;
      const c = new Chess(f); const m = playUci(c, spec.moves[i]);
      if (!m) return;
      moveSound(m.san); f = c.fen(); setFen(f); setLast(spec.moves[i]); i++; setIdx(i);
      later(step, 750);
    };
    later(step, 300);
  }

  const expectedNow = spec && status === 'play' ? spec.moves[idx] : null;
  return { fen, idx, status, last, wrong, attempt, retry, showSolution, solver, expectedNow };
}
