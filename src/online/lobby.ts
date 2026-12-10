import { Mqtt } from './mqtt';
import { PREFIX, brokers, parseLobby, type LobbyEntry } from './room';

/** Uma sala da lista pública só aparece se o anfitrião deu sinal de vida há pouco. */
export const LOBBY_FRESH_MS = 150_000;

/**
 * Acompanha as "Partidas abertas": escuta a lista em todos os brokers
 * (cada sala está num deles, conforme o código).
 */
export class LobbyWatch {
  private conns: Mqtt[] = [];
  private entries = new Map<string, LobbyEntry>();
  private online = new Set<number>();

  constructor(private onChange: (list: LobbyEntry[], online: number) => void) {
    brokers().forEach((b, i) => {
      const mq = new Mqtt({
        url: b.url,
        keepalive: 45,
        onStatus: (s) => {
          if (s === 'online') this.online.add(i); else this.online.delete(i);
          this.emit();
        },
        onMessage: (m) => {
          const code = m.topic.slice(`${PREFIX}/lobby/`.length);
          const e = m.payload ? parseLobby(m.payload) : null;
          if (!e || e.code !== code) this.entries.delete(code);
          else this.entries.set(code, e);
          this.emit();
        },
      });
      mq.subscribe(`${PREFIX}/lobby/+`, 0);
      this.conns.push(mq);
    });
  }

  list(): LobbyEntry[] {
    const now = Date.now();
    return [...this.entries.values()].filter((e) => now - e.t < LOBBY_FRESH_MS && e.t - now < 60_000).sort((a, b) => b.t - a.t);
  }

  private emit() { this.onChange(this.list(), this.online.size); }

  close() { for (const c of this.conns) c.close(); this.conns = []; }
}
