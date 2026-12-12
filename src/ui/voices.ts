// Vozes dos tutores: "resmungos" curtos no estilo aldeão (um hum nasal com contorno de tom)
// e o tique baixinho enquanto o balão é digitado. Síntese por formantes, sem arquivos:
// fonte de pulsos (glote) -> ressonadores (boca/nariz) -> envelope.
// Lorde e Bravo ainda não têm voz (continuam com o tique de sempre).
import type { Mood } from './pixel';
import type { PersonaId } from '../tutor/persona';

type Draw = (b: Float32Array, sr: number) => void;
export type Snd = { dur: number; peak: number; draw: Draw };

interface Syl {
  t: number; dur: number;
  /** tom: início, fim, (meio opcional) */
  p: [number, number, number?];
  vowel: keyof typeof VOWELS;
  amp?: number;
  /** ar (ruído) */
  breath?: number;
  a?: number; r?: number;
}

const VOWELS = {
  m: [[250, 70, 1], [1050, 140, 0.18], [2300, 220, 0.05]], // hum de boca fechada
  u: [[320, 80, 1], [820, 120, 0.45], [2300, 200, 0.08]],
  o: [[450, 90, 1], [900, 120, 0.55], [2500, 200, 0.1]],
} as const;

function syl(b: Float32Array, sr: number, o: Syl) {
  const { t: t0, dur, p, vowel, amp = 1, breath = 0, a = 0.03, r = 0.08 } = o;
  const s0 = Math.floor(t0 * sr), n = Math.min(b.length - s0, Math.floor(dur * sr));
  if (n <= 0) return;
  const src = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const k = i / n, t = i / sr;
    const f = p[2] !== undefined
      ? (k < 0.5 ? p[0] + (p[2] - p[0]) * (k * 2) : p[2] + (p[1] - p[2]) * ((k - 0.5) * 2))
      : p[0] * Math.pow(p[1] / p[0], k);
    ph += f / sr;
    if (ph >= 1) ph -= 1;
    // pulso glotal suave (Rosenberg simplificado)
    let g = ph < 0.6 ? 0.5 * (1 - Math.cos(Math.PI * ph / 0.6)) : Math.cos(Math.PI * (ph - 0.6) / 0.8);
    g = g * 2 - 1;
    const v = g + breath * (Math.random() * 2 - 1);
    const env = Math.min(1, t / a) * Math.min(1, (dur - t) / r);
    src[i] = v * env;
  }
  // ressonadores (passa-faixa biquad em paralelo)
  for (const [fc, bw, gain] of VOWELS[vowel]) {
    const w = 2 * Math.PI * fc / sr, q = fc / bw, al = Math.sin(w) / (2 * q);
    const b0 = al, a0 = 1 + al, a1 = -2 * Math.cos(w), a2 = 1 - al;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) {
      const x = src[i];
      const y = (b0 * x - b0 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      b[s0 + i] += amp * gain * y;
    }
  }
}

const S = (dur: number, peak: number, ...syls: Syl[]): Snd => ({ dur, peak: peak * 0.7, draw: (b, sr) => syls.forEach((s) => syl(b, sr, s)) });

/** Tique da digitação: um pulso curtinho no tom de cada tutor (o do Bravo é quadrado, mais áspero). */
const TYPE_PITCH: Record<PersonaId, number> = { gentil: 900, animado: 1250, zen: 640, lorde: 760, sarcastico: 980, bravo: 520 };
const tick = (f: number, rough: boolean): Snd => ({
  dur: 0.03, peak: 0.2,
  draw: (b, sr) => {
    const n = Math.min(b.length, Math.floor(0.03 * sr));
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += f / sr; ph -= Math.floor(ph);
      const v = rough ? (ph < 0.25 ? 1 : -1) * 0.6 : 4 * Math.abs(ph - 0.5) - 1;
      b[i] += v * Math.exp(-t / 0.008) * Math.min(1, t / 0.001);
    }
  },
});

export const VOICE_SET: Record<string, Snd> = {
  'gentil:curioso': S(0.4, 0.6, { t: 0, dur: 0.32, p: [200, 255], vowel: 'm' }),
  'gentil:aprovando': S(0.5, 0.6, { t: 0, dur: 0.16, p: [230, 250], vowel: 'm' }, { t: 0.2, dur: 0.2, p: [250, 280], vowel: 'u' }),
  'gentil:pensando': S(0.6, 0.55, { t: 0, dur: 0.52, p: [230, 190, 215], vowel: 'm', r: 0.2 }),
  'gentil:ops': S(0.5, 0.55, { t: 0, dur: 0.38, p: [260, 190], vowel: 'u', r: 0.15 }),
  'animado:hm': S(0.3, 0.6, { t: 0, dur: 0.18, p: [320, 400], vowel: 'u' }),
  'animado:hmhmhm': S(0.6, 0.6, ...[0, 0.15, 0.3].map((t, i): Syl => ({ t, dur: 0.12, p: [330 + i * 30, 360 + i * 40], vowel: 'u' }))),
  'animado:uou': S(0.5, 0.6, { t: 0, dur: 0.14, p: [300, 360], vowel: 'u' }, { t: 0.15, dur: 0.24, p: [380, 300], vowel: 'o' }),
  'zen:calmo': S(0.9, 0.5, { t: 0, dur: 0.8, p: [160, 148], vowel: 'm', breath: 0.15, a: 0.12, r: 0.35 }),
  'zen:om': S(1.0, 0.5, { t: 0, dur: 0.25, p: [150, 150], vowel: 'o', a: 0.1, r: 0.05 }, { t: 0.22, dur: 0.7, p: [150, 142], vowel: 'm', r: 0.35 }),
  'zen:assentindo': S(0.4, 0.5, { t: 0, dur: 0.3, p: [170, 150], vowel: 'm', breath: 0.1, a: 0.06, r: 0.15 }),
  'sarcastico:hmph': S(0.4, 0.6, { t: 0, dur: 0.14, p: [210, 170], vowel: 'm' }, { t: 0.13, dur: 0.14, p: [160, 150], vowel: 'm', breath: 1.2, amp: 0.6, r: 0.1 }),
  'sarcastico:duvidando': S(0.7, 0.55, { t: 0, dur: 0.6, p: [200, 175, 225], vowel: 'm', r: 0.2 }),
  ...Object.fromEntries((Object.keys(TYPE_PITCH) as PersonaId[]).map((p) => [`tick:${p}`, tick(TYPE_PITCH[p], p === 'bravo')])),
};

/** Qual resmungo combina com o humor da fala (sem entrada = sem voz, usa o tique de sempre). */
const BY_MOOD: Partial<Record<PersonaId, Partial<Record<Mood, string>>>> = {
  gentil: { idle: 'curioso', think: 'pensando', happy: 'aprovando', cheer: 'aprovando', sad: 'ops', shock: 'ops' },
  animado: { idle: 'hm', think: 'hm', happy: 'hmhmhm', cheer: 'hmhmhm', sad: 'uou', shock: 'uou' },
  zen: { idle: 'assentindo', think: 'calmo', happy: 'om', cheer: 'om', sad: 'calmo', shock: 'calmo' },
  sarcastico: { idle: 'hmph', think: 'duvidando', happy: 'hmph', cheer: 'hmph', sad: 'duvidando', shock: 'hmph' },
};
export function voiceFor(p: PersonaId, mood: Mood): string | null {
  const v = BY_MOOD[p]?.[mood];
  return v ? `${p}:${v}` : null;
}
