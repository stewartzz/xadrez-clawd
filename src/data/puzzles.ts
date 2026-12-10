// Banco de puzzles: puzzles.json (seleção do banco aberto do Lichess, gerada no build)
// e puzzles-mined.json (gerados pelo nosso script com o Stockfish). Formato compacto:
// [id, fen, "lances uci", rating, "temas"]  — o 1º lance é o do adversário.
export interface Puzzle { id: string; fen: string; moves: string[]; rating: number; themes: string[] }

let cache: Promise<Puzzle[]> | null = null;

function norm(x: any): Puzzle | null {
  if (Array.isArray(x)) return { id: String(x[0]), fen: x[1], moves: String(x[2]).split(' '), rating: +x[3], themes: String(x[4] || '').split(' ').filter(Boolean) };
  if (x && x.fen) return { id: String(x.id), fen: x.fen, moves: Array.isArray(x.moves) ? x.moves : String(x.moves).split(' '), rating: +x.rating, themes: Array.isArray(x.themes) ? x.themes : String(x.themes || '').split(' ').filter(Boolean) };
  return null;
}

async function get(url: string): Promise<Puzzle[]> {
  try {
    const r = await fetch(new URL(url, document.baseURI).href);
    if (!r.ok) return [];
    const j = await r.json();
    return (Array.isArray(j) ? j : []).map(norm).filter(Boolean) as Puzzle[];
  } catch { return []; }
}

export function loadPuzzles(): Promise<Puzzle[]> {
  cache ??= Promise.all([get('puzzles.json'), get('puzzles-mined.json')]).then(([a, b]) => {
    const seen = new Set<string>();
    return [...a, ...b].filter((p) => p.moves.length >= 2 && !seen.has(p.id) && seen.add(p.id));
  });
  return cache;
}

/** Escolhe um puzzle perto do rating, evitando os já vistos. */
export function pickPuzzle(all: Puzzle[], rating: number, opts: { theme?: string; exclude?: Set<string> } = {}): Puzzle | null {
  let pool = opts.theme ? all.filter((p) => p.themes.includes(opts.theme!)) : all;
  if (!pool.length) return null;
  const fresh = pool.filter((p) => !opts.exclude?.has(p.id));
  if (fresh.length) pool = fresh;
  for (const w of [75, 150, 250, 400, 700, 5000]) {
    const near = pool.filter((p) => Math.abs(p.rating - rating) <= w);
    if (near.length) return near[Math.floor(Math.random() * near.length)];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}
