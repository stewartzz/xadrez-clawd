/**
 * Cliente MQTT 3.1.1 mínimo sobre WebSocket (o suficiente para o modo online):
 * QoS 0/1, mensagens retidas, "última vontade", keepalive e reconexão automática.
 * Sem dependências: o app é estático (GitHub Pages / APK) e conversa direto com
 * um broker público; as mensagens retidas guardam o estado de cada sala.
 */

export interface MqttMessage { topic: string; payload: string; retain: boolean }
export type MqttStatus = 'connecting' | 'online' | 'offline' | 'closed';

export interface MqttOptions {
  url: string;
  clientId?: string;
  keepalive?: number; // segundos
  will?: { topic: string; payload: string; retain?: boolean; qos?: 0 | 1 };
  connectTimeout?: number; // ms
  onMessage?: (m: MqttMessage) => void;
  onStatus?: (s: MqttStatus, info?: string) => void;
}

/** bytes de um ArrayBuffer comum (o WebSocket não aceita SharedArrayBuffer) */
type Bytes = Uint8Array<ArrayBuffer>;

const te = new TextEncoder();
const td = new TextDecoder();

const u16 = (n: number) => new Uint8Array([(n >> 8) & 255, n & 255]);
function str(s: string): Bytes {
  const b = te.encode(s);
  const out = new Uint8Array(2 + b.length);
  out.set(u16(b.length));
  out.set(b, 2);
  return out;
}
function concat(parts: Bytes[]): Bytes {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
function remLen(n: number): Bytes {
  const out: number[] = [];
  do {
    let d = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) d |= 128;
    out.push(d);
  } while (n > 0);
  return new Uint8Array(out);
}
export function packet(header: number, body: Bytes[] = []): Bytes {
  const b = concat(body);
  return concat([new Uint8Array([header]), remLen(b.length), b]);
}

/** Lê pacotes MQTT de um fluxo de bytes (um frame do WebSocket pode trazer pedaços ou vários pacotes). */
export class PacketReader {
  private buf = new Uint8Array(0);
  push(chunk: Bytes): { type: number; flags: number; body: Bytes }[] {
    this.buf = this.buf.length ? concat([this.buf, chunk]) : chunk;
    const out: { type: number; flags: number; body: Bytes }[] = [];
    for (;;) {
      if (this.buf.length < 2) break;
      let mult = 1, len = 0, i = 1, ok = false;
      for (; i < 5 && i < this.buf.length; i++) {
        const d = this.buf[i];
        len += (d & 127) * mult;
        mult *= 128;
        if (!(d & 128)) { ok = true; i++; break; }
      }
      if (!ok) break; // tamanho incompleto
      if (this.buf.length < i + len) break; // corpo incompleto
      out.push({ type: this.buf[0] >> 4, flags: this.buf[0] & 15, body: this.buf.slice(i, i + len) });
      this.buf = this.buf.slice(i + len);
    }
    return out;
  }
}

const ALNUM = 'abcdefghijklmnopqrstuvwxyz0123456789';
export const randomId = (n: number, abc = ALNUM) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => abc[x % abc.length]).join('');
};

export class Mqtt {
  status: MqttStatus = 'connecting';
  private ws: WebSocket | null = null;
  private reader = new PacketReader();
  private nextId = 1;
  private subs = new Map<string, 0 | 1>();
  private pending = new Map<number, { pkt: Bytes; topic?: string; retain?: boolean }>(); // QoS 1 aguardando PUBACK
  private queue: Bytes[] = []; // publicações feitas offline (as retidas valem só a última por tópico)
  private queuedRetained = new Map<string, Bytes>();
  private pingTimer = 0;
  private reconnectTimer = 0;
  private connTimer = 0;
  private awaitingPong = false;
  private attempts = 0;
  private closed = false;
  private everOnline = false;
  private firstConnect: { resolve: () => void; reject: (e: Error) => void } | null = null;
  readonly ready: Promise<void>;
  private opts: Required<Pick<MqttOptions, 'keepalive' | 'connectTimeout'>> & MqttOptions;

  constructor(opts: MqttOptions) {
    this.opts = { keepalive: 30, connectTimeout: 8000, ...opts };
    this.ready = new Promise((resolve, reject) => { this.firstConnect = { resolve, reject }; });
    this.ready.catch(() => { /* quem quiser trata */ });
    addEventListener('online', this.wake);
    document.addEventListener('visibilitychange', this.wake);
    this.connect();
  }

  /** Troca quem recebe as mensagens e os avisos de conexão. */
  setHandlers(onStatus: MqttOptions['onStatus'], onMessage: MqttOptions['onMessage']) {
    this.opts.onStatus = onStatus;
    this.opts.onMessage = onMessage;
  }

  /** Tenta reconectar agora (botão "tentar de novo"). */
  retryNow() {
    if (this.closed || this.status !== 'offline') return;
    clearTimeout(this.reconnectTimer);
    this.connect();
  }

  /** Volta do segundo plano / da falta de rede: reconecta na hora em vez de esperar. */
  private wake = () => {
    if (this.closed || document.visibilityState === 'hidden') return;
    if (this.status === 'offline') { clearTimeout(this.reconnectTimer); this.connect(); }
    else if (this.status === 'online') this.ping(); // confere se a conexão ainda está viva
  };

  private setStatus(s: MqttStatus, info?: string) {
    if (this.status === s && !info) return;
    this.status = s;
    this.opts.onStatus?.(s, info);
  }

  private connect() {
    if (this.closed) return;
    this.setStatus('connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.opts.url, ['mqtt']);
    } catch (e) {
      this.fail(String(e));
      return;
    }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    this.reader = new PacketReader();
    this.connTimer = window.setTimeout(() => { if (this.ws === ws && this.status !== 'online') { try { ws.close(); } catch { /* */ } this.fail('tempo esgotado'); } }, this.opts.connectTimeout);
    ws.onopen = () => {
      const w = this.opts.will;
      const flags = 0x02 | (w ? 0x04 | ((w.qos ?? 0) << 3) | (w.retain ? 0x20 : 0) : 0);
      const clientId = this.opts.clientId ?? 'xc' + randomId(16);
      ws.send(packet(0x10, [str('MQTT'), new Uint8Array([4, flags]), u16(this.opts.keepalive), str(clientId), ...(w ? [str(w.topic), str(w.payload)] : [])]));
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      const data = ev.data instanceof ArrayBuffer ? new Uint8Array(ev.data) : te.encode(String(ev.data));
      for (const p of this.reader.push(data)) this.handle(p.type, p.flags, p.body);
    };
    ws.onclose = () => { if (this.ws === ws) this.fail('conexão fechada'); };
    ws.onerror = () => { /* onclose vem em seguida */ };
  }

  private fail(info: string) {
    clearTimeout(this.connTimer);
    clearInterval(this.pingTimer);
    this.awaitingPong = false;
    if (this.ws) { const w = this.ws; this.ws = null; w.onclose = null; w.onmessage = null; try { w.close(); } catch { /* */ } }
    if (this.closed) return;
    this.setStatus('offline', info);
    if (!this.everOnline && this.firstConnect) {
      // não conseguiu conectar na primeira tentativa: avisa quem está esperando (e continua tentando)
      this.firstConnect.reject(new Error(info));
      this.firstConnect = null;
    }
    this.attempts++;
    const delay = Math.min(15000, 800 * 2 ** Math.min(this.attempts, 5)) * (0.75 + Math.random() * 0.5);
    this.reconnectTimer = window.setTimeout(() => this.connect(), document.visibilityState === 'hidden' ? Math.max(delay, 5000) : delay);
  }

  private send(pkt: Bytes): boolean {
    if (!this.ws || this.status !== 'online' || this.ws.readyState !== WebSocket.OPEN) return false;
    try { this.ws.send(pkt); return true; } catch { return false; }
  }

  private ping() {
    if (this.awaitingPong) { this.fail('sem resposta do servidor'); return; }
    this.awaitingPong = true;
    this.send(packet(0xc0));
  }

  private handle(type: number, flags: number, body: Bytes) {
    switch (type) {
      case 2: { // CONNACK
        clearTimeout(this.connTimer);
        const rc = body[1];
        if (rc !== 0) { this.fail('recusado pelo servidor (' + rc + ')'); return; }
        this.status = 'online';
        this.everOnline = true;
        this.attempts = 0;
        this.awaitingPong = false;
        clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => this.ping(), (this.opts.keepalive * 1000) / 2);
        // refaz as inscrições e reenvia o que ficou pendente
        if (this.subs.size) {
          const id = this.id();
          this.send(packet(0x82, [u16(id), ...[...this.subs].flatMap(([f, q]) => [str(f), new Uint8Array([q])])]));
        }
        for (const [, p] of this.pending) this.send(p.pkt);
        for (const pkt of this.queue) this.send(pkt);
        for (const [, pkt] of this.queuedRetained) this.send(pkt);
        this.queue = [];
        this.queuedRetained.clear();
        this.opts.onStatus?.('online');
        this.firstConnect?.resolve();
        this.firstConnect = null;
        break;
      }
      case 3: { // PUBLISH
        const qos = (flags >> 1) & 3;
        const tl = (body[0] << 8) | body[1];
        const topic = td.decode(body.subarray(2, 2 + tl));
        let pos = 2 + tl;
        let id = 0;
        if (qos > 0) { id = (body[pos] << 8) | body[pos + 1]; pos += 2; }
        const payload = td.decode(body.subarray(pos));
        if (qos === 1) this.send(packet(0x40, [u16(id)]));
        else if (qos === 2) this.send(packet(0x50, [u16(id)])); // PUBREC
        try { this.opts.onMessage?.({ topic, payload, retain: !!(flags & 1) }); } catch (e) { console.error(e); }
        break;
      }
      case 4: { // PUBACK
        this.pending.delete((body[0] << 8) | body[1]);
        break;
      }
      case 6: { // PUBREL (QoS 2) → PUBCOMP
        this.send(packet(0x70, [body.subarray(0, 2)]));
        break;
      }
      case 13: // PINGRESP
        this.awaitingPong = false;
        break;
      default: // SUBACK, UNSUBACK...
        break;
    }
  }

  private id() {
    const id = this.nextId;
    this.nextId = this.nextId >= 65535 ? 1 : this.nextId + 1;
    return id;
  }

  subscribe(filter: string, qos: 0 | 1 = 1) {
    this.subs.set(filter, qos);
    this.send(packet(0x82, [u16(this.id()), str(filter), new Uint8Array([qos])]));
  }

  unsubscribe(filter: string) {
    if (!this.subs.delete(filter)) return;
    this.send(packet(0xa2, [u16(this.id()), str(filter)]));
  }

  /** Publica. Retidas com payload vazio apagam a mensagem guardada no servidor. */
  publish(topic: string, payload: string, opts: { retain?: boolean; qos?: 0 | 1 } = {}) {
    const qos = opts.qos ?? 0;
    const retain = !!opts.retain;
    const id = qos ? this.id() : 0;
    const pkt = packet(0x30 | (qos << 1) | (retain ? 1 : 0), [str(topic), ...(qos ? [u16(id)] : []), te.encode(payload)]);
    if (qos) {
      // uma publicação retida nova substitui a anterior do mesmo tópico que ainda não foi confirmada
      if (retain) for (const [k, p] of this.pending) if (p.topic === topic && p.retain) this.pending.delete(k);
      this.pending.set(id, { pkt: dupFlag(pkt), topic, retain });
    }
    if (this.send(pkt)) return;
    if (qos) return; // vai no reenvio dos pendentes
    if (retain) this.queuedRetained.set(topic, pkt);
    else if (this.queue.length < 20) this.queue.push(pkt);
  }

  /** Encerra de vez (com DISCONNECT, para o servidor não disparar a "última vontade"). */
  close(opts: { graceful?: boolean } = {}) {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.reconnectTimer);
    clearTimeout(this.connTimer);
    clearInterval(this.pingTimer);
    removeEventListener('online', this.wake);
    document.removeEventListener('visibilitychange', this.wake);
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = null; ws.onmessage = null;
      try {
        if (opts.graceful !== false && ws.readyState === WebSocket.OPEN) ws.send(packet(0xe0));
        // dá um instante para as últimas publicações saírem antes de fechar
        setTimeout(() => { try { ws.close(); } catch { /* */ } }, 300);
      } catch { /* */ }
    }
    this.setStatus('closed');
  }
}

/** Marca o bit DUP (para reenvios de QoS 1). */
function dupFlag(pkt: Bytes): Bytes {
  const c = pkt.slice();
  c[0] |= 0x08;
  return c;
}
