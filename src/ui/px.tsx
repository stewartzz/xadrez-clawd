// Ícones de pixel art que entram no lugar dos emojis (mesmo estilo do Clawd e do menu).
// Os de uma cor só usam a cor do texto (currentColor); os outros têm paleta própria.
import { Pixels } from './pixel';

const C = { X: 'currentColor' };
const GOLD = { X: '#E7B33C', R: '#C0392B', d: '#B98A1E' };
type Def = [rows: string[], pal?: Record<string, string>];

const slash = (rows: string[]) => rows.map((r, y) => [...r].map((ch, x) => (x === y || x === y + 1 ? 'R' : ch)).join(''));
const MIC = ['..XXX..', '.XXXXX.', '.XXXXX.', '.XXXXX.', 'X.XXX.X', 'X.....X', '.XXXXX.', '...X...', '.XXXXX.'];
const SPK = ['...X.....', '..XX..X..', 'XXXX...X.', 'XXXX.X.X.', 'XXXX...X.', '..XX..X..', '...X.....'];

export const PX: Record<string, Def> = {
  lock: [['..XXX..', '.X...X.', '.X...X.', 'XXXXXXX', 'XXX.XXX', 'XXX.XXX', 'XXXXXXX']],
  fire: [['...O....', '...OO...', '..OOO.O.', '.OOYOOO.', '.OYYYOO.', 'OOYYYYOO', 'OOYYYYOO', '.OOYYOO.', '..OOOO..'], { O: '#E8743B', Y: '#F2C94C' }],
  trophy: [['XXXXXXXXX', 'X.XXXXX.X', 'X.XXXXX.X', '.XXXXXXX.', '...XXX...', '....X....', '...XXX...', '..XXXXX..'], GOLD],
  crown: [['X...X...X', 'XX.XXX.XX', 'XXXXXXXXX', 'XXXXXXXXX', 'XRXXRXXRX', 'XXXXXXXXX'], GOLD],
  confetti: [['R...B...Y', '..Y...G..', '.B..R....', '....Y..B.', 'G.R.....R', '...B..Y..', 'Y.....G..'], { R: '#D9483B', B: '#6A9BCC', Y: '#E7B33C', G: '#788C5D' }],
  gift: [['..R...R..', '...R.R...', 'LLLLRLLLL', 'BBBBRBBBB', 'BBBBRBBBB', 'BBBBRBBBB', 'BBBBRBBBB'], { L: '#B8532F', B: '#D97757', R: '#E7B33C' }],
  chest: [['.wwwwwww.', 'wWWWWWWWw', 'wWWWWWWWw', 'GGGGGGGGG', 'wWWWGWWWw', 'wWWGGGWWw', 'wWWWWWWWw', 'wwwwwwwww'], { W: '#A8703F', w: '#6E4626', G: '#E7B33C' }],
  search: [['.XXXX...', 'X....X..', 'X....X..', 'X....X..', 'X....X..', '.XXXX...', '.....XX.', '......XX']],
  mic: [MIC],
  micOff: [slash(MIC), { X: 'currentColor', R: '#D9483B' }],
  speaker: [SPK],
  speakerOff: [['...X.....', '..XX.....', 'XXXX.X.X.', 'XXXX..X..', 'XXXX.X.X.', '..XX.....', '...X.....']],
  clock: [['..XXXXX..', '.X..X..X.', 'X...X...X', 'X...X...X', 'X...XXX.X', 'X.......X', 'X.......X', '.X.....X.', '..XXXXX..']],
  fog: [['.XXXX.....', '.....XXXX.', '..........', 'XXXXX.XXX.', '..........', '..XXXX.XXX']],
  cloud: [['...XXX....', '..XXXXXX..', '.XXXXXXXX.', 'XXXXXXXXXX', 'XXXXXXXXXX', '.XXXXXXXX.']],
  people: [['.XX....XX.', 'XXXX..XXXX', 'XXXX..XXXX', '.XX....XX.', '..........', 'XXXX..XXXX', 'XXXX..XXXX', 'XXXX..XXXX']],
  phone: [['XXXXXX', 'X....X', 'X....X', 'X....X', 'X....X', 'X....X', 'XXXXXX', 'XX..XX', 'XXXXXX']],
  sparkle: [['...X...', '...X...', '..XXX..', 'XXXXXXX', '..XXX..', '...X...', '...X...']],
  chat: [['XXXXXXXXX', 'X.......X', 'X.X.X.X.X', 'X.......X', 'XXXXXXXXX', '.XX......', '.X.......']],
  warn: [['....X....', '...XXX...', '...X.X...', '..XX.XX..', '..XX.XX..', '.XXXXXXX.', '.XXX.XXX.', 'XXXXXXXXX']],
  key: [['.XXX.....', 'X...X....', 'X...XXXXX', 'X...X.X.X', '.XXX.....']],
  bell: [['....X....', '..XXXXX..', '.XXXXXXX.', '.XXXXXXX.', '.XXXXXXX.', 'XXXXXXXXX', 'XXXXXXXXX', '.........', '...XXX...']],
  eye: [['..XXXXX..', '.X.....X.', 'X..XXX..X', 'X..XXX..X', '.X.....X.', '..XXXXX..']],
  cap: [['....X....', '..XXXXX..', 'XXXXXXXXX', '..XXXXX.X', '..X...X.X', '..XXXXX.X']],
  map: [['X..XX..X.', 'XXX.XXX.X', 'X.X.X.XXX', 'X.X.X.X.X', 'XXX.XXX.X', '.XX..XX..']],
  target: [['..XXXXX..', '.X.....X.', 'X..XXX..X', 'X.X...X.X', 'X.X.X.X.X', 'X.X...X.X', 'X..XXX..X', '.X.....X.', '..XXXXX..']],
  globe: [['..XXXXX..', '.X..X..X.', 'X..X.X..X', 'XXXXXXXXX', 'X..X.X..X', '.X..X..X.', '..XXXXX..']],
  // roleta: um desenho por animação
  hand: [['..X.X.X.', '..X.X.X.', '..X.X.X.', 'X.XXXXX.', 'XXXXXXX.', '.XXXXXX.', '..XXXXX.', '...XXX..'], { X: '#E7B33C' }],
  check: [['........X', '.......XX', '......XX.', 'X....XX..', 'XX..XX...', '.XXXX....', '..XX.....'], { X: '#4F9D8F' }],
  bang: [['XX', 'XX', 'XX', 'XX', '..', 'XX'], { X: '#D9483B' }],
  question: [['.XXX.', 'X...X', '....X', '...X.', '..X..', '.....', '..X..'], { X: '#6A9BCC' }],
  zzz: [['....XXXX', '......X.', '.....X..', 'XXX.XXXX', '..X.....', '.X......', 'XXX.....'], { X: '#85837B' }],
  tear: [['..X..', '..X..', '.XXX.', 'XXXXX', 'XXXWX', '.XXX.'], { X: '#7FB2D9', W: '#E9F4FB' }],
  bulb: [['.YYY.', 'YYYYY', 'YYYyY', '.YYY.', '.GGG.', '..G..'], { Y: '#F2C94C', y: '#FFF3B0', G: '#8C8A80' }],
  ha: [['X.X..X.', 'XXX.XXX', 'X.X.X.X'], { X: '#D97757' }],
  heart: [['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'], { X: '#E0405E' }],
  vein: [['XX.XX', 'X...X', '.....', 'X...X', 'XX.XX'], { X: '#D9483B' }],
  gg: [['KKKKKKKKKKK', 'KWXXXWXXXWK', 'KWXWWWXWWWK', 'KWXWXWXWXWK', 'KWXXXWXXXWK', 'KKKKKKKKKKK', '.....K.....'], { K: '#3D3D3A', W: '#F4F1EA', X: '#D97757' }],
  shades: [['KKKKKKKKKKK', '.KWKK.KWKK.', '..KK...KK..'], { K: '#141413', W: '#FFFFFF' }],
};

/** Ícone de pixel do tamanho da letra (no lugar de um emoji). */
export function Px({ n, class: cls = '', title }: { n: string; class?: string; title?: string }) {
  const d = PX[n] ?? PX.sparkle;
  return <Pixels rows={d[0]} palette={d[1] ?? C} class={`px px-${n} ${cls}`} title={title} />;
}
