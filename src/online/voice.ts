// Chat de voz da partida online: áudio direto entre os dois aparelhos (WebRTC).
// A "sinalização" (oferta, resposta e caminhos de rede) passa pelo mesmo canal MQTT da sala.
// Cada um liga a voz por conta própria (o navegador pede o microfone); a conversa começa
// quando os dois estão com a voz ligada.
import type { Room } from './room';

export type VoiceStatus = 'off' | 'mic' | 'waiting' | 'connecting' | 'on' | 'failed' | 'denied' | 'unsupported';
export interface VoiceState {
  status: VoiceStatus;
  muted: boolean;
  oppJoined: boolean;
  oppMuted: boolean;
  oppSpeaking: boolean;
  meSpeaking: boolean;
  volume: number;
}

const ICE: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

type Sig =
  | { t: 'join'; muted: boolean }
  | { t: 'here'; muted: boolean }
  | { t: 'bye' }
  | { t: 'mute'; on: boolean }
  | { t: 'offer'; sid: string; sdp: string }
  | { t: 'answer'; sid: string; sdp: string }
  | { t: 'ice'; sid: string; c: RTCIceCandidateInit };

export const voiceSupported = () => typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

export class Voice {
  private room: Room;
  private onChange: (s: VoiceState) => void;
  private st: VoiceState;
  private pc: RTCPeerConnection | null = null;
  private sid = '';
  private mic: MediaStream | null = null;
  private audio: HTMLAudioElement | null = null;
  private ice: RTCIceCandidateInit[] = [];
  private unsub: () => void;
  private ac: AudioContext | null = null;
  private meters: { an: AnalyserNode; who: 'me' | 'opp' }[] = [];
  private meterTimer = 0;
  private retryTimer = 0;
  private retries = 0;

  private subs = new Set<(s: VoiceState) => void>();

  constructor(room: Room, volume: number) {
    this.room = room;
    this.onChange = (st) => this.subs.forEach((f) => f(st));
    this.st = { status: voiceSupported() ? 'off' : 'unsupported', muted: false, oppJoined: false, oppMuted: false, oppSpeaking: false, meSpeaking: false, volume };
    this.unsub = room.onRtc((_from, d) => void this.signal(d as Sig));
  }

  get state() { return this.st; }
  listen(f: (s: VoiceState) => void): () => void { this.subs.add(f); f(this.st); return () => { this.subs.delete(f); }; }
  private set(p: Partial<VoiceState>) { this.st = { ...this.st, ...p }; this.onChange(this.st); }
  private get caller() { const p = this.room.voicePeers(); return !!p && p.me < p.opp; }
  private get on() { return this.mic != null; }

  /** Liga a voz: pede o microfone e avisa o adversário. */
  async join() {
    if (this.on || this.st.status === 'mic' || !voiceSupported()) return;
    this.set({ status: 'mic' });
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      this.set({ status: 'denied' });
      return;
    }
    this.mic.getAudioTracks().forEach((t) => (t.enabled = !this.st.muted));
    try { this.ac = new AudioContext(); this.meter(this.mic, 'me'); } catch { /* sem medidor */ }
    // o elemento de áudio nasce no clique (o navegador libera o som)
    this.audio = new Audio();
    this.audio.autoplay = true;
    this.audio.volume = this.st.volume;
    this.set({ status: this.st.oppJoined ? 'connecting' : 'waiting' });
    this.room.sendRtc({ t: 'join', muted: this.st.muted });
    this.meterTimer = window.setInterval(() => this.levels(), 150);
  }

  /** Desliga a voz (o adversário fica sabendo). */
  leave() {
    if (!this.on) return;
    this.room.sendRtc({ t: 'bye' });
    this.teardown();
    this.set({ status: 'off', meSpeaking: false, oppSpeaking: false });
  }

  setMuted(m: boolean) {
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = !m));
    this.set({ muted: m });
    if (this.on) this.room.sendRtc({ t: 'mute', on: m });
  }

  setVolume(v: number) {
    if (this.audio) this.audio.volume = Math.max(0, Math.min(1, v));
    this.set({ volume: v });
  }

  dispose() {
    if (this.on) this.room.sendRtc({ t: 'bye' });
    this.teardown();
    this.unsub();
  }

  // ------------------------------------------------ conexão

  private teardown() {
    this.closePc();
    this.mic?.getTracks().forEach((t) => t.stop());
    this.mic = null;
    if (this.audio) { this.audio.srcObject = null; this.audio = null; }
    clearInterval(this.meterTimer);
    this.meters = [];
    void this.ac?.close().catch(() => {});
    this.ac = null;
  }

  private closePc() {
    clearTimeout(this.retryTimer);
    if (this.pc) { this.pc.onicecandidate = null; this.pc.ontrack = null; this.pc.onconnectionstatechange = null; this.pc.close(); }
    this.pc = null;
    this.ice = [];
    this.meters = this.meters.filter((m) => m.who === 'me');
  }

  private newPc(sid: string) {
    this.closePc();
    this.sid = sid;
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.pc = pc;
    this.mic?.getTracks().forEach((t) => pc.addTrack(t, this.mic!));
    pc.onicecandidate = (e) => { if (e.candidate && this.pc === pc) this.room.sendRtc({ t: 'ice', sid, c: e.candidate.toJSON() }); };
    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      if (this.audio) { this.audio.srcObject = stream; this.audio.volume = this.st.volume; void this.audio.play().catch(() => {}); }
      this.meter(stream, 'opp');
    };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      const s = pc.connectionState;
      if (s === 'connected') { this.retries = 0; this.set({ status: 'on' }); }
      else if (s === 'failed') {
        // tenta de novo uma vez; se falhar, a rede de um dos dois não deixa (precisaria de um servidor TURN)
        if (this.retries++ < 1 && this.caller && this.st.oppJoined) { this.set({ status: 'connecting' }); this.retryTimer = window.setTimeout(() => void this.start(), 1500); }
        else this.set({ status: 'failed', oppSpeaking: false });
      } else if (s === 'disconnected') this.set({ status: 'connecting', oppSpeaking: false });
    };
    return pc;
  }

  /** Os dois estão com a voz ligada: quem tem o menor id faz a oferta. */
  private async start() {
    if (!this.on) return;
    this.set({ status: 'connecting' });
    if (!this.caller) { this.newPc(''); return; }
    const sid = Math.random().toString(36).slice(2, 10);
    const pc = this.newPc(sid);
    try {
      await pc.setLocalDescription(await pc.createOffer());
      if (this.pc === pc) this.room.sendRtc({ t: 'offer', sid, sdp: pc.localDescription!.sdp });
    } catch { this.set({ status: 'failed' }); }
  }

  private async signal(d: Sig) {
    if (!d || typeof d !== 'object') return;
    switch (d.t) {
      case 'join':
        this.set({ oppJoined: true, oppMuted: !!d.muted });
        if (this.on) { this.room.sendRtc({ t: 'here', muted: this.st.muted }); this.retries = 0; void this.start(); }
        return;
      case 'here':
        this.set({ oppJoined: true, oppMuted: !!d.muted });
        if (this.on && !this.pc) void this.start();
        return;
      case 'bye':
        this.closePc();
        this.set({ oppJoined: false, oppSpeaking: false, oppMuted: false, ...(this.on ? { status: 'waiting' as const } : {}) });
        return;
      case 'mute':
        this.set({ oppMuted: !!d.on, ...(d.on ? { oppSpeaking: false } : {}) });
        return;
      case 'offer': {
        if (!this.on || this.caller || typeof d.sdp !== 'string') return;
        this.set({ oppJoined: true });
        const pc = this.pc && this.sid === '' ? this.pc : this.newPc(d.sid);
        this.sid = d.sid;
        pc.onicecandidate = (e) => { if (e.candidate && this.pc === pc) this.room.sendRtc({ t: 'ice', sid: d.sid, c: e.candidate.toJSON() }); };
        try {
          await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
          await this.flushIce();
          await pc.setLocalDescription(await pc.createAnswer());
          if (this.pc === pc) this.room.sendRtc({ t: 'answer', sid: d.sid, sdp: pc.localDescription!.sdp });
        } catch { this.set({ status: 'failed' }); }
        return;
      }
      case 'answer':
        if (!this.pc || d.sid !== this.sid || this.pc.signalingState !== 'have-local-offer') return;
        try { await this.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); await this.flushIce(); } catch { this.set({ status: 'failed' }); }
        return;
      case 'ice':
        if (!d.c || (this.sid && d.sid !== this.sid)) return;
        if (this.pc?.remoteDescription && d.sid === this.sid) { try { await this.pc.addIceCandidate(d.c); } catch { /* caminho inválido */ } }
        else if (this.ice.length < 60) this.ice.push(d.c);
        return;
    }
  }

  private async flushIce() {
    const pc = this.pc;
    if (!pc) return;
    const list = this.ice; this.ice = [];
    for (const c of list) { try { await pc.addIceCandidate(c); } catch { /* */ } }
  }

  // ------------------------------------------------ quem está falando

  private meter(stream: MediaStream, who: 'me' | 'opp') {
    if (!this.ac) return;
    try {
      const src = this.ac.createMediaStreamSource(stream);
      const an = this.ac.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      this.meters = [...this.meters.filter((m) => m.who !== who), { an, who }];
    } catch { /* */ }
  }

  private levels() {
    if (this.ac?.state === 'suspended') void this.ac.resume().catch(() => {});
    const buf = new Uint8Array(512);
    let me = false, opp = false;
    for (const m of this.meters) {
      m.an.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
      const loud = Math.sqrt(sum / buf.length) > 0.04;
      if (m.who === 'me') me = loud && !this.st.muted; else opp = loud;
    }
    if (me !== this.st.meSpeaking || opp !== this.st.oppSpeaking) this.set({ meSpeaking: me, oppSpeaking: opp });
  }
}
