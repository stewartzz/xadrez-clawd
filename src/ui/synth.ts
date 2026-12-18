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
  // moedas: a moedinha clássica, mais alta e com um brilho no fim
  coin: { dur: 0.5, peak: 0.34, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.05, f: nt(83), wave: 'sq25', amp: 0.5, r: 0.005 },
    { t: 0.05, dur: 0.2, f: nt(88), wave: 'sq25', amp: 0.5, d: 0.12, r: 0.1 },
    { t: 0.12, dur: 0.12, f: nt(100), wave: 'sq12', amp: 0.14, d: 0.06, r: 0.06 },
  ]) },
  // o "tique" do tutor quando começa a falar (não mudou)
  blip: { dur: 0.08, peak: 0.12, draw: (b, sr) => mode(b, sr, 0, 1600, 0.012, 1) },
  dm: { dur: 0.35, peak: 0.34, draw: (b, sr) => chip(b, sr, [{ t: 0, dur: 0.06, f: nt(81), wave: 'tri', amp: 0.7 }, { t: 0.08, dur: 0.16, f: nt(88), wave: 'tri', amp: 0.7, d: 0.12, r: 0.06 }]) },
  star: { dur: 0.5, peak: 0.3, draw: (b, sr) => chip(b, sr, [0, 0.18].flatMap((t0, e) =>
    [nt(88), nt(92), nt(95), nt(100)].map((f, i) => ({ t: t0 + i * 0.045, dur: 0.05, f, wave: 'sq12' as Wave, amp: e ? 0.18 : 0.5, d: 0.05, r: 0.03 })))) },
};

// ------------------------------------------------------------ pacotes de som das peças (lojinha)

/** bolha: senoide que sobe de tom e some ("ploc") */
function bubble(b: Float32Array, sr: number, t0: number, f: number, amp = 1, dur = 0.06) {
  const s0 = Math.floor(t0 * sr), n = Math.min(b.length - s0, Math.floor(dur * 2 * sr));
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (f * (1 + 1.4 * Math.min(1, t / dur))) / sr;
    b[s0 + i] += amp * Math.sin(2 * Math.PI * ph) * Math.min(1, i / (0.002 * sr)) * Math.exp(-t / (dur * 0.45));
  }
}

/** sininho de cristal: parciais inarmônicos que somem devagar */
function bell(b: Float32Array, sr: number, t0: number, f: number, amp = 1) {
  mode(b, sr, t0, f, 0.22, 0.6 * amp);
  mode(b, sr, t0, f * 2.76, 0.1, 0.3 * amp);
  mode(b, sr, t0, f * 5.4, 0.045, 0.16 * amp);
  click(b, sr, t0, 0.003, 0.15 * amp, 0.9);
}

/** pedra: batida grave e um estalo seco */
function stone(b: Float32Array, sr: number, t0: number, pitch = 1, amp = 1) {
  mode(b, sr, t0, 95 * pitch, 0.045, 0.7 * amp);
  mode(b, sr, t0, 260 * pitch, 0.02, 0.35 * amp);
  click(b, sr, t0, 0.012, 0.9 * amp, 0.85);
}

const blip = (f: number, amp = 0.5): Tone => ({ t: 0, dur: 0.035, f, wave: 'sq25', amp, d: 0.03, r: 0.02 });

/** Os sons das peças de cada pacote: `nome@pacote`. Os outros sons (xeque, fim...) não mudam. */
export const PACK_SOUNDS: Record<string, { dur: number; peak: number; draw: Draw }> = {
  'moveSelf@chip': { dur: 0.12, peak: 0.42, draw: (b, sr) => chip(b, sr, [blip(nt(76)), { ...blip(nt(83), 0.4), t: 0.035 }]) },
  'moveOpp@chip': { dur: 0.12, peak: 0.36, draw: (b, sr) => chip(b, sr, [blip(nt(71)), { ...blip(nt(76), 0.4), t: 0.035 }]) },
  'capture@chip': { dur: 0.2, peak: 0.5, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.08, f: 3000, f1: 500, wave: 'noise', amp: 0.45, d: 0.05 },
    { t: 0, dur: 0.1, f: nt(79), f1: nt(64), steps: 4, wave: 'sq50', amp: 0.4, d: 0.07, r: 0.03 },
  ]) },
  'castle@chip': { dur: 0.25, peak: 0.42, draw: (b, sr) => chip(b, sr, [blip(nt(72)), { ...blip(nt(79)), t: 0.1 }]) },
  'premove@chip': { dur: 0.08, peak: 0.25, draw: (b, sr) => chip(b, sr, [blip(nt(88), 0.4)]) },

  'moveSelf@bolha': { dur: 0.16, peak: 0.6, draw: (b, sr) => bubble(b, sr, 0, 420) },
  'moveOpp@bolha': { dur: 0.16, peak: 0.5, draw: (b, sr) => bubble(b, sr, 0, 330) },
  'capture@bolha': { dur: 0.22, peak: 0.7, draw: (b, sr) => { bubble(b, sr, 0, 520, 0.8, 0.04); bubble(b, sr, 0.05, 300, 1, 0.07); } },
  'castle@bolha': { dur: 0.28, peak: 0.6, draw: (b, sr) => { bubble(b, sr, 0, 380); bubble(b, sr, 0.11, 470); } },
  'premove@bolha': { dur: 0.1, peak: 0.3, draw: (b, sr) => bubble(b, sr, 0, 700, 1, 0.03) },

  'moveSelf@vidro': { dur: 0.8, peak: 0.4, draw: (b, sr) => bell(b, sr, 0, 1320) },
  'moveOpp@vidro': { dur: 0.8, peak: 0.34, draw: (b, sr) => bell(b, sr, 0, 1047) },
  'capture@vidro': { dur: 0.9, peak: 0.48, draw: (b, sr) => { bell(b, sr, 0, 1568, 0.8); bell(b, sr, 0.05, 988); } },
  'castle@vidro': { dur: 0.95, peak: 0.42, draw: (b, sr) => { bell(b, sr, 0, 1175); bell(b, sr, 0.12, 1480); } },
  'premove@vidro': { dur: 0.5, peak: 0.22, draw: (b, sr) => bell(b, sr, 0, 1760, 0.6) },

  'moveSelf@pedra': { dur: 0.3, peak: 0.8, draw: (b, sr) => stone(b, sr, 0, 1) },
  'moveOpp@pedra': { dur: 0.3, peak: 0.66, draw: (b, sr) => stone(b, sr, 0, 0.85, 0.9) },
  'capture@pedra': { dur: 0.35, peak: 0.95, draw: (b, sr) => { click(b, sr, 0, 0.015, 0.8, 0.95); stone(b, sr, 0.03, 0.9, 1.1); } },
  'castle@pedra': { dur: 0.45, peak: 0.8, draw: (b, sr) => { stone(b, sr, 0, 1); stone(b, sr, 0.13, 0.88, 0.9); } },
  'premove@pedra': { dur: 0.15, peak: 0.35, draw: (b, sr) => stone(b, sr, 0, 1.6, 0.6) },
};
Object.assign(SOUNDS, PACK_SOUNDS);

// ------------------------------------------------------------ xeque e xeque-mate (lojinha)
// Cada pacote tem `check@pacote` e `mate@pacote`; sem pacote, o mate usa o som do xeque.

/** gongo/sino grave: parciais inarmônicos longos */
function gong(b: Float32Array, sr: number, t0: number, f: number, amp = 1) {
  mode(b, sr, t0, f, 0.6, 0.6 * amp);
  mode(b, sr, t0, f * 1.48, 0.4, 0.35 * amp);
  mode(b, sr, t0, f * 2.33, 0.25, 0.25 * amp);
  mode(b, sr, t0, f * 3.9, 0.1, 0.12 * amp);
  click(b, sr, t0, 0.01, 0.3 * amp, 0.6);
}
/** tambor: corpo grave + pele (ruído) */
function drum(b: Float32Array, sr: number, t0: number, f = 120, amp = 1, snare = 0.5) {
  mode(b, sr, t0, f, 0.09, 0.9 * amp);
  mode(b, sr, t0, f * 1.6, 0.04, 0.4 * amp);
  click(b, sr, t0, 0.09, snare * amp, 0.8);
}
/** metal batendo (espada) */
function clang(b: Float32Array, sr: number, t0: number, f = 1100, amp = 1) {
  for (const [k, d, a] of [[1, 0.35, 0.5], [2.41, 0.25, 0.35], [3.86, 0.18, 0.3], [5.12, 0.1, 0.25], [7.3, 0.06, 0.15]] as const) mode(b, sr, t0, f * k, d, a * amp);
  click(b, sr, t0, 0.008, 0.9 * amp, 0.95);
}
/** chiado que varre (golpe no ar) */
function swoosh(b: Float32Array, sr: number, t0: number, dur: number, amp = 1) {
  const s0 = Math.floor(t0 * sr), n = Math.min(b.length - s0, Math.floor(dur * sr));
  let y = 0;
  for (let i = 0; i < n; i++) {
    const k = i / n, bright = 0.05 + 0.6 * k;
    y += bright * ((Math.random() * 2 - 1) - y);
    b[s0 + i] += amp * y * Math.sin(Math.PI * k);
  }
}

export const CHECK_SOUNDS: Record<string, { dur: number; peak: number; draw: Draw }> = {
  'check@sino': { dur: 0.9, peak: 0.55, draw: (b, sr) => { wood(b, sr, 0, 1, 0.7); bell(b, sr, 0.02, 1568); bell(b, sr, 0.02, 2093, 0.5); } },
  'mate@sino': { dur: 2.2, peak: 0.7, draw: (b, sr) => { wood(b, sr, 0, 1); bell(b, sr, 0.03, 2093); bell(b, sr, 0.2, 1568); bell(b, sr, 0.37, 1319); gong(b, sr, 0.55, 98, 1.2); } },
  'check@sirene': { dur: 0.6, peak: 0.42, draw: (b, sr) => { wood(b, sr, 0, 1, 0.7); chip(b, sr, [
    { t: 0.03, dur: 0.12, f: nt(79), wave: 'sq50', amp: 0.4 }, { t: 0.16, dur: 0.12, f: nt(74), wave: 'sq50', amp: 0.4 },
    { t: 0.29, dur: 0.12, f: nt(79), wave: 'sq50', amp: 0.4, r: 0.05 }], 4000); } },
  'mate@sirene': { dur: 1.6, peak: 0.55, draw: (b, sr) => { wood(b, sr, 0, 1); chip(b, sr, [
    { t: 0.03, dur: 0.45, f: nt(67), f1: nt(86), wave: 'sq25', amp: 0.4 }, { t: 0.48, dur: 0.45, f: nt(86), f1: nt(67), wave: 'sq25', amp: 0.4 },
    { t: 0.95, dur: 0.4, f: 300, f1: 40, wave: 'noise', amp: 0.6, d: 0.25, r: 0.1 },
    { t: 0.95, dur: 0.35, f: nt(43), f1: nt(31), wave: 'tri', amp: 0.7, d: 0.3, r: 0.1 }], 3500); } },
  'check@tambor': { dur: 0.5, peak: 0.8, draw: (b, sr) => { wood(b, sr, 0, 1, 0.6); drum(b, sr, 0.02, 180, 1, 0.8); drum(b, sr, 0.14, 120, 0.9, 0.3); } },
  'mate@tambor': { dur: 2.2, peak: 0.85, draw: (b, sr) => {
    wood(b, sr, 0, 1);
    for (let i = 0; i < 12; i++) drum(b, sr, 0.03 + i * 0.045, 200, 0.35 + i * 0.04, 0.9);
    drum(b, sr, 0.6, 90, 1.3, 0.4); click(b, sr, 0.6, 1.4, 0.55, 0.97);
  } },
  'check@fanfarra': { dur: 0.6, peak: 0.42, draw: (b, sr) => { wood(b, sr, 0, 1, 0.7); chip(b, sr, [
    { t: 0.04, dur: 0.08, f: nt(72), wave: 'sq25', amp: 0.45 }, { t: 0.14, dur: 0.25, f: nt(79), wave: 'sq25', amp: 0.45, d: 0.2, s: 0.4, r: 0.08 },
    { t: 0.14, dur: 0.25, f: nt(67), wave: 'tri', amp: 0.6, r: 0.08 }]); } },
  'mate@fanfarra': { dur: 1.7, peak: 0.5, draw: (b, sr) => { wood(b, sr, 0, 1); chip(b, sr, [
    ...[72, 72, 72].map((m, i) => ({ t: 0.05 + i * 0.11, dur: 0.07, f: nt(m), wave: 'sq25' as Wave, amp: 0.45 })),
    { t: 0.4, dur: 0.3, f: nt(79), wave: 'sq25', amp: 0.45 }, { t: 0.72, dur: 0.12, f: nt(76), wave: 'sq25', amp: 0.45 },
    { t: 0.86, dur: 0.6, f: nt(84), wave: 'sq25', amp: 0.5, vib: [6, 0.012], d: 0.5, s: 0.5, r: 0.15 },
    { t: 0.4, dur: 0.4, f: nt(55), wave: 'tri', amp: 0.6 }, { t: 0.86, dur: 0.6, f: nt(48), wave: 'tri', amp: 0.7, r: 0.15 },
    { t: 0.86, dur: 0.6, f: nt(76), wave: 'sq12', amp: 0.25, r: 0.15 }]); } },
  'check@espada': { dur: 0.7, peak: 0.6, draw: (b, sr) => { swoosh(b, sr, 0, 0.12, 0.5); clang(b, sr, 0.11, 1250); } },
  'mate@espada': { dur: 1.6, peak: 0.75, draw: (b, sr) => { swoosh(b, sr, 0, 0.22, 0.7); clang(b, sr, 0.2, 980, 1.1); clang(b, sr, 0.24, 1470, 0.6); drum(b, sr, 0.24, 70, 1.2, 0.6); } },
};
Object.assign(SOUNDS, CHECK_SOUNDS);

// ------------------------------------------------------------ roleta e skins com som (lojinha)

/** trovão: ruído grave que rola e some */
function rumble(b: Float32Array, sr: number, t0: number, dur: number, amp = 1) {
  const s0 = Math.floor(t0 * sr), n = Math.min(b.length - s0, Math.floor(dur * sr));
  let y = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    y += 0.04 * ((Math.random() * 2 - 1) - y); y2 += 0.08 * (y - y2);
    const crack = k < 0.06 ? 1 + 3 * (1 - k / 0.06) : 1;
    b[s0 + i] += amp * y2 * 9 * crack * Math.pow(1 - k, 1.6) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 3.5 * k * dur));
  }
}

/** Animações da roleta: `emo@<animação>`. */
export const EMOTE_SOUNDS: Record<string, { dur: number; peak: number; draw: Draw }> = {
  // "oi": dois bipes subindo
  'emo@greet': { dur: 0.3, peak: 0.4, draw: (b, sr) => chip(b, sr, [blip(nt(79), 0.5), { ...blip(nt(84), 0.5), t: 0.1, dur: 0.08 }]) },
  'emo@yay': { dur: 0.5, peak: 0.42, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.07, f: nt(76), wave: 'sq25', amp: 0.45 }, { t: 0.08, dur: 0.07, f: nt(79), wave: 'sq25', amp: 0.45 },
    { t: 0.16, dur: 0.2, f: nt(84), wave: 'sq25', amp: 0.45, d: 0.15, r: 0.08 }]) },
  // "hm?": tom subindo como pergunta
  // "ops!": dois tons caindo
  'emo@error': { dur: 0.35, peak: 0.42, draw: (b, sr) => chip(b, sr, [{ t: 0, dur: 0.06, f: nt(76), wave: 'sq25', amp: 0.5 }, { t: 0.08, dur: 0.16, f: nt(72), f1: nt(64), wave: 'sq25', amp: 0.5, d: 0.12, r: 0.05 }]) },
  'emo@wait': { dur: 0.45, peak: 0.4, draw: (b, sr) => chip(b, sr, [{ t: 0, dur: 0.32, f: nt(64), f1: nt(71), wave: 'tri', amp: 0.8, vib: [7, 0.01], r: 0.08 }], 3500) },
  // ronco: ruído grave entrando e saindo, duas vezes
  'emo@asleep': { dur: 1.9, peak: 0.35, draw: (b, sr) => { for (const t of [0, 0.95]) chip(b, sr, [{ t, dur: 0.55, f: 180, f1: 90, wave: 'noise', amp: 0.4, r: 0.2 }, { t, dur: 0.55, f: nt(40), wave: 'tri', amp: 0.5, vib: [22, 0.04], r: 0.2 }], 1200); } },
  // óculos thug: risco de disco, os óculos caindo em degraus e o grave do "deal with it"
  'emo@shades': { dur: 1.6, peak: 0.6, draw: (b, sr) => { swoosh(b, sr, 0, 0.14, 0.6); chip(b, sr, [
    { t: 0.12, dur: 0.6, f: nt(84), f1: nt(60), steps: 4, wave: 'sq12', amp: 0.3 },
    { t: 0.82, dur: 0.16, f: nt(36), wave: 'sq50', amp: 0.45, d: 0.12 },
    { t: 0.82, dur: 0.5, f: nt(48), f1: nt(24), wave: 'tri', amp: 0.8, d: 0.3, r: 0.1 },
    { t: 1.05, dur: 0.08, f: nt(43), wave: 'sq25', amp: 0.35 }, { t: 1.2, dur: 0.14, f: nt(36), wave: 'sq25', amp: 0.35, d: 0.1 }], 3500); } },
  // bravo: resmungo grave tremido e dois pisões
  'emo@angry': { dur: 1.1, peak: 0.6, draw: (b, sr) => { chip(b, sr, [{ t: 0, dur: 0.6, f: nt(43), f1: nt(40), wave: 'sq50', amp: 0.5, vib: [16, 0.07], r: 0.1 }], 1800); drum(b, sr, 0.62, 90, 1, 0.6); drum(b, sr, 0.84, 80, 1, 0.6); } },
  // pensante: "hmmm" e, quando a lâmpada acende, um plim
  'emo@ponder': { dur: 2.3, peak: 0.45, draw: (b, sr) => { chip(b, sr, [{ t: 0, dur: 0.9, f: nt(57), f1: nt(55), wave: 'tri', amp: 0.7, vib: [5, 0.015], r: 0.15 }], 2500); bell(b, sr, 1.54, 1568); bell(b, sr, 1.62, 2349, 0.6); } },
  // risada: "ha ha ha ha" descendo
  'emo@laugh': { dur: 0.9, peak: 0.45, draw: (b, sr) => chip(b, sr, [76, 74, 72, 69].flatMap((m, i) => [
    { t: i * 0.15, dur: 0.08, f: nt(m), f1: nt(m - 2), wave: 'sq25' as Wave, amp: 0.45, d: 0.06, r: 0.03 },
    { t: i * 0.15, dur: 0.03, f: 4000, wave: 'noise' as Wave, amp: 0.15, r: 0.02 }]), 4500) },
  // chorão: um "hm-hmmm" triste de boca fechada, caindo devagar (nada de sirene)
  'emo@cry': { dur: 1.35, peak: 0.34, draw: (b, sr) => { hum(b, sr, 0, 0.2, nt(63), nt(62), 0.8); hum(b, sr, 0.3, 0.85, nt(62), nt(55), 1); } },
  // apaixonado: "tum-tum" de coração e um brilho
  'emo@love': { dur: 1.2, peak: 0.55, draw: (b, sr) => { drum(b, sr, 0, 70, 0.9, 0.1); drum(b, sr, 0.16, 60, 0.7, 0.1); drum(b, sr, 0.6, 70, 0.9, 0.1); drum(b, sr, 0.76, 60, 0.7, 0.1);
    chip(b, sr, [{ t: 0.3, dur: 0.12, f: nt(79), wave: 'tri', amp: 0.4 }, { t: 0.42, dur: 0.3, f: nt(84), wave: 'tri', amp: 0.4, d: 0.2, r: 0.1 }]); } },
  // placa GG: tá-dá
  'emo@gg': { dur: 0.8, peak: 0.45, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.08, f: nt(72), wave: 'sq25', amp: 0.45 }, { t: 0.1, dur: 0.4, f: nt(79), wave: 'sq25', amp: 0.45, vib: [6, 0.01], d: 0.3, s: 0.4, r: 0.12 },
    { t: 0.1, dur: 0.4, f: nt(64), wave: 'tri', amp: 0.6, r: 0.12 }]) },
};
Object.assign(SOUNDS, EMOTE_SOUNDS);

/** Efeitos da tela de vitória: `fx@<efeito>` (confete é o de sempre). Tocam com o cartão de resultado. */
export const FX_SOUNDS: Record<string, { dur: number; peak: number; draw: Draw }> = {
  // confete: estouro do lança-confete e o papel caindo
  'fx@confete': { dur: 1.3, peak: 0.6, draw: (b, sr) => { click(b, sr, 0, 0.03, 1, 0.95); drum(b, sr, 0, 160, 0.6, 0.9); swoosh(b, sr, 0.05, 0.18, 0.5);
    for (let i = 0; i < 14; i++) click(b, sr, 0.2 + i * 0.065 + (i % 3) * 0.013, 0.012, 0.18 - i * 0.008, 0.95); } },
  // corações: bolhinhas subindo, uma atrás da outra
  'fx@coracoes': { dur: 1.5, peak: 0.55, draw: (b, sr) => { [0, 0.16, 0.3, 0.5, 0.62, 0.8].forEach((t, i) => bubble(b, sr, t, 520 + i * 70, 0.9, 0.08));
    chip(b, sr, [{ t: 0.9, dur: 0.12, f: nt(79), wave: 'tri', amp: 0.4 }, { t: 1.02, dur: 0.3, f: nt(84), wave: 'tri', amp: 0.4, d: 0.2, r: 0.1 }]); } },
  // estrelas: brilhinhos agudos espalhados
  'fx@estrelas': { dur: 1.8, peak: 0.45, draw: (b, sr) => { [[0, 2637], [0.14, 3520], [0.3, 3136], [0.42, 4186], [0.6, 2794], [0.74, 3951], [0.92, 3520], [1.08, 4699]].forEach(([t, f], i) => bell(b, sr, t, f, 0.9 - i * 0.07)); } },
  // fogos: assovio subindo e o estouro, três vezes
  'fx@fogos': { dur: 2.4, peak: 0.75, draw: (b, sr) => { for (const [t, p] of [[0, 1], [0.55, 1.2], [1.05, 0.85]]) {
    chip(b, sr, [{ t, dur: 0.35, f: 900 * p, f1: 2400 * p, wave: 'sq12', amp: 0.18, r: 0.02 }], 5000);
    drum(b, sr, t + 0.37, 60, 1.1, 1); click(b, sr, t + 0.37, 0.5, 0.5, 0.5);
    for (let i = 0; i < 6; i++) click(b, sr, t + 0.5 + i * 0.05, 0.01, 0.2, 0.95);
  } } },
  // chuva de moedas: plim-plim de moedinha caindo em cascata
  'fx@moedas': { dur: 1.8, peak: 0.5, draw: (b, sr) => chip(b, sr, Array.from({ length: 9 }, (_, i): Tone[] => [
    { t: i * 0.13 + (i % 2) * 0.03, dur: 0.05, f: nt(83 + (i % 3)), wave: 'sq25', amp: 0.4 },
    { t: i * 0.13 + (i % 2) * 0.03 + 0.05, dur: 0.16, f: nt(88 + (i % 3)), wave: 'sq25', amp: 0.4, d: 0.1, r: 0.05 }]).flat()) },
};
Object.assign(SOUNDS, FX_SOUNDS);

/** Skins mais caras têm som próprio: `skin@<skin>` (toca no começo da partida e ao escolher a skin). */
export const SKIN_SOUNDS: Record<string, { dur: number; peak: number; draw: Draw }> = {
  // diamante: cristais brilhando, subindo
  'skin@diamante': { dur: 1.3, peak: 0.5, draw: (b, sr) => [2093, 2637, 3136, 4186, 5274].forEach((f, i) => bell(b, sr, i * 0.07, f, 1 - i * 0.12)) },
  // unicórnio: harpa mágica subindo e brilhinhos
  'skin@unicornio': { dur: 1.4, peak: 0.45, draw: (b, sr) => { chip(b, sr, [72, 76, 79, 84, 88, 91, 96].map((m, i) => ({ t: i * 0.06, dur: 0.12, f: nt(m), wave: 'tri' as Wave, amp: 0.5, d: 0.15, r: 0.15 }))); bell(b, sr, 0.45, 3136, 0.5); bell(b, sr, 0.55, 4186, 0.4); } },
  // nuvem: trovãozinho
  'skin@nuvem': { dur: 1.6, peak: 0.7, draw: (b, sr) => { rumble(b, sr, 0, 1.5, 1); } },
  // gatinho: miau
  'skin@gatinho': { dur: 0.7, peak: 0.45, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.14, f: nt(74), f1: nt(81), wave: 'sq25', amp: 0.45 },
    { t: 0.14, dur: 0.34, f: nt(81), f1: nt(70), wave: 'sq25', amp: 0.45, vib: [9, 0.02], r: 0.1 }], 3000) },
  // coroa: fanfarra real curtinha
  'skin@crown': { dur: 1.0, peak: 0.45, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.1, f: nt(67), wave: 'sq25', amp: 0.4 }, { t: 0.12, dur: 0.1, f: nt(72), wave: 'sq25', amp: 0.4 },
    { t: 0.24, dur: 0.5, f: nt(76), wave: 'sq25', amp: 0.45, vib: [6, 0.01], d: 0.4, s: 0.5, r: 0.15 },
    { t: 0.24, dur: 0.5, f: nt(60), wave: 'tri', amp: 0.6, r: 0.15 }]) },
  // auréola: "aaah" de coral (acorde suave)
  'skin@halo': { dur: 1.3, peak: 0.4, draw: (b, sr) => chip(b, sr, [72, 76, 79].map((m) => ({ t: 0, dur: 0.9, f: nt(m), wave: 'tri' as Wave, amp: 0.4, vib: [5, 0.006], r: 0.3 })), 2500) },
  // mago: "plim" mágico descendo
  'skin@wizard': { dur: 1.0, peak: 0.45, draw: (b, sr) => { chip(b, sr, [{ t: 0, dur: 0.5, f: nt(96), f1: nt(72), steps: 10, wave: 'sq12', amp: 0.35, r: 0.1 }]); bell(b, sr, 0.5, 1760, 0.6); } },
};
Object.assign(SOUNDS, SKIN_SOUNDS);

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

// ------------------------------------------------------------ mais sons da lojinha

/** "hmm" de boca fechada: quase só a fundamental, com um tremidinho de voz */
function hum(b: Float32Array, sr: number, t0: number, dur: number, f0: number, f1: number, amp = 1) {
  const s0 = Math.floor(t0 * sr), rel = 0.16, n = Math.min(b.length - s0, Math.floor((dur + rel) * sr));
  const w = [1, 0.42, 0.2, 0.09, 0.04];
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, k = Math.min(1, t / dur);
    const f = f0 * Math.pow(f1 / f0, k) * (1 + 0.012 * Math.sin(2 * Math.PI * 5.2 * t) * Math.min(1, t / 0.15));
    ph += f / sr;
    let v = 0; for (let h = 0; h < w.length; h++) v += w[h] * Math.sin(2 * Math.PI * (h + 1) * ph);
    const env = Math.min(1, t / 0.07) * (t > dur ? Math.max(0, 1 - (t - dur) / rel) : 1) * (1 - 0.25 * k);
    b[s0 + i] += 0.5 * amp * v * env;
  }
}
/** gotinha: senoide que sobe rápido de tom, com um eco baixinho */
function drip(b: Float32Array, sr: number, t0: number, f: number, amp = 1) {
  for (const [dt, a] of [[0, 1], [0.07, 0.22]] as const) {
    const s0 = Math.floor((t0 + dt) * sr), n = Math.min(b.length - s0, Math.floor(0.09 * sr));
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += f * (1 + 1.8 * Math.min(1, t / 0.018)) / sr;
      b[s0 + i] += amp * a * Math.sin(2 * Math.PI * ph) * Math.min(1, i / (0.001 * sr)) * Math.exp(-t / 0.022);
    }
  }
}
/** tecla de máquina de escrever: estalo seco + batida da haste */
function key(b: Float32Array, sr: number, t0: number, pitch = 1, amp = 1) {
  click(b, sr, t0, 0.012, 0.9 * amp, 0.95);
  mode(b, sr, t0, 2300 * pitch, 0.008, 0.35 * amp);
  mode(b, sr, t0 + 0.004, 190 * pitch, 0.02, 0.55 * amp);
}
/** lâmina de xilofone: madeira dura afinada */
function xylo(b: Float32Array, sr: number, t0: number, f: number, amp = 1) {
  mode(b, sr, t0, f, 0.14, 0.75 * amp);
  mode(b, sr, t0, f * 3.93, 0.035, 0.22 * amp);
  mode(b, sr, t0, f * 9.1, 0.01, 0.08 * amp);
  click(b, sr, t0, 0.004, 0.25 * amp, 0.6);
}
/** peça de ferro: parciais inarmônicos curtinhos */
function clank(b: Float32Array, sr: number, t0: number, pitch = 1, amp = 1) {
  for (const [k, d, a] of [[1, 0.06, 0.5], [2.7, 0.04, 0.35], [5.2, 0.025, 0.22], [8.1, 0.012, 0.12]] as const) mode(b, sr, t0, 520 * pitch * k, d, a * amp);
  click(b, sr, t0, 0.006, 0.7 * amp, 0.9);
  mode(b, sr, t0, 130 * pitch, 0.03, 0.4 * amp);
}
/** apito de juiz: tom agudo com o "trrr" da bolinha */
function whistle(b: Float32Array, sr: number, t0: number, dur: number, amp = 1) {
  const s0 = Math.floor(t0 * sr), n = Math.min(b.length - s0, Math.floor((dur + 0.04) * sr));
  let ph = 0, y = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += 2750 * (1 + 0.01 * Math.sin(2 * Math.PI * 38 * t)) / sr;
    y += 0.3 * ((Math.random() * 2 - 1) - y);
    const trill = 0.65 + 0.35 * Math.sin(2 * Math.PI * 38 * t);
    const env = Math.min(1, t / 0.015) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.04) : 1);
    b[s0 + i] += amp * env * (0.6 * trill * Math.sin(2 * Math.PI * ph) + 0.08 * y);
  }
}
/** rugido: grave áspero tremendo + ruído escuro, que cresce e some */
function roar(b: Float32Array, sr: number, t0: number, dur: number, amp = 1) {
  chip(b, sr, [
    { t: t0, dur, f: nt(40), f1: nt(33), wave: 'sq50', amp: 0.5 * amp, vib: [27, 0.09], r: 0.15 },
    { t: t0, dur, f: nt(47), f1: nt(38), wave: 'sq25', amp: 0.25 * amp, vib: [31, 0.1], r: 0.15 },
    { t: t0, dur, f: 900, f1: 260, wave: 'noise', amp: 0.55 * amp, r: 0.2 },
  ], 1400);
}

Object.assign(SOUNDS, {
  // gotas
  'moveSelf@gota': { dur: 0.2, peak: 0.55, draw: (b, sr) => drip(b, sr, 0, 900) },
  'moveOpp@gota': { dur: 0.2, peak: 0.47, draw: (b, sr) => drip(b, sr, 0, 720) },
  'capture@gota': { dur: 0.26, peak: 0.62, draw: (b, sr) => { drip(b, sr, 0, 1150, 0.8); drip(b, sr, 0.045, 640); } },
  'castle@gota': { dur: 0.3, peak: 0.55, draw: (b, sr) => { drip(b, sr, 0, 760); drip(b, sr, 0.12, 980); } },
  'premove@gota': { dur: 0.14, peak: 0.28, draw: (b, sr) => drip(b, sr, 0, 1400, 0.6) },
  // máquina de escrever
  'moveSelf@maquina': { dur: 0.1, peak: 0.6, draw: (b, sr) => key(b, sr, 0, 1) },
  'moveOpp@maquina': { dur: 0.1, peak: 0.5, draw: (b, sr) => key(b, sr, 0, 0.88, 0.9) },
  'capture@maquina': { dur: 0.16, peak: 0.7, draw: (b, sr) => { key(b, sr, 0, 1.05); key(b, sr, 0.05, 0.85, 1.1); } },
  'castle@maquina': { dur: 0.75, peak: 0.6, draw: (b, sr) => { key(b, sr, 0, 1); key(b, sr, 0.08, 0.9); bell(b, sr, 0.16, 2637, 0.9); } },
  'premove@maquina': { dur: 0.06, peak: 0.3, draw: (b, sr) => key(b, sr, 0, 1.3, 0.6) },
  // xilofone
  'moveSelf@xilo': { dur: 0.5, peak: 0.5, draw: (b, sr) => xylo(b, sr, 0, nt(79)) },
  'moveOpp@xilo': { dur: 0.5, peak: 0.44, draw: (b, sr) => xylo(b, sr, 0, nt(74)) },
  'capture@xilo': { dur: 0.6, peak: 0.55, draw: (b, sr) => { xylo(b, sr, 0, nt(88), 0.8); xylo(b, sr, 0.06, nt(81)); } },
  'castle@xilo': { dur: 0.7, peak: 0.5, draw: (b, sr) => { xylo(b, sr, 0, nt(72)); xylo(b, sr, 0.09, nt(76)); xylo(b, sr, 0.18, nt(79)); } },
  'premove@xilo': { dur: 0.35, peak: 0.25, draw: (b, sr) => xylo(b, sr, 0, nt(93), 0.6) },
  // ferro
  'moveSelf@metal': { dur: 0.25, peak: 0.6, draw: (b, sr) => clank(b, sr, 0, 1) },
  'moveOpp@metal': { dur: 0.25, peak: 0.52, draw: (b, sr) => clank(b, sr, 0, 0.86, 0.9) },
  'capture@metal': { dur: 0.8, peak: 0.75, draw: (b, sr) => { clank(b, sr, 0, 1.1); clang(b, sr, 0.03, 640, 0.8); } },
  'castle@metal': { dur: 0.4, peak: 0.6, draw: (b, sr) => { clank(b, sr, 0, 1); clank(b, sr, 0.12, 0.9); } },
  'premove@metal': { dur: 0.14, peak: 0.3, draw: (b, sr) => clank(b, sr, 0, 1.5, 0.6) },
  // espacial
  'moveSelf@espaco': { dur: 0.14, peak: 0.42, draw: (b, sr) => chip(b, sr, [{ t: 0, dur: 0.06, f: nt(84), f1: nt(91), wave: 'tri', amp: 0.8, r: 0.04 }, { t: 0, dur: 0.06, f: nt(72), f1: nt(79), wave: 'sq12', amp: 0.2, r: 0.04 }]) },
  'moveOpp@espaco': { dur: 0.14, peak: 0.36, draw: (b, sr) => chip(b, sr, [{ t: 0, dur: 0.06, f: nt(86), f1: nt(79), wave: 'tri', amp: 0.8, r: 0.04 }, { t: 0, dur: 0.06, f: nt(74), f1: nt(67), wave: 'sq12', amp: 0.2, r: 0.04 }]) },
  'capture@espaco': { dur: 0.3, peak: 0.5, draw: (b, sr) => chip(b, sr, [
    { t: 0, dur: 0.16, f: 2600, f1: 260, wave: 'sq12', amp: 0.45, r: 0.05 },
    { t: 0.02, dur: 0.18, f: 1800, f1: 200, wave: 'noise', amp: 0.25, d: 0.1, r: 0.05 }], 5000) },
  'castle@espaco': { dur: 0.35, peak: 0.42, draw: (b, sr) => chip(b, sr, [{ t: 0, dur: 0.25, f: nt(76), wave: 'tri', amp: 0.7, vib: [18, 0.05], r: 0.08 }, { t: 0.1, dur: 0.15, f: nt(83), wave: 'sq12', amp: 0.2, r: 0.06 }]) },
  'premove@espaco': { dur: 0.08, peak: 0.24, draw: (b, sr) => chip(b, sr, [{ t: 0, dur: 0.035, f: nt(96), wave: 'tri', amp: 0.7, r: 0.02 }]) },

  // apito
  'check@apito': { dur: 0.45, peak: 0.45, draw: (b, sr) => { wood(b, sr, 0, 1, 0.7); whistle(b, sr, 0.03, 0.28); } },
  'mate@apito': { dur: 1.6, peak: 0.5, draw: (b, sr) => { wood(b, sr, 0, 1); whistle(b, sr, 0.04, 0.16); whistle(b, sr, 0.3, 0.16); whistle(b, sr, 0.56, 0.85); } },
  // laser
  'check@laser': { dur: 0.5, peak: 0.45, draw: (b, sr) => { wood(b, sr, 0, 1, 0.7); chip(b, sr, [0.03, 0.18].map((t) => ({ t, dur: 0.12, f: 2400, f1: 380, wave: 'sq12' as Wave, amp: 0.45, r: 0.03 })), 5000); } },
  'mate@laser': { dur: 1.7, peak: 0.6, draw: (b, sr) => { wood(b, sr, 0, 1); chip(b, sr, [
    { t: 0.04, dur: 0.7, f: nt(48), f1: nt(96), steps: 14, wave: 'sq25', amp: 0.35, vib: [24, 0.02] },
    { t: 0.76, dur: 0.5, f: 2400, f1: 60, wave: 'noise', amp: 0.6, d: 0.3, r: 0.15 },
    { t: 0.76, dur: 0.6, f: nt(52), f1: nt(28), wave: 'tri', amp: 0.8, d: 0.4, r: 0.15 }], 4500); } },
  // trovão
  'check@trovao': { dur: 0.8, peak: 0.75, draw: (b, sr) => { wood(b, sr, 0, 1, 0.6); click(b, sr, 0.02, 0.05, 1.2, 0.97); rumble(b, sr, 0.04, 0.7, 0.7); } },
  'mate@trovao': { dur: 2.4, peak: 0.85, draw: (b, sr) => { wood(b, sr, 0, 1); click(b, sr, 0.03, 0.08, 1.4, 0.97); click(b, sr, 0.12, 0.05, 0.9, 0.95); rumble(b, sr, 0.06, 2.2, 1.1); gong(b, sr, 0.1, 55, 0.7); } },
  // magia
  'check@magia': { dur: 0.9, peak: 0.5, draw: (b, sr) => { wood(b, sr, 0, 1, 0.6); [1568, 2093, 2637, 3136].forEach((f, i) => bell(b, sr, 0.03 + i * 0.05, f, 0.8)); chip(b, sr, [{ t: 0.03, dur: 0.4, f: nt(84), wave: 'tri', amp: 0.25, vib: [9, 0.02], r: 0.2 }]); } },
  'mate@magia': { dur: 2.2, peak: 0.6, draw: (b, sr) => { wood(b, sr, 0, 1);
    chip(b, sr, [{ t: 0.04, dur: 0.6, f: nt(60), f1: nt(96), steps: 12, wave: 'sq12', amp: 0.3 },
      ...[72, 76, 79, 84].map((m) => ({ t: 0.7, dur: 1.0, f: nt(m), wave: 'tri' as Wave, amp: 0.3, vib: [5, 0.008] as [number, number], r: 0.35 }))]);
    drum(b, sr, 0.68, 60, 1.1, 0.5); [4186, 3520, 3136, 2637, 2349, 2093].forEach((f, i) => bell(b, sr, 0.72 + i * 0.07, f, 0.7)); } },
  // dragão
  'check@dragao': { dur: 0.9, peak: 0.7, draw: (b, sr) => { wood(b, sr, 0, 1, 0.6); roar(b, sr, 0.03, 0.55, 1); } },
  'mate@dragao': { dur: 2.4, peak: 0.8, draw: (b, sr) => { wood(b, sr, 0, 1); roar(b, sr, 0.04, 1.1, 1.1); swoosh(b, sr, 0.9, 1.0, 0.8); rumble(b, sr, 0.95, 1.1, 0.5); gong(b, sr, 1.0, 82, 0.9); } },
} satisfies Record<string, { dur: number; peak: number; draw: Draw }>);
