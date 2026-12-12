// Síntese dos sons do jogo (sem dependências: dá para usar fora do app, numa página de prévia).
// Peças no tabuleiro = madeira (senoides que decaem rápido + estalo de ruído).
// O resto é "chiptune", como nos jogos 2D antigos: onda quadrada (pulso de 12,5/25/50%),
// triângulo e ruído, com envelopes curtos, arpejos e varreduras de tom em degraus.

export type Draw = (b: Float32Array, sr: number) => void;

/** senoide amortecida: amp·sin(2πft)·e^(−t/decay), com 1,5 ms de ataque */
function mode(b: Float32Array, sr: number, t0: number, f: number, decay: number, amp: number) {
  const s0 = Math.floor(t0 * sr), n = Math.min(b.length - s0, Math.floor(decay * 7 * sr)), att = 0.0015 * sr;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    b[s0 + i] += amp * Math.sin(2 * Math.PI * f * t) * Math.exp(-t / decay) * Math.min(1, i / att);
  }
}

/** estalo: ruído filtrado (passa-baixa simples) que some em `dur` */
function click(b: Float32Array, sr: number, t0: number, dur: number, amp: number, bright = 0.5) {
  const s0 = Math.floor(t0 * sr), n = Math.min(b.length - s0, Math.floor(dur * sr));
  let y = 0;
  for (let i = 0; i < n; i++) {
    y += bright * ((Math.random() * 2 - 1) - y);
    b[s0 + i] += amp * y * Math.pow(1 - i / n, 2);
  }
}

/** peça batendo no tabuleiro de madeira */
function wood(b: Float32Array, sr: number, t0: number, pitch = 1, amp = 1) {
  mode(b, sr, t0, 140 * pitch, 0.034, 0.6 * amp);
  mode(b, sr, t0, 395 * pitch, 0.02, 0.42 * amp);
  mode(b, sr, t0, 980 * pitch, 0.011, 0.26 * amp);
  mode(b, sr, t0, 2250 * pitch, 0.005, 0.14 * amp);
  click(b, sr, t0, 0.006, 0.5 * amp, 0.35);
}

// ------------------------------------------------------------ chiptune

export type Wave = 'sq12' | 'sq25' | 'sq50' | 'tri' | 'noise';
export interface Tone {
  t: number;          // início (s)
  dur: number;        // duração da nota (s), antes do release
  f: number;          // frequência inicial (Hz)
  f1?: number;        // frequência final (varredura exponencial)
  steps?: number;     // varredura em degraus (o "power-up" dos videogames)
  wave?: Wave;
  amp?: number;
  d?: number;         // queda do volume (constante de tempo, s); sem `d`, volume fixo
  s?: number;         // nível em que a queda para (0–1)
  r?: number;         // release (s)
  vib?: [number, number]; // vibrato: [Hz, profundidade relativa]
}

/** nota MIDI → Hz */
export const nt = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export function tone(b: Float32Array, sr: number, o: Tone) {
  const { t: t0, dur, f: fa, f1, steps, wave = 'sq50', amp = 1, d, s = 0, r = 0.02, vib } = o;
  const s0 = Math.floor(t0 * sr), n = Math.min(b.length - s0, Math.floor((dur + r) * sr));
  const duty = wave === 'sq12' ? 0.125 : wave === 'sq25' ? 0.25 : 0.5;
  const att = 0.002;
  let ph = 0, nph = 0, lfsr = 1, nv = 1;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let k = Math.min(1, t / dur);
    if (steps) k = Math.floor(k * steps) / steps;
    let f = f1 ? fa * Math.pow(f1 / fa, k) : fa;
    if (vib) f *= 1 + vib[1] * Math.sin(2 * Math.PI * vib[0] * t) * Math.min(1, t / 0.08);
    let v: number;
    if (wave === 'noise') {
      nph += f / sr;
      while (nph >= 1) { nph -= 1; const bit = (lfsr ^ (lfsr >> 1)) & 1; lfsr = (lfsr >> 1) | (bit << 14); nv = lfsr & 1 ? 1 : -1; }
      v = nv;
    } else {
      ph += f / sr; ph -= Math.floor(ph);
      v = wave === 'tri' ? 4 * Math.abs(ph - 0.5) - 1 : ph < duty ? 1 : -1;
    }
    let env = t < att ? t / att : d ? s + (1 - s) * Math.exp(-(t - att) / d) : 1;
    if (t > dur) env *= Math.max(0, 1 - (t - dur) / r);
    b[s0 + i] += amp * v * env;
  }
}

/** Toca as notas num buffer à parte e suaviza (passa-baixa), como o alto-falante de um console. */
function chip(b: Float32Array, sr: number, notes: Tone[], cutoff = 6000) {
  const tmp = new Float32Array(b.length);
  for (const o of notes) tone(tmp, sr, o);
  const a = 1 - Math.exp(-2 * Math.PI * cutoff / sr);
  let y = 0, y2 = 0;
  for (let i = 0; i < b.length; i++) { y += a * (tmp[i] - y); y2 += a * (y - y2); b[i] += y2; }
}

const C4 = nt(60), G3 = nt(55), C5 = nt(72), E5 = nt(76), G5 = nt(79), A4 = nt(69), C6 = nt(84), E6 = nt(88), B5 = nt(83);

export const SOUNDS: Record<string, { dur: number; peak: number; draw: Draw }> = {
  // peças: madeira (iguais às de antes)
  moveSelf: { dur: 0.25, peak: 0.75, draw: (b, sr) => wood(b, sr, 0, 1) },
  moveOpp: { dur: 0.25, peak: 0.62, draw: (b, sr) => wood(b, sr, 0, 0.82, 0.9) },
  capture: { dur: 0.3, peak: 0.9, draw: (b, sr) => { wood(b, sr, 0, 1.6, 0.55); click(b, sr, 0, 0.012, 0.5, 0.9); wood(b, sr, 0.032, 0.95, 1); } },
  castle: { dur: 0.4, peak: 0.75, draw: (b, sr) => { wood(b, sr, 0, 1); wood(b, sr, 0.13, 0.9, 0.85); } },
  premove: { dur: 0.15, peak: 0.35, draw: (b, sr) => wood(b, sr, 0, 1.7, 0.6) },
  // xeque e promoção: a peça na madeira + um efeito 8-bit por cima
  check: { dur: 0.4, peak: 0.75, draw: (b, sr) => { wood(b, sr, 0, 1); chip(b, sr, [
    { t: 0.03, dur: 0.06, f: nt(81), wave: 'sq25', amp: 0.32, d: 0.05, s: 0.3 },
    { t: 0.1, dur: 0.12, f: nt(88), wave: 'sq25', amp: 0.32, d: 0.07, s: 0.2, r: 0.06 },
  ]); } },
  promote: { dur: 0.65, peak: 0.72, draw: (b, sr) => { wood(b, sr, 0, 1); chip(b, sr, [
    { t: 0.05, dur: 0.3, f: nt(60), f1: nt(84), steps: 8, wave: 'sq25', amp: 0.3 },
    { t: 0.36, dur: 0.16, f: nt(91), wave: 'sq50', amp: 0.26, d: 0.08, r: 0.1 },
    { t: 0.36, dur: 0.16, f: nt(84), wave: 'tri', amp: 0.4, d: 0.1, r: 0.1 },
  ]); } },
  // "bonk": dois tons graves descendo
  illegal: { dur: 0.3, peak: 0.3, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.07, f: nt(50), f1: nt(48), wave: 'sq50', amp: 0.6 },
    { t: 0.09, dur: 0.12, f: nt(45), f1: nt(42), wave: 'sq50', amp: 0.6, d: 0.1 },
  ], 2500) },
  // mensagem nova: um tique só, curtinho
  notify: { dur: 0.1, peak: 0.32, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.03, f: nt(91), wave: 'sq50', amp: 0.5, d: 0.018, r: 0.03 },
    { t: 0, dur: 0.03, f: nt(79), wave: 'tri', amp: 0.6, d: 0.02, r: 0.03 },
  ], 5000) },
  start: { dur: 0.6, peak: 0.36, draw: (b, sr) => chip(b, sr, [
    ...[C5, E5, G5].map((f, i) => ({ t: i * 0.065, dur: 0.06, f, wave: 'sq25' as Wave, amp: 0.5, r: 0.01 })),
    { t: 0.195, dur: 0.22, f: C6, wave: 'sq25', amp: 0.5, vib: [7, 0.01], d: 0.25, s: 0.4, r: 0.08 },
    { t: 0.195, dur: 0.25, f: C4, wave: 'tri', amp: 0.7, r: 0.08 },
  ]) },
  end: { dur: 0.55, peak: 0.32, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.1, f: G5, wave: 'sq50', amp: 0.4, r: 0.02 },
    { t: 0.12, dur: 0.28, f: C5, wave: 'sq50', amp: 0.4, d: 0.2, s: 0.3, r: 0.1 },
    { t: 0, dur: 0.1, f: nt(67), wave: 'tri', amp: 0.6 },
    { t: 0.12, dur: 0.3, f: C4, wave: 'tri', amp: 0.6, r: 0.1 },
  ]) },
  win: { dur: 1.0, peak: 0.38, draw: (b, sr) => chip(b, sr, [
    ...[C5, E5, G5, C6].map((f, i) => ({ t: i * 0.08, dur: 0.07, f, wave: 'sq25' as Wave, amp: 0.45, r: 0.01 })),
    { t: 0.34, dur: 0.45, f: E6, wave: 'sq25', amp: 0.45, vib: [6, 0.012], d: 0.4, s: 0.5, r: 0.15 },
    { t: 0.34, dur: 0.45, f: C6, wave: 'sq50', amp: 0.25, d: 0.4, s: 0.5, r: 0.15 },
    { t: 0, dur: 0.18, f: C4, wave: 'tri', amp: 0.7 },
    { t: 0.2, dur: 0.12, f: G3, wave: 'tri', amp: 0.7 },
    { t: 0.34, dur: 0.45, f: C4, wave: 'tri', amp: 0.7, r: 0.15 },
  ]) },
  lose: { dur: 1.1, peak: 0.3, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.18, f: nt(67), wave: 'sq50', amp: 0.4, r: 0.03 },
    { t: 0.22, dur: 0.18, f: nt(66), wave: 'sq50', amp: 0.4, r: 0.03 },
    { t: 0.44, dur: 0.5, f: nt(65), f1: nt(62), wave: 'sq50', amp: 0.4, vib: [7, 0.02], r: 0.12 },
    { t: 0, dur: 0.18, f: nt(55), wave: 'tri', amp: 0.6, r: 0.03 },
    { t: 0.22, dur: 0.18, f: nt(54), wave: 'tri', amp: 0.6, r: 0.03 },
    { t: 0.44, dur: 0.5, f: nt(53), f1: nt(50), wave: 'tri', amp: 0.6, r: 0.12 },
  ], 4000) },
  draw: { dur: 0.6, peak: 0.34, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.09, f: E5, wave: 'sq25', amp: 0.4, r: 0.02 },
    { t: 0.14, dur: 0.28, f: E5, wave: 'sq25', amp: 0.4, d: 0.2, s: 0.3, r: 0.1 },
    { t: 0.14, dur: 0.3, f: A4, wave: 'tri', amp: 0.6, r: 0.1 },
  ]) },
  lowTime: { dur: 0.5, peak: 0.3, draw: (b, sr) => chip(b, sr, [0, 0.2, 0.4].map((t, i) => (
    { t, dur: 0.05, f: i % 2 ? nt(90) : nt(93), wave: 'sq50' as Wave, amp: 0.5, d: 0.03, r: 0.02 }))) },
  // acerto: a "moedinha"
  good: { dur: 0.42, peak: 0.36, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.06, f: B5, wave: 'sq50', amp: 0.5, r: 0.005 },
    { t: 0.06, dur: 0.22, f: E6, wave: 'sq50', amp: 0.5, d: 0.1, r: 0.08 },
  ]) },
  // erro: zumbido grave caindo
  bad: { dur: 0.32, peak: 0.27, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.22, f: nt(52), f1: nt(43), wave: 'sq12', amp: 0.6, d: 0.2, s: 0.4, r: 0.06 },
    { t: 0, dur: 0.05, f: 1800, wave: 'noise', amp: 0.15, d: 0.03 },
  ], 3000) },
  // o "tique" do tutor quando começa a falar (não mudou)
  blip: { dur: 0.08, peak: 0.12, draw: (b, sr) => mode(b, sr, 0, 1600, 0.012, 1) },
  star: { dur: 0.5, peak: 0.3, draw: (b, sr) => chip(b, sr, [0, 0.18].flatMap((t0, e) =>
    [nt(88), nt(92), nt(95), nt(100)].map((f, i) => ({ t: t0 + i * 0.045, dur: 0.05, f, wave: 'sq12' as Wave, amp: e ? 0.18 : 0.5, d: 0.05, r: 0.03 })))) },
};

/** Calcula as amostras de um som (normalizadas no pico do som). */
export function renderSound(name: string, sr: number, set = SOUNDS): Float32Array {
  const s = set[name];
  const d = new Float32Array(Math.ceil(s.dur * sr));
  s.draw(d, sr);
  let max = 0; for (let i = 0; i < d.length; i++) max = Math.max(max, Math.abs(d[i]));
  const k = max > 0 ? s.peak / max : 1;
  const fade = Math.min(d.length, Math.floor(0.01 * sr));
  for (let i = 0; i < d.length; i++) d[i] *= k * (i > d.length - fade ? (d.length - i) / fade : 1);
  return d;
}
