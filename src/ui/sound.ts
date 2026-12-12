// Sons do jogo, sintetizados aqui mesmo (nada para baixar, funciona offline).
// As peças soam como madeira; o resto é chiptune, como nos jogos 2D (ver synth.ts).
// Cada som é calculado uma vez e guardado.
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

export { SOUNDS, renderSound } from './synth';
import { renderSound, SOUNDS } from './synth';
import { VOICE_SET, voiceFor } from './voices';
import type { Mood } from './pixel';
import type { PersonaId } from '../tutor/persona';

const cache = new Map<string, AudioBuffer>();
function play(name: string, set = SOUNDS, rate = 1, gain = 1) {
  const a = ac(); if (!a) return;
  let buf = cache.get(name);
  if (!buf) {
    const d = renderSound(name, a.sampleRate, set);
    buf = a.createBuffer(1, d.length, a.sampleRate);
    buf.getChannelData(0).set(d);
    cache.set(name, buf);
  }
  const vol = (getState().settings.volume ?? 1) * gain;
  if (vol <= 0) return;
  const src = a.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
  const g = a.createGain(); g.gain.value = vol * vol; // curva quadrática: o meio do controle soa como "metade"
  src.connect(g).connect(a.destination); src.start();
}

const voiceOn = () => getState().settings.tutorVoice !== false;
let lastVoice = -Infinity;
/** O resmungo do tutor no começo da fala. Devolve false se a voz está desligada (aí toca o tique de sempre). */
export function tutorVoice(p: PersonaId, mood: Mood, force = false): boolean {
  const v = voiceOn() ? voiceFor(p, mood) : null;
  if (!v) return false;
  const now = performance.now();
  if (!force && now - lastVoice < 1500) return true; // falas em sequência: um resmungo só
  lastVoice = now;
  play(v, VOICE_SET, 0.97 + Math.random() * 0.06, getState().settings.tutorVolume ?? 1);
  return true;
}
/** Tique baixinho da digitação do balão (a cada 2 letras), no tom do tutor. */
export function typeTick(p: PersonaId) {
  if (voiceOn()) play(`tick:${p}`, VOICE_SET, 0.92 + Math.random() * 0.16, getState().settings.typeVolume ?? 1);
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
