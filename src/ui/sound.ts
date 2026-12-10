// Sons sintetizados (WebAudio): nada para baixar, funciona offline.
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

function knock(t: number, freq: number, dur: number, gain: number, type: OscillatorType = 'triangle') {
  const a = ac(); if (!a) return;
  const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, a.currentTime + t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.5, a.currentTime + t + dur);
  g.gain.setValueAtTime(0.0001, a.currentTime + t);
  g.gain.exponentialRampToValueAtTime(gain, a.currentTime + t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + t); o.stop(a.currentTime + t + dur + 0.02);
}

function noise(t: number, dur: number, gain: number, hp = 900) {
  const a = ac(); if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hp; f.Q.value = 0.9;
  const g = a.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + t);
}

export const sfx = {
  move() { noise(0, 0.07, 0.9, 1400); knock(0, 220, 0.06, 0.12); },
  capture() { noise(0, 0.11, 1.2, 900); knock(0, 160, 0.1, 0.18); noise(0.04, 0.06, 0.5, 2000); },
  check() { knock(0, 660, 0.12, 0.08, 'square'); knock(0.09, 880, 0.14, 0.07, 'square'); },
  castle() { noise(0, 0.06, 0.8, 1300); noise(0.09, 0.06, 0.8, 1100); },
  start() { [392, 523, 659].forEach((f, i) => knock(i * 0.08, f, 0.16, 0.06, 'square')); },
  win() { [523, 659, 784, 1046].forEach((f, i) => knock(i * 0.09, f, 0.22, 0.07, 'square')); },
  lose() { [440, 392, 330, 262].forEach((f, i) => knock(i * 0.12, f, 0.25, 0.06, 'square')); },
  draw() { [440, 440].forEach((f, i) => knock(i * 0.15, f, 0.2, 0.06, 'square')); },
  good() { knock(0, 784, 0.1, 0.06, 'square'); knock(0.07, 1046, 0.16, 0.06, 'square'); },
  bad() { knock(0, 220, 0.18, 0.08, 'sawtooth'); },
  blip() { knock(0, 1200, 0.03, 0.025, 'square'); },
  star() { knock(0, 988, 0.08, 0.06, 'square'); knock(0.05, 1318, 0.12, 0.05, 'square'); },
};

export function moveSound(san: string) {
  if (san.includes('#')) return sfx.check();
  if (san.includes('+')) return sfx.check();
  if (san.startsWith('O-O')) return sfx.castle();
  if (san.includes('x')) return sfx.capture();
  sfx.move();
}
