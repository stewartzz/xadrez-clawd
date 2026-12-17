import type { Accessory } from '../data/bots';
import type { Face } from '../tutor/persona';
import { SKIN2, type Skin2Id } from './skins2';

/** Desenha pixel art a partir de linhas de texto. Cada caractere é uma cor da paleta ('.' = vazio). */
export function pixelRects(rows: readonly string[], palette: Readonly<Record<string, string>>, ox = 0, oy = 0) {
  const out: preact.JSX.Element[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.' || ch === ' ' || !palette[ch]) { x++; continue; }
      let w = 1;
      while (row[x + w] === ch) w++;
      out.push(<rect key={`${x},${y}`} x={x + ox} y={y + oy} width={w} height={1} fill={palette[ch]} />);
      x += w;
    }
  });
  return out;
}

export function Pixels({ rows, palette, class: cls, title }: { rows: string[]; palette: Record<string, string>; class?: string; title?: string }) {
  const w = Math.max(...rows.map((r) => r.length));
  return (
    <svg viewBox={`0 0 ${w} ${rows.length}`} shape-rendering="crispEdges" class={cls} role={title ? 'img' : undefined} aria-label={title}>
      {pixelRects(rows, palette)}
    </svg>
  );
}

const STAR = ['....X....', '....X....', '...XXX...', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '..XX.XX..', '.XX...XX.', '.X.....X.'];
export function PixelStar({ filled = true }: { filled?: boolean }) {
  return <Pixels rows={STAR} palette={{ X: filled ? 'var(--gold)' : 'var(--line)' }} class="pixel-star" />;
}

// ---------------- Clawd, o tutor ----------------
export type Mood = 'idle' | 'happy' | 'think' | 'shock' | 'sad' | 'cheer' | 'sleep';

const INK = '#141413';
// corpo: 14 colunas; acessórios usam 4 linhas acima (o corpo começa em y=4)
const BODY = [
  '..XXXXXXXXXX..',
  '..XXXXXXXXXX..',
  '..XXXXXXXXXX..',
  '..XXXXXXXXXX..',
  '..XXXXXXXXXX..',
  '..XXXXXXXXXX..',
  '..XXXXXXXXXX..',
];
const ARM_L = ['XX', 'XX'];
const ARM_UP = ['XX', 'XX', 'XX', 'XX', 'XX'];

function eyes(mood: Mood, face: Face = 'normal'): string[] {
  // rosto da personalidade: vale nos humores "calmos"; susto, tristeza e festa continuam iguais
  if (face === 'angry' && mood !== 'sleep') {
    if (mood === 'shock') return ['..XX......XX..', '....XX..XX....', '...XX....XX...', '...XX....XX...'];
    if (mood === 'happy' || mood === 'cheer') return ['..XX......XX..', '....XX..XX....', '...X.X..X.X...', '..............'];
    return ['..XX......XX..', '....XX..XX....', '....X....X....', '....X....X....'];
  }
  if (mood === 'idle' || mood === 'think') {
    if (face === 'calm') return ['..............', '..............', '...XX....XX...', '..............'];
    if (face === 'smug') return ['..............', '...XXX..XXX...', '....X....X....', '..............'];
    if (face === 'sparkle' && mood === 'idle') return ['..............', '....X....X....', '...X.X..X.X...', '..............'];
  }
  switch (mood) {
    case 'happy':
    case 'cheer':
      return ['..............', '....X....X....', '...X.X..X.X...', '..............'];
    case 'shock':
      return ['..............', '...XX....XX...', '...XX....XX...', '..............'];
    case 'sad':
      return ['..............', '..............', '...XX....XX...', '..............'];
    case 'think':
      return ['.....X....X...', '.....X....X...', '..............', '..............'];
    case 'sleep':
      return ['..............', '..............', '...XX....XX...', '..............'];
    default:
      return ['..............', '....X....X....', '....X....X....', '..............'];
  }
}

const E = '..............';
// Monóculo e bigode em meia resolução (grade 28 de largura): mais detalhe que o resto do Clawd.
function hiRows(parts: { x: number; y: number; rows: string[] }[]): string[] {
  const g = Array.from({ length: 26 }, () => Array(36).fill('.'));
  for (const p of parts) p.rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') g[p.y + j][p.x + i] = ch; }));
  return g.map((r) => r.join(''));
}
const RING = { x: 15, y: 8, rows: ['..gGGG..', '.g....G.', 'g......G', 'G......d', 'G......d', 'G......d', '.G....d.', '..dddd..'] };
const CHAIN = { x: 23, y: 11, rows: ['GGG', '..G', '..d', '..G', '..d', '..G', '..d', '..G', '..d', '..G', '..d', '..G'] };
const STACHE = { x: 3, y: 15, rows: ['.KK................KK.', 'K..K...KkK..KkK...K..K', 'K.....KkkKKKKkkK.....K', 'KK..KKKKKKKKKKKKKK..KK', '.KKKKKKKKKKKKKKKKKKKK.', '..KKKKKKKK..KKKKKKKK..', '....KKKKK....KKKKK....'] };
const MIC = { x: 11, y: 13, rows: [
  '.KKKK...........',
  'KLlLlK..........',
  'KlLlLlK.........',
  'KLlLlLKKKK......',
  'KlLlLKgDDDKKK...',
  '.KKKKKDgDdDDDK..',
  '......KKKddddDK.',
  '.........KKKKKK.',
  '..............K.',
  '..............K.',
  '...............K',
  '...............K',
  '...............K',
] };
const GOLD = { G: '#E7B33C', g: '#FFE27A', d: '#B98A1E' };
const INKS = { K: '#1B1A19', k: '#45423E' };

const ACC: Record<Exclude<Accessory, 'none' | Skin2Id>, { rows: string[]; pal: Record<string, string>; front?: boolean; hi?: boolean }> = {
  monocle: { rows: hiRows([RING, CHAIN]), pal: GOLD, front: true, hi: true },
  mustache: { rows: hiRows([STACHE]), pal: INKS, front: true, hi: true },
  gentleman: { rows: hiRows([STACHE, RING, CHAIN]), pal: { ...GOLD, ...INKS }, front: true, hi: true },
  // microfone do narrador: a cabeça na boca, o cabo na mão direita e o fio pendurado
  mic: { rows: hiRows([MIC]), pal: { K: '#141413', L: '#C9CDD2', l: '#8F959C', g: '#B5BABF', D: '#5E6267', d: '#44474B' }, front: true, hi: true },
  sunglasses: { rows: [E, E, E, E, E, '..SsSSSSSsSS..', '...SSS..SSS...'], pal: { S: '#141413', s: '#5F7486' }, front: true },
  bowtie: { rows: [E, E, E, E, E, E, E, E, '....BB..BB....', '....BBkkBB....', '....BB..BB....'], pal: { B: '#C0392B', k: '#8E2A20' }, front: true },
  santa: { rows: ['.........WW...', '.......RRWW...', '.....RRRRR....', '...RRRRRRRR...', '..WWWWWWWWWW..'], pal: { R: '#C8362E', W: '#F4F1EA' }, front: true },
  wizard: { rows: ['......PP......', '.....PPYP.....', '....PPPPPP....', '..PPPPPPPPPP..'], pal: { P: '#5B4B9A', Y: '#F2C94C' } },
  grad: { rows: [E, '..KKKKKKKKKK..', '....KKKKKK.Y..', '....KKKKKK.Y..', '...........Y..'], pal: { K: '#1F1E1D', Y: '#E7B33C' }, front: true },
  headphones: { rows: [E, E, '....HHHHHH....', '..HH......HH..', '..H........H..', '.CC........CC.', '.CC........CC.'], pal: { H: '#2B2A28', C: '#3B6EA8' }, front: true },
  pirate: { rows: [E, E, '...RRRRRRRR...', '..RRRRRRRRRR..', '..RRRRRRRRRRrr', '........KKK..r', '........KKK...'], pal: { R: '#C0392B', r: '#8E2A20', K: '#141413' }, front: true },
  viking: { rows: [E, '.W..........W.', '.WW..GGGG..WW.', '..WGGGGGGGGW..'], pal: { W: '#EDE6D6', G: '#8C8A80' } },
  chef: { rows: ['....WWWWWW....', '...WWWWWWWW...', '....WWWWWW....', '....wwwwww....'], pal: { W: '#FFFFFF', w: '#DCD6CC' } },
  sprout: { rows: ['.....GG.......', '......GgG.....', '.......G......', '.......G......'], pal: { G: '#6E9E4E', g: '#9CCB6B' } },
  bow: { rows: [E, '........PP.PP.', '........PPpPP.', '........P...P.'], pal: { P: '#E0607E', p: '#F7A1B5' } },
  cap: { rows: [E, E, '...CCCCCCCC...', '..CCCCCCCCCCcc'], pal: { C: '#3B6EA8', c: '#2C5585' } },
  glasses: { rows: [E, E, E, E, '...FFF..FFF...', '...F.FFFF.F...', '...F.F..F.F...', '...FFF..FFF...'], pal: { F: INK }, front: true },
  headband: { rows: [E, E, E, E, '..RRRRRRRRRRRr', '............r.'], pal: { R: '#D9483B', r: '#B23A2F' }, front: true },
  beret: { rows: [E, '.......B......', '...BBBBBBB....', '..BBBBBBBBBB..'], pal: { B: '#7B3F61' } },
  hat: { rows: [E, '....HHHHHH....', '....hhhhhh....', '.HHHHHHHHHHHH.'], pal: { H: '#D8B66A', h: '#A0522D' } },
  tophat: { rows: ['....TTTTTT....', '....TTTTTT....', '....cccccc....', '...TTTTTTTT...'], pal: { T: '#1F1E1D', c: '#D97757' } },
  crown: { rows: [E, '...Y..YY..Y...', '...YY.YY.YY...', '...YYYrrYYY...'], pal: { Y: '#E7B33C', r: '#C0392B' } },
  halo: { rows: ['.....YYYY.....', '....Y....Y....', '.....YYYY.....', E], pal: { Y: '#F2C94C' } },
  visor: { rows: [E, E, E, E, E, '..VVVVVVVVVV..', '..VvvVVVVvvV..'], pal: { V: '#1F1E1D', v: '#E8957A' }, front: true },
};

export function Clawd({ mood = 'idle', color = '#D97757', acc = 'none', face = 'normal', talking = false, fit = false, class: cls = '', title }: {
  /** fit: enquadra também chapéus altos e capas largas (para avatares pequenos); 'auto' só quando a skin é da coleção nova */
  mood?: Mood; color?: string; acc?: Accessory; face?: Face; talking?: boolean; fit?: boolean | 'auto'; class?: string; title?: string;
}) {
  const shade = 'rgba(0,0,0,.14)';
  // acessório desconhecido (de uma versão mais nova do jogo) aparece como "sem acessório"
  const a = acc !== 'none' ? (ACC as Record<string, (typeof ACC)[keyof typeof ACC] | undefined>)[acc] : undefined;
  const s2 = SKIN2[acc];
  const pal = s2 && Object.fromEntries(Object.entries(s2.p).map(([k, v]) => [k, v === 'BODY' ? color : v]));
  const layer = (l: { x: number; y: number; r: readonly string[] }) => <g class="acc" transform="scale(.5)">{pixelRects(l.r, pal!, l.x, l.y)}</g>;
  const armsUp = mood === 'cheer';
  return (
    <svg viewBox={(fit === 'auto' ? s2 : fit) ? '-3 -4.5 20 18' : '0 -1 14 14'} overflow="visible" shape-rendering="crispEdges" class={`clawd mood-${mood}${talking ? ' talking' : ''} ${cls}`} role="img" aria-label={title ?? 'Clawd'}>
      <g class="clawd-body">
        {a && !a.front && <g class="acc">{pixelRects(a.rows, a.pal)}</g>}
        {!s2?.h && <>
          {pixelRects(BODY, { X: color }, 0, 4)}
          <rect x="2" y="10" width="10" height="1" fill={shade} />
          <g class={`arm l${armsUp ? ' up' : ''}`}>{pixelRects(ARM_L, { X: color }, 0, armsUp ? 5 : 7)}</g>
          <g class={`arm r${armsUp ? ' up' : ''}`}>{pixelRects(ARM_L, { X: color }, 12, armsUp ? 5 : 7)}</g>
          {/* braços levantados de verdade (escondidos; as comemorações da lojinha mostram) */}
          <g class="arm-up l">{pixelRects(ARM_UP, { X: color }, 0, 2)}</g>
          <g class="arm-up r">{pixelRects(ARM_UP, { X: color }, 12, 2)}</g>
        </>}
        {s2 && !s2.f && layer(s2)}
        <g class="eyes" style={s2?.ey ? { transformOrigin: `7px ${9.5 + s2.ey}px` } : undefined}>{pixelRects(eyes(mood, face), { X: INK }, 0, 4 + (s2?.ey ?? 0))}</g>
        {s2 && s2.f && layer(s2)}
        {s2?.fr && layer(s2.fr)}
        {a && a.front && <g class="acc" transform={a.hi ? 'scale(.5)' : undefined}>{pixelRects(a.rows, a.pal)}</g>}
        {mood === 'sad' && <rect class="drop" x="12" y="4" width="1" height="2" fill="#7FB2D9" />}
        {mood === 'shock' && <g class="bang">{pixelRects(['X', 'X', '.', 'X'], { X: '#D9483B' }, 13, 0)}</g>}
        {mood === 'sleep' && <g class="zzz">{pixelRects(['XXX', '.X.', 'XXX'], { X: 'var(--muted)' }, 11, 0)}</g>}
      </g>
      <g class="legs">
        <g class="leg-a">{pixelRects(['..X......X....', '..X......X....'], { X: color }, 0, 11)}</g>
        <g class="leg-b">{pixelRects(['....X......X..', '....X......X..'], { X: color }, 0, 11)}</g>
      </g>
    </svg>
  );
}
