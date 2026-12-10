// Gera puzzles offline: bots fracos jogam entre si, o Stockfish acha os erros
// que deixam um lance único e forte. Saída no mesmo formato dos puzzles do Lichess:
// { id, fen (antes do erro), moves: [erro, solução...], rating, themes }
// Uso: node scripts/mine-puzzles.cjs <quantidade> <saida.json>
const { Chess } = require('chess.js');
const fs = require('fs');
const { createEngine } = require('./sf-node.cjs');

const TARGET = +process.argv[2] || 100;
const OUT = process.argv[3] || 'public/puzzles-mined.json';
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const score = (l) => (l.mate != null ? (l.mate > 0 ? 100000 - l.mate : -100000 - l.mate) : l.cp);
const win = (s) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, s)))) - 1);

function pick(lines, temp) {
  const s = lines.map(score); const mx = Math.max(...s);
  const w = s.map((x) => Math.exp((x - mx) / temp)); const t = w.reduce((a, b) => a + b, 0);
  let r = Math.random() * t; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return lines[i].pv[0]; }
  return lines[0].pv[0];
}
const uci = (c, m) => c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });

function themesFor(fenStart, moves, mateIn) {
  const t = new Set();
  const c = new Chess(fenStart); uci(c, moves[0]);
  const first = uci(c, moves[1]);
  if (mateIn) { t.add('mate'); if (mateIn <= 5) t.add('mateIn' + mateIn); }
  if (first.captured) {
    // peça pendurada: a peça capturada não estava defendida
    const before = new Chess(fenStart); uci(before, moves[0]);
    const defenders = before.attackers(first.to, before.turn() === 'w' ? 'b' : 'w');
    if (defenders.length === 0) t.add('hangingPiece');
  }
  // garfo: a peça que lançou ataca 2+ peças valiosas (ou rei + algo)
  const board = c.board(); const me = first.color; let hits = 0;
  for (const row of board) for (const sq of row) {
    if (!sq || sq.color === me) continue;
    if (c.attackers(sq.square, me).includes(first.to) && (VAL[sq.type] >= VAL[first.piece] || sq.type === 'k') && VAL[sq.type] + (sq.type === 'k' ? 10 : 0) >= 3) hits++;
  }
  if (hits >= 2 && first.piece !== 'k') t.add('fork');
  if (first.promotion) t.add('promotion');
  if (moves.length - 1 <= 1) t.add('oneMove'); else if (moves.length - 1 <= 3) t.add('short'); else t.add('long');
  const pieces = c.board().flat().filter(Boolean).length; if (pieces <= 12) t.add('endgame');
  if (!mateIn) t.add('advantage');
  return [...t];
}

(async () => {
  const e = await createEngine();
  const out = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [];
  const seen = new Set(out.map((p) => p.fen));
  let games = 0;
  while (out.length < TARGET) {
    games++; if (games % 10 === 0) console.error("jogo", games, "puzzles", out.length);
    const c = new Chess();
    const temps = [10 + Math.random() * 40, 10 + Math.random() * 40];
    let prevEval = 0; // ponto de vista de quem joga
    for (let ply = 0; ply < 140 && !c.isGameOver(); ply++) {
      const fenBefore = c.fen();
      const a = await e.analyse(fenBefore, { depth: 8, multipv: 5 });
      if (!a.lines.length) break;
      let mv;
      if (ply < 6) mv = a.lines[Math.floor(Math.random() * a.lines.length)].pv[0];
      else if (ply > 10 && Math.random() < 0.14) { const legal = c.moves({ verbose: true }); mv = legal[Math.floor(Math.random() * legal.length)].lan; }
      else mv = pick(a.lines, temps[ply % 2]);
      uci(c, mv);
      if (ply < 8 || c.isGameOver()) continue;
      // a jogada mv foi um erro? quem joga agora tem lance único e forte?
      const b = await e.analyse(c.fen(), { depth: 14, multipv: 2 });
      if (!b.lines.length) continue;
      const s1 = score(b.lines[0]); const s2 = b.lines[1] ? score(b.lines[1]) : -99999;
      const before = -score(a.lines[0]); // avaliação do lado que agora joga, antes do erro
      const isMate = b.lines[0].mate != null && b.lines[0].mate > 0;
      const good = isMate ? (s2 < 400 || b.lines[1]?.mate == null && s2 < 900) : (s1 >= 280 && win(s1) - win(s2) > 25 && before < 200);
      if (!good || seen.has(fenBefore)) continue;
      // extende a solução enquanto o lance do solucionador for único
      const sol = [b.lines[0].pv[0]]; const t = new Chess(c.fen()); uci(t, sol[0]);
      const mateIn = isMate ? b.lines[0].mate : 0;
      for (let k = 0; k < 6 && !t.isGameOver(); k++) {
        const r1 = await e.analyse(t.fen(), { depth: 12 }); const reply = r1.best; if (!reply || reply === '(none)') break;
        const t2 = new Chess(t.fen()); uci(t2, reply); if (t2.isGameOver()) break;
        const r2 = await e.analyse(t2.fen(), { depth: 14, multipv: 2 });
        const a1 = score(r2.lines[0]); const a2 = r2.lines[1] ? score(r2.lines[1]) : -99999;
        const unique = r2.lines[0].mate > 0 ? (r2.lines[1]?.mate == null || r2.lines[1].mate <= 0) : (win(a1) - win(a2) > 25 && a1 > 200);
        if (!unique) break;
        sol.push(reply, r2.lines[0].pv[0]); uci(t2, r2.lines[0].pv[0]); t.load(t2.fen());
      }
      if (mateIn && t.isCheckmate() === false && sol.length < mateIn * 2 - 1) continue; // mate incompleto
      // dificuldade: em que profundidade um motor fraco acha o 1º lance
      let found = 99;
      for (const d of [1, 2, 4, 6, 9]) { const r = await e.analyse(c.fen(), { depth: d }); if (r.best === sol[0]) { found = d; break; } }
      const solverMoves = (sol.length + 1) / 2;
      let rating = 500 + { 1: 0, 2: 250, 4: 550, 6: 850, 9: 1150, 99: 1450 }[found] + (solverMoves - 1) * 180 + (mateIn ? -100 : 0);
      rating = Math.round(Math.max(400, Math.min(2600, rating + (Math.random() * 120 - 60))));
      const moves = [mv, ...sol];
      out.push({ id: 'm' + out.length.toString(36), fen: fenBefore, moves, rating, themes: themesFor(fenBefore, moves, mateIn) });
      seen.add(fenBefore);
      fs.writeFileSync(OUT, JSON.stringify(out));
      console.log(`#${out.length} jogo ${games} rating ${rating} ${moves.join(' ')} ${out.at(-1).themes.join(',')}`);
      if (out.length >= TARGET) break;
      break; // um puzzle por partida, para variar
    }
  }
  e.quit(); process.exit(0);
})();
