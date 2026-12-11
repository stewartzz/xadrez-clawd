// Sons do jogo, sintetizados aqui mesmo (nada para baixar, funciona offline).
// Peça na madeira = soma de "modos" (senoides que decaem rápido) + um estalo de ruído;
// sinos e marimba = parciais inarmônicas. Cada som é calculado uma vez e guardado.
import { getState } from '../store';

let ctx: AudioContext | null = null;
function ac(): AudioContext | null {
  if (!getState().settings.sound) return null;
  try {
    ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
}

type Draw = (b: Float32Array, sr: number) => void;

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

/** nota de marimba */
function marimba(b: Float32Array, sr: number, t0: number, f: number, amp = 1) {
  mode(b, sr, t0, f, 0.32, 0.55 * amp);
  mode(b, sr, t0, f * 3.93, 0.05, 0.22 * amp);
  mode(b, sr, t0, f * 9.2, 0.012, 0.08 * amp);
  click(b, sr, t0, 0.003, 0.15 * amp, 0.8);
}

/** sininho metálico (parciais de sino) */
function bell(b: Float32Array, sr: number, t0: number, f: number, amp = 1) {
  mode(b, sr, t0, f, 0.22, 0.32 * amp);
  mode(b, sr, t0, f * 2.76, 0.12, 0.16 * amp);
  mode(b, sr, t0, f * 5.4, 0.05, 0.08 * amp);
}

export const SOUNDS: Record<string, { dur: number; peak: number; draw: Draw }> = {
  moveSelf: { dur: 0.25, peak: 0.75, draw: (b, sr) => wood(b, sr, 0, 1) },
  moveOpp: { dur: 0.25, peak: 0.62, draw: (b, sr) => wood(b, sr, 0, 0.82, 0.9) },
  capture: { dur: 0.3, peak: 0.9, draw: (b, sr) => { wood(b, sr, 0, 1.6, 0.55); click(b, sr, 0, 0.012, 0.5, 0.9); wood(b, sr, 0.032, 0.95, 1); } },
  castle: { dur: 0.4, peak: 0.75, draw: (b, sr) => { wood(b, sr, 0, 1); wood(b, sr, 0.13, 0.9, 0.85); } },
  check: { dur: 0.6, peak: 0.8, draw: (b, sr) => { wood(b, sr, 0, 1); bell(b, sr, 0.025, 1480, 0.9); } },
  promote: { dur: 0.7, peak: 0.8, draw: (b, sr) => { wood(b, sr, 0, 1); [784, 988, 1319].forEach((f, i) => marimba(b, sr, 0.06 + i * 0.075, f, 0.55)); } },
  premove: { dur: 0.15, peak: 0.35, draw: (b, sr) => wood(b, sr, 0, 1.7, 0.6) },
  illegal: { dur: 0.35, peak: 0.6, draw: (b, sr) => { mode(b, sr, 0, 98, 0.07, 0.6); mode(b, sr, 0, 196, 0.03, 0.2); mode(b, sr, 0.1, 92, 0.08, 0.6); mode(b, sr, 0.1, 184, 0.03, 0.2); } },
  notify: { dur: 0.7, peak: 0.55, draw: (b, sr) => { marimba(b, sr, 0, 880, 0.8); marimba(b, sr, 0.11, 1175, 0.8); } },
  start: { dur: 0.9, peak: 0.6, draw: (b, sr) => { marimba(b, sr, 0, 523); marimba(b, sr, 0.12, 659); marimba(b, sr, 0.24, 784); } },
  end: { dur: 1.0, peak: 0.6, draw: (b, sr) => { marimba(b, sr, 0, 784); marimba(b, sr, 0.16, 523); marimba(b, sr, 0.16, 659, 0.5); } },
  win: { dur: 1.2, peak: 0.6, draw: (b, sr) => { [523, 659, 784].forEach((f, i) => marimba(b, sr, i * 0.1, f)); marimba(b, sr, 0.32, 1046); marimba(b, sr, 0.32, 784, 0.6); } },
  lose: { dur: 1.2, peak: 0.55, draw: (b, sr) => { [659, 587, 494].forEach((f, i) => marimba(b, sr, i * 0.16, f)); marimba(b, sr, 0.5, 392); marimba(b, sr, 0.5, 466, 0.5); } },
  draw: { dur: 1.0, peak: 0.55, draw: (b, sr) => { marimba(b, sr, 0, 587); marimba(b, sr, 0.18, 587); marimba(b, sr, 0.18, 440, 0.6); } },
  lowTime: { dur: 0.75, peak: 0.6, draw: (b, sr) => [0, 0.2, 0.4].forEach((t, i) => { mode(b, sr, t, i % 2 ? 1650 : 2100, 0.018, 0.6); click(b, sr, t, 0.004, 0.4, 0.9); }) },
  good: { dur: 0.6, peak: 0.5, draw: (b, sr) => { marimba(b, sr, 0, 784); marimba(b, sr, 0.08, 1046); } },
  bad: { dur: 0.35, peak: 0.45, draw: (b, sr) => { mode(b, sr, 0, 147, 0.09, 0.6); mode(b, sr, 0, 294, 0.04, 0.2); mode(b, sr, 0.12, 131, 0.1, 0.5); } },
  blip: { dur: 0.08, peak: 0.12, draw: (b, sr) => mode(b, sr, 0, 1600, 0.012, 1) },
  star: { dur: 0.6, peak: 0.45, draw: (b, sr) => { bell(b, sr, 0, 1319); bell(b, sr, 0.06, 1760); } },
};

/** Calcula as amostras de um som (normalizadas no pico do som). */
export function renderSound(name: string, sr: number): Float32Array {
  const s = SOUNDS[name];
  const d = new Float32Array(Math.ceil(s.dur * sr));
  s.draw(d, sr);
  let max = 0; for (let i = 0; i < d.length; i++) max = Math.max(max, Math.abs(d[i]));
  const k = max > 0 ? s.peak / max : 1;
  const fade = Math.min(d.length, Math.floor(0.01 * sr));
  for (let i = 0; i < d.length; i++) d[i] *= k * (i > d.length - fade ? (d.length - i) / fade : 1);
  return d;
}

const cache = new Map<string, AudioBuffer>();
function play(name: string) {
  const a = ac(); if (!a) return;
  let buf = cache.get(name);
  if (!buf) {
    const d = renderSound(name, a.sampleRate);
    buf = a.createBuffer(1, d.length, a.sampleRate);
    buf.getChannelData(0).set(d);
    cache.set(name, buf);
  }
  const vol = getState().settings.volume ?? 1;
  if (vol <= 0) return;
  const src = a.createBufferSource(); src.buffer = buf;
  const g = a.createGain(); g.gain.value = vol * vol; // curva quadrática: o meio do controle soa como "metade"
  src.connect(g).connect(a.destination); src.start();
}

export const sfx = {
  move: () => play('moveSelf'),
  moveOpp: () => play('moveOpp'),
  capture: () => play('capture'),
  castle: () => play('castle'),
  check: () => play('check'),
  promote: () => play('promote'),
  premove: () => play('premove'),
  illegal: () => play('illegal'),
  notify: () => play('notify'),
  start: () => play('start'),
  end: () => play('end'),
  win: () => play('win'),
  lose: () => play('lose'),
  draw: () => play('draw'),
  lowTime: () => play('lowTime'),
  good: () => play('good'),
  bad: () => play('bad'),
  blip: () => play('blip'),
  star: () => play('star'),
};

/** Som do lance pelo SAN. `mine` = lance de quem está jogando neste aparelho (som mais seco). */
export function moveSound(san: string, mine = true) {
  if (san.includes('=')) return sfx.promote();
  if (san.includes('+') || san.includes('#')) return sfx.check();
  if (san.startsWith('O-O')) return sfx.castle();
  if (san.includes('x')) return sfx.capture();
  if (mine) sfx.move(); else sfx.moveOpp();
}
