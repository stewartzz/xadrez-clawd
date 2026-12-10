// Gera public/puzzles.json a partir do banco aberto de puzzles do Lichess (CC0).
// Lê o CSV (descomprimido) da entrada padrão:
//   curl -sL https://database.lichess.org/lichess_db_puzzle.csv.zst | zstdcat | node scripts/lichess-puzzles.mjs public/puzzles.json
// Seleção: puzzles populares e bem jogados, distribuídos por faixa de rating (400–2900)
// e com cota mínima para cada tema do menu, para o treino por tema ter variedade.
import { createInterface } from 'node:readline';
import { writeFileSync } from 'node:fs';

const OUT = process.argv[2] || 'public/puzzles.json';
const PER_BUCKET = +(process.env.PER_BUCKET || 110); // por faixa de 50 pontos
const PER_THEME = +(process.env.PER_THEME || 160);   // por tema do menu (espalhado por rating)
const MIN_PLAYS = +(process.env.MIN_PLAYS || 250);
const MIN_POP = +(process.env.MIN_POP || 82);
const MAX_RD = +(process.env.MAX_RD || 95);

const MENU = ['mateIn1', 'hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'mateIn2', 'backRankMate', 'doubleCheck', 'attackingF2F7',
  'deflection', 'attraction', 'capturingDefender', 'trappedPiece', 'sacrifice', 'promotion', 'smotheredMate', 'mateIn3', 'intermezzo', 'quietMove',
  'xRayAttack', 'zugzwang', 'defensiveMove', 'endgame', 'pawnEndgame', 'rookEndgame', 'opening', 'mateIn4', 'anastasiaMate', 'arabianMate', 'bodenMate',
  'doubleBishopMate', 'hookMate', 'dovetailMate', 'clearance', 'interference', 'advancedPawn', 'kingsideAttack', 'queensideAttack', 'exposedKing',
  'knightEndgame', 'bishopEndgame', 'queenEndgame', 'equality', 'crushing', 'short', 'long', 'oneMove', 'master', 'middlegame'];
const KEEP = new Set(MENU);

const lo = 400, hi = 2900, W = 50;
const buckets = new Map(); // faixa → puzzles (reservoir)
const themeBuckets = new Map(); // tema → faixa(200) → puzzles
let seen = 0, kept = 0;
let rng = 12345;
const rand = () => ((rng = (rng * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

function reservoir(arr, item, cap, n) {
  if (arr.length < cap) arr.push(item);
  else { const j = Math.floor(rand() * n); if (j < cap) arr[j] = item; }
}
const counts = new Map();
const tcounts = new Map();

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of rl) {
  if (!line || line.startsWith('PuzzleId')) continue;
  seen++;
  // PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags
  const f = line.split(',');
  if (f.length < 8) continue;
  const [id, fen, moves, ratingS, rdS, popS, playsS, themesS] = f;
  const rating = +ratingS, rd = +rdS, pop = +popS, plays = +playsS;
  if (!(rating >= lo && rating < hi) || rd > MAX_RD || pop < MIN_POP || plays < MIN_PLAYS) continue;
  const mv = moves.split(' ');
  if (mv.length < 2 || mv.length > 12) continue;
  const themes = themesS.split(' ').filter((t) => KEEP.has(t));
  const item = [id, fen, moves, rating, themes.join(' ')];
  const b = Math.floor((rating - lo) / W);
  const n = (counts.get(b) || 0) + 1; counts.set(b, n);
  if (!buckets.has(b)) buckets.set(b, []);
  reservoir(buckets.get(b), item, PER_BUCKET, n);
  for (const t of themes) {
    if (!MENU.slice(0, 27).includes(t)) continue;
    const tb = Math.floor((rating - lo) / 200);
    const key = t + ':' + tb;
    const tn = (tcounts.get(key) || 0) + 1; tcounts.set(key, tn);
    if (!themeBuckets.has(key)) themeBuckets.set(key, []);
    reservoir(themeBuckets.get(key), item, Math.ceil(PER_THEME / 12), tn);
  }
  kept++;
  if (seen % 500000 === 0) process.stderr.write(`  ${seen} lidos, ${kept} elegíveis\n`);
}

const byId = new Map();
for (const arr of buckets.values()) for (const it of arr) byId.set(it[0], it);
for (const arr of themeBuckets.values()) for (const it of arr) byId.set(it[0], it);
const all = [...byId.values()].sort((a, b) => a[3] - b[3]);
writeFileSync(OUT, JSON.stringify(all));
const kb = Math.round(JSON.stringify(all).length / 1024);
process.stderr.write(`${seen} puzzles lidos, ${kept} elegíveis, ${all.length} selecionados (${kb} KB) → ${OUT}\n`);
if (all.length < 500) { process.stderr.write('poucos puzzles: algo deu errado\n'); process.exit(1); }
