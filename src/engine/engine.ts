// Stockfish 18 (WASM, lite, single-thread) num Web Worker, com fila de buscas.
// Pontuações vêm sempre do ponto de vista de QUEM JOGA na posição analisada.

export interface PvLine { multipv: number; depth: number; cp: number | null; mate: number | null; pv: string[] }
export interface SearchResult { fen: string; best: string | null; lines: PvLine[]; depth: number; cancelled?: boolean }
export interface SearchOpts {
  depth?: number;
  movetime?: number;
  nodes?: number;
  multipv?: number;
  /** limita a força (UCI_LimitStrength + UCI_Elo; 1320..3190) */
  elo?: number;
  skill?: number;
  onInfo?: (lines: PvLine[], depth: number) => void;
}

interface Job { fen: string; opts: SearchOpts; resolve: (r: SearchResult) => void; reject: (e: Error) => void; lines: Map<number, PvLine>; depth: number; cancelled?: boolean; tag?: string }

const engineUrl = () => new URL('engine/stockfish-18-lite-single.js', document.baseURI).href;

export class Engine {
  private w: Worker | null = null;
  private ready: Promise<void> | null = null;
  private queue: Job[] = [];
  private cur: Job | null = null;
  private opts: Record<string, string> = {};
  private listeners: ((l: string) => void)[] = [];
  failed = false;

  constructor(private name = 'engine', private hashMb = 16) {}

  private start(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise<void>((resolve, reject) => {
      try {
        this.w = new Worker(engineUrl());
      } catch (e) { this.failed = true; reject(e as Error); return; }
      this.w.onmessage = (e: MessageEvent) => this.onLine(String(e.data));
      this.w.onerror = (e) => { console.error(this.name, e); this.failed = true; reject(new Error('engine falhou')); };
      const wait = (l: string) => {
        if (l === 'uciok') {
          this.post(`setoption name Hash value ${this.hashMb}`);
          this.post('isready');
        } else if (l === 'readyok') {
          this.listeners = this.listeners.filter((x) => x !== wait);
          resolve();
        }
      };
      this.listeners.push(wait);
      this.post('uci');
    });
    return this.ready;
  }

  private post(cmd: string) { this.w?.postMessage(cmd); }

  private setOpt(name: string, value: string | number | boolean) {
    const v = String(value);
    if (this.opts[name] === v) return;
    this.opts[name] = v;
    this.post(`setoption name ${name} value ${v}`);
  }

  private onLine(line: string) {
    for (const l of this.listeners.slice()) l(line);
    const job = this.cur;
    if (!job) return;
    if (line.startsWith('info') && line.includes(' pv ')) {
      if (line.includes('lowerbound') || line.includes('upperbound')) return;
      const depth = num(line, ' depth ');
      const mpv = num(line, ' multipv ') || 1;
      const cp = line.match(/score cp (-?\d+)/);
      const mate = line.match(/score mate (-?\d+)/);
      const pv = line.split(' pv ')[1].trim().split(/\s+/);
      job.lines.set(mpv, { multipv: mpv, depth, cp: cp ? +cp[1] : null, mate: mate ? +mate[1] : null, pv });
      if (mpv === 1) job.depth = depth;
      job.opts.onInfo?.(sortedLines(job.lines), job.depth);
    } else if (line.startsWith('info') && /score mate 0\b/.test(line)) {
      job.lines.set(1, { multipv: 1, depth: 0, cp: null, mate: 0, pv: [] });
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1];
      this.cur = null;
      job.resolve({ fen: job.fen, best: best && best !== '(none)' ? best : null, lines: sortedLines(job.lines), depth: job.depth, cancelled: job.cancelled });
      this.next();
    }
  }

  private next() {
    if (this.cur || !this.queue.length) return;
    const job = this.queue.shift()!;
    this.cur = job;
    const o = job.opts;
    this.setOpt('MultiPV', o.multipv ?? 1);
    if (o.elo) {
      this.setOpt('UCI_LimitStrength', true);
      this.setOpt('UCI_Elo', Math.max(1320, Math.min(3190, Math.round(o.elo))));
    } else this.setOpt('UCI_LimitStrength', false);
    this.setOpt('Skill Level', o.skill ?? 20);
    this.post(`position fen ${job.fen}`);
    const go = o.depth ? `go depth ${o.depth}` : o.nodes ? `go nodes ${o.nodes}` : `go movetime ${o.movetime ?? 1000}`;
    this.post(o.depth && o.movetime ? `go depth ${o.depth} movetime ${o.movetime}` : go);
  }

  async search(fen: string, opts: SearchOpts = {}, tag?: string): Promise<SearchResult> {
    await this.start();
    return new Promise<SearchResult>((resolve, reject) => {
      this.queue.push({ fen, opts, resolve, reject, lines: new Map(), depth: 0, tag });
      this.next();
    });
  }

  /** Cancela as buscas na fila (com a etiqueta, se dada) e para a atual. */
  cancel(tag?: string) {
    const keep: Job[] = [];
    for (const j of this.queue) {
      if (!tag || j.tag === tag) j.resolve({ fen: j.fen, best: null, lines: [], depth: 0, cancelled: true });
      else keep.push(j);
    }
    this.queue = keep;
    if (this.cur && (!tag || this.cur.tag === tag)) { this.cur.cancelled = true; this.post('stop'); }
  }

  newGame() { if (this.w) this.post('ucinewgame'); }

  busy() { return !!this.cur || this.queue.length > 0; }

  terminate() { this.cancel(); this.w?.terminate(); this.w = null; this.ready = null; this.opts = {}; }
}

function num(line: string, key: string) {
  const i = line.indexOf(key);
  if (i < 0) return 0;
  return parseInt(line.slice(i + key.length), 10) || 0;
}
function sortedLines(m: Map<number, PvLine>) { return [...m.values()].sort((a, b) => a.multipv - b.multipv); }

/** Número único para comparar linhas (mate vira valor enorme). Ponto de vista de quem joga. */
export function lineScore(l: Pick<PvLine, 'cp' | 'mate'> | undefined | null): number {
  if (!l) return 0;
  if (l.mate != null) return l.mate > 0 ? 100000 - l.mate * 100 : l.mate < 0 ? -100000 - l.mate * 100 : -100000;
  return l.cp ?? 0;
}

/** Chance de vitória (0..100) a partir de centipeões, fórmula do Lichess. */
export function winPct(score: number): number {
  const cp = Math.max(-1500, Math.min(1500, score));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Texto da avaliação do ponto de vista das brancas: "+1.3", "-0.4", "M3", "-M2" */
export function evalText(cpWhite: number | null, mateWhite: number | null): string {
  if (mateWhite != null) return mateWhite === 0 ? '#' : (mateWhite > 0 ? 'M' : '-M') + Math.abs(mateWhite);
  const v = (cpWhite ?? 0) / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}

let shared: { bot?: Engine; tutor?: Engine } = {};
/** Motor que joga pelos bots. */
export const botEngine = () => (shared.bot ??= new Engine('bot', 16));
/** Motor do tutor (análise, dicas, revisão). */
export const tutorEngine = () => (shared.tutor ??= new Engine('tutor', 32));
