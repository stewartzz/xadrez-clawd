// Sons do jogo, sintetizados aqui mesmo (nada para baixar, funciona offline).
// As peças soam como madeira; o resto é chiptune, como nos jogos 2D (ver synth.ts).
// Cada som é calculado uma vez e guardado.
import { getState } from '../store';
import { soundPack, checkPack } from '../data/shop';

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

/** O som das peças no pacote em uso (lojinha); sem pacote, a madeira de sempre. */
const pk = (name: string, pack = soundPack(getState())) => (pack && SOUNDS[`${name}@${pack}`] ? `${name}@${pack}` : name);

/** Prévia de um pacote de sons (na lojinha): lance, lance do adversário, captura e roque. */
export function previewPack(pack: string | undefined) {
  ['moveSelf', 'moveOpp', 'capture', 'castle'].forEach((n, i) => setTimeout(() => play(pk(n, pack)), i * 420));
}

/** Xeque e mate no pacote em uso (lojinha). Sem pacote: o xeque de sempre (e o mate igual). */
const ck = (name: 'check' | 'mate', pack = checkPack(getState())) =>
  pack && SOUNDS[`${name}@${pack}`] ? `${name}@${pack}` : 'check';
export function previewCheck(pack: string | undefined) {
  play(ck('check', pack));
  setTimeout(() => play(ck('mate', pack)), 1100);
}

/** Som da animação da roleta (se tiver). */
export function emoteSound(anim: string) { if (SOUNDS[`emo@${anim}`]) play(`emo@${anim}`); }
/** O som do efeito de vitória (sem efeito comprado: o do confete). */
export function fxSound(kind: string | undefined) { play(SOUNDS[`fx@${kind}`] ? `fx@${kind}` : 'fx@confete'); }
/** As skins mais caras têm som próprio. */
export const skinHasSound = (acc: string | undefined) => !!acc && !!SOUNDS[`skin@${acc}`];
export function skinSound(acc: string | undefined) { if (skinHasSound(acc)) play(`skin@${acc}`); }

export const sfx = {
  move: () => play(pk('moveSelf')),
  moveOpp: () => play(pk('moveOpp')),
  capture: () => play(pk('capture')),
  castle: () => play(pk('castle')),
  check: () => play(ck('check')),
  mate: () => play(ck('mate')),
  promote: () => play('promote'),
  premove: () => play(pk('premove')),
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
  coin: () => play('coin'),
};

/** Som do lance pelo SAN. `mine` = lance de quem está jogando neste aparelho (som mais seco). */
export function moveSound(san: string, mine = true) {
  if (san.includes('=')) return sfx.promote();
  if (san.includes('#')) return sfx.mate();
  if (san.includes('+')) return sfx.check();
  if (san.startsWith('O-O')) return sfx.castle();
  if (san.includes('x')) return sfx.capture();
  if (mine) sfx.move(); else sfx.moveOpp();
}

/** mensagem nova (baixinho durante a partida) */
export function dmSound(quiet = false) { play('dm', SOUNDS, 1, quiet ? 0.35 : 1); }
