// Ritmos de jogo. "10+5" = 10 minutos para cada jogador e +5 segundos no seu relógio a cada
// lance que você faz (o "acréscimo"). "10 min" = sem acréscimo: o tempo só diminui.

export interface ClockOpt { v: string; min: number; inc: number }

/** Só o tempo: zerou na sua vez, perdeu. */
export const PLAIN: ClockOpt[] = [3, 5, 10, 15, 30].map((min) => ({ v: `${min}+0`, min, inc: 0 }));
/** Com acréscimo: cada lance devolve alguns segundos. */
export const WITH_INC: ClockOpt[] = ([[3, 2], [5, 3], [10, 5], [15, 10]] as const).map(([min, inc]) => ({ v: `${min}+${inc}`, min, inc }));

/** "10+5" → { min: 10, inc: 5 }; "none" (ou inválido) → null. */
export function parseClock(v: string): { min: number; inc: number } | null {
  if (!v || v === 'none') return null;
  const [a, b] = v.split('+').map(Number);
  return Number.isFinite(a) && a > 0 ? { min: a, inc: Number.isFinite(b) && b > 0 ? b : 0 } : null;
}

export const clockLabel = (min: number, inc: number) => (inc ? `${min}+${inc}` : `${min} min`);

/** Relógio em milissegundos (como vai na sala online) a partir de "10+5" / "none". */
export function clockToTc(v: string): { base: number; inc: number } | null {
  const c = parseClock(v);
  return c ? { base: c.min * 60e3, inc: c.inc * 1e3 } : null;
}
/** O contrário: { base, inc } em ms → "10+5" (ou "none" sem relógio), o valor do seletor. */
export const tcToClock = (tc: { base: number; inc: number } | null) => (tc ? `${Math.round(tc.base / 60000)}+${Math.round(tc.inc / 1000)}` : 'none');

/** Explicação curta do ritmo escolhido (aparece embaixo do seletor). */
export function clockExplain(v: string): string {
  const c = parseClock(v);
  if (!c) return 'Sem relógio: cada um pensa o quanto quiser.';
  const base = `${c.min} minuto${c.min > 1 ? 's' : ''} para cada jogador (o seu relógio só anda na sua vez)`;
  if (!c.inc) return `${base}. O tempo só diminui: quem zerar o relógio na própria vez perde.`;
  return `${base} e, a cada lance que você faz, +${c.inc} segundos no seu relógio. Por isso dá para jogar mais do que ${c.min} minutos. Quem zerar o relógio na própria vez perde.`;
}
