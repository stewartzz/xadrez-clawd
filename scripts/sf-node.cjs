// Stockfish no Node (para scripts: gerar puzzles, calibrar bots)
const initEngine = require('stockfish');

async function createEngine() {
  const engine = await initEngine('lite-single');
  let listeners = [];
  engine.listener = (line) => { for (const l of listeners.slice()) l(line); };
  const send = (cmd) => engine.sendCommand(cmd);
  const waitFor = (pred) => new Promise((res) => {
    const lines = [];
    const fn = (line) => { lines.push(line); if (pred(line)) { listeners = listeners.filter((x) => x !== fn); res(lines); } };
    listeners.push(fn);
  });
  send('uci'); await waitFor((l) => l === 'uciok');
  send('setoption name Hash value 32');
  send('isready'); await waitFor((l) => l === 'readyok');
  return {
    send, waitFor,
    async analyse(fen, { depth = 12, multipv = 1, movetime } = {}) {
      send(`setoption name MultiPV value ${multipv}`);
      send(`position fen ${fen}`);
      send(movetime ? `go movetime ${movetime}` : `go depth ${depth}`);
      const lines = await waitFor((l) => l.startsWith('bestmove'));
      const pvs = {};
      for (const l of lines) {
        if (!l.startsWith('info') || !l.includes(' pv ')) continue;
        const m = l.match(/multipv (\d+)/); const k = m ? +m[1] : 1;
        const cp = l.match(/score cp (-?\d+)/); const mate = l.match(/score mate (-?\d+)/);
        if (l.includes('lowerbound') || l.includes('upperbound')) continue;
        pvs[k] = { cp: cp ? +cp[1] : null, mate: mate ? +mate[1] : null, pv: l.split(' pv ')[1].split(' '), depth: +l.match(/ depth (\d+)/)[1] };
      }
      return { best: lines.at(-1).split(' ')[1], lines: Object.keys(pvs).sort((a, b) => a - b).map((k) => pvs[k]) };
    },
    quit() { send('quit'); },
  };
}
module.exports = { createEngine };
