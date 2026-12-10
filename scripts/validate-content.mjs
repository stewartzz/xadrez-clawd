// Valida as aulas e as aberturas: FENs, alcance das estrelas, soluções dos exercícios
// (com o Stockfish), objetivos das posições de treino e legalidade das linhas.
// Uso: node scripts/validate-content.mjs   (precisa do bundle gerado em .content/)
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { Chess } = require('chess.js');
const { createEngine } = require('./sf-node.cjs');

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, '.content');
mkdirSync(out, { recursive: true });
execSync(`npx rolldown src/data/lessons.ts src/data/openings.ts --format esm --platform node -d ${out}`, { cwd: root, stdio: 'pipe' });
const { CHAPTERS } = await import(pathToFileURL(path.join(out, 'lessons.js')).href);
const { OPENINGS } = await import(pathToFileURL(path.join(out, 'openings.js')).href);

let errors = 0, warns = 0;
const err = (where, msg) => { errors++; console.log(`  ✗ ${where}: ${msg}`); };
const warn = (where, msg) => { warns++; console.log(`  ! ${where}: ${msg}`); };

function loose(fen) { const c = new Chess(); c.load(fen, { skipValidation: true }); return c; }
function withTurn(fen, t) { const p = fen.split(' '); p[1] = t; p[3] = '-'; return p.join(' '); }
function playUci(c, u) { try { return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; } }
const score = (l) => (l.mate != null ? (l.mate > 0 ? 100000 - l.mate : -100000 - l.mate) : l.cp);

function par(fen, stars, capture) {
  const goal = (f, mask) => (capture ? !/[pnbrqk]/.test(f.split(' ')[0]) : mask === 0);
  const start = { fen: withTurn(fen, 'w'), mask: (1 << stars.length) - 1 };
  const seen = new Set([start.fen.split(' ')[0] + ':' + start.mask]);
  let fr = [start];
  for (let d = 1; d <= 14; d++) {
    const nf = [];
    for (const st of fr) {
      let ms; try { ms = loose(st.fen).moves({ verbose: true }); } catch { continue; }
      for (const m of ms) {
        const c = loose(st.fen); c.move(m);
        const f = withTurn(c.fen(), 'w');
        let mask = st.mask; const si = stars.indexOf(m.to); if (si >= 0) mask &= ~(1 << si);
        if (goal(f, mask)) return d;
        const k = f.split(' ')[0] + ':' + mask;
        if (!seen.has(k)) { seen.add(k); nf.push({ fen: f, mask }); }
      }
    }
    fr = nf;
    if (fr.length > 40000) break;
  }
  return 99;
}

const eng = await createEngine();

for (const ch of CHAPTERS) {
  for (const L of ch.lessons) {
    console.log(`# ${ch.title} / ${L.title}`);
    for (const [i, s] of L.steps.entries()) {
      const where = `${L.id}[${i}] ${s.t}`;
      try {
        if ((s.t === 'text' || s.t === 'quiz') && s.fen) loose(s.fen);
        if (s.t === 'quiz' && !(s.answer >= 0 && s.answer < s.options.length)) err(where, 'resposta fora das opções');
        if (s.t === 'stars' || s.t === 'capture') {
          const c = loose(s.fen);
          if (s.t === 'stars') for (const st of s.stars) if (c.get(st)) err(where, `estrela em casa ocupada ${st}`);
          const p = par(s.fen, s.stars ?? [], s.t === 'capture');
          if (p >= 99) err(where, 'impossível completar'); else console.log(`    ${s.t}: mínimo ${p} lances`);
        }
        if (s.t === 'puzzle') {
          const c = new Chess(s.fen);
          const me = c.turn();
          for (const [k, u] of s.moves.entries()) {
            const m = playUci(c, u);
            if (!m) { err(where, `lance ilegal ${u} (#${k})`); break; }
          }
          const accept = s.accept ?? 'exact';
          if (accept === 'mate' && !c.isCheckmate()) err(where, 'solução não termina em mate');
          // o 1º lance é o melhor (ou empatado com o melhor)?
          const a = await eng.analyse(s.fen, { depth: 16, multipv: 3 });
          const best = a.lines[0];
          const sol = s.moves[0];
          const solLine = a.lines.find((l) => l.pv[0] === sol);
          // exercícios de regras (roque, en passant...) ensinam o lance pedido, não o melhor lance
          const rulesOnly = ch.id === 'regras';
          if ((accept === 'exact' || accept === 'any') && !rulesOnly) {
            if (a.best !== sol) {
              if (solLine && score(best) - score(solLine) < 60) warn(where, `solução ${sol} ≈ melhor ${a.best} (${score(best)} vs ${score(solLine)})`);
              else if (solLine && score(solLine) > 500 && score(best) > 50000 && solLine.mate == null) warn(where, `há mate (${a.best}) mas a solução ${sol} também ganha (${score(solLine)})`);
              else err(where, `motor prefere ${a.best} (${JSON.stringify(best)}), solução ${sol} ${solLine ? JSON.stringify({ cp: solLine.cp, mate: solLine.mate }) : 'não está no top 3'}`);
            }
            // alternativas igualmente boas que o puzzle recusaria
            const alt = a.lines.filter((l) => l.pv[0] !== sol && !(s.alt ?? []).includes(l.pv[0]) && score(l) >= score(solLine ?? best) - 30 && Math.abs(score(l)) < 50000);
            if (accept === 'exact' && alt.length && s.moves.length === 1) warn(where, `alternativa(s) quase tão boas: ${alt.map((l) => l.pv[0] + ' ' + score(l)).join(', ')}`);
          }
          if (accept === 'check') { const c2 = new Chess(s.fen); playUci(c2, sol); if (!c2.inCheck()) err(where, 'solução não dá xeque'); }
          console.log(`    puzzle ${s.moves.join(' ')} (${accept}) — motor: ${a.best} ${best.mate != null ? 'M' + best.mate : best.cp}`);
          void me;
        }
        if (s.t === 'play') {
          const c = new Chess(s.fen);
          const a = await eng.analyse(s.fen, { depth: 18 });
          const sc = score(a.lines[0]);
          const ok = s.goal === 'draw' ? Math.abs(sc) <= 150 || sc > 0 : sc >= 400;
          (ok ? console.log : (m) => err(where, m))(`    play ${s.goal}: avaliação ${sc} (lado ${c.turn()}), max ${s.maxMoves} lances${a.lines[0].mate != null ? `, mate em ${a.lines[0].mate}` : ''}`);
          if (s.goal === 'mate' && a.lines[0].mate != null && a.lines[0].mate > s.maxMoves) warn(where, `mate em ${a.lines[0].mate} > limite ${s.maxMoves}`);
        }
        if (s.t === 'line') {
          const c = new Chess();
          const sans = s.moves.split(' ');
          for (const [k, san] of sans.entries()) { try { c.move(san); } catch { err(where, `lance ilegal "${san}" (#${k}) em ${s.moves}`); break; } }
          for (const k of Object.keys(s.notes)) if (+k >= sans.length) err(where, `nota #${k} além da linha`);
        }
      } catch (e) { err(where, 'exceção: ' + e.message); }
    }
  }
}

console.log('# aberturas');
for (const o of OPENINGS) {
  const c = new Chess();
  for (const [k, san] of o.moves.split(' ').entries()) {
    try { c.move(san); } catch { err(`abertura "${o.name}"`, `lance ilegal "${san}" (#${k})`); break; }
  }
}
const names = new Map();
for (const o of OPENINGS) { if (names.has(o.moves)) warn('aberturas', `linha repetida: ${o.name} = ${names.get(o.moves)}`); names.set(o.moves, o.name); }

eng.quit();
console.log(`\n${errors} erro(s), ${warns} aviso(s)`);
process.exit(errors ? 1 : 0);
