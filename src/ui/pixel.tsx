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
/** Animações de pixel do Clawd (desenhadas aqui; CSS em styles.css, seção "Clawd: animações"):
 *  asleep (ausente), think (carregando), wait (questionando "?"), error (errou "!"), yay (acertou ✓),
 *  done (vitória com confete), dance (vitória com fone), greet (oi), walk (andando no mapa) */
export type ClawdAnim = 'asleep' | 'think' | 'wait' | 'error' | 'yay' | 'done' | 'dance' | 'greet' | 'walk'
  // roleta (lojinha): óculos thug, bravo, pensante, risada, choro, apaixonado, placa GG
  | 'shades' | 'angry' | 'ponder' | 'laugh' | 'cry' | 'love' | 'gg';

const FX_Q = ['XXX', '..X', '.XX', '...', '.X.'];
const FX_BANG = ['X', 'X', 'X', '.', 'X'];
const FX_CHECK = ['....X', '...X.', 'X.X..', '.X...'];
const FX_Z1 = ['XXX', '..X', '.X.', 'XXX'];
const FX_Z2 = ['XXXX', '...X', '..X.', '.X..', 'XXXX'];
const FX_NOTE = ['.XX', '.X.', 'XX.'];
const PHONES = ['.KKKKKKKKKKKK.', '.K..........K.', 'PP..........PP', 'PP..........PP'];
// roleta
const SHADES = ['.KKKKKKKKKKKK.', '..KWKK..KWKK..', '...KK....KK...'];
const GOLD_CHAIN = ['...g......g...', '....gGGGGg....'];
const VEIN = ['XX.XX', 'X...X', '.....', 'X...X', 'XX.XX'];
const VEIN2 = ['X.X', '...', 'X.X'];
const BULB = ['.YYY.', 'YYYYY', 'YYYyY', '.YYY.', '.GGG.', '..G..'];
const RAYS = ['X.....X', '.......', '.......', 'X.....X'];
const HA = ['X.X..X.', 'XXX.XXX', 'X.X.X.X'];
const HEART = ['X.X', 'XXX', '.X.'];
const GLYPH_G = ['.XXX', 'X...', 'X.XX', 'X..X', '.XXX'];
const SIGN = ['KKKKKKKKKKKKKK', ...GLYPH_G.map((r) => `KWW${r.replace(/\./g, 'W')}W${r.replace(/\./g, 'W')}WK`), 'KKKKKKKKKKKKKK'];
const RED = '#D9483B', PINK = '#E0405E';

/** O que a animação desenha no rosto e no corpo (anda junto com o corpo). */
function animFace(anim: ClawdAnim, ey: number, color: string) {
  switch (anim) {
    case 'shades': return <>
      <g class="chain">{pixelRects(GOLD_CHAIN, { G: '#E7B33C', g: '#B98A1E' }, 0, 9)}</g>
      <g class="shades">{pixelRects(SHADES, { K: '#141413', W: '#FFFFFF' }, 0, 5 + ey)}</g>
      <g class="glint">{pixelRects(['.W.', 'WWW', '.W.'], { W: '#FFFFFF' }, 0, 3 + ey)}</g>
    </>;
    case 'angry': return <g class="eyes-alt mad">{pixelRects(['..XX......XX..', '....XX..XX....', '....X....X....', '....X....X....'], { X: INK }, 0, 4 + ey)}</g>;
    case 'ponder': return <g class="eyes-alt up">{pixelRects(['.....X....X...', '.....X....X...'], { X: INK }, 0, 4 + ey)}</g>;
    case 'laugh': return <>
      <g class="mouth open">{pixelRects(['.....XXXX.....', '......XX......'], { X: INK }, 0, 8 + ey)}</g>
      <g class="mouth shut">{pixelRects(['.....XXXX.....'], { X: INK }, 0, 8 + ey)}</g>
    </>;
    case 'cry': return <>
      <g class="eyes-alt tt">{pixelRects(['..XXX....XXX..', '...X......X...'], { X: INK }, 0, 5 + ey)}</g>
      <g class="mouth">{pixelRects(['......XX......', '.....X..X.....'], { X: INK }, 0, 8 + ey)}</g>
      {[3, 10, 3, 10].map((x, i) => <rect key={i} class={`tear t${i + 1}`} x={x} y={7 + ey} width={1} height={1} fill="#7FB2D9" />)}
    </>;
    case 'love': return <>
      <g class="eyes-alt heart">{pixelRects(['...X.X..X.X...', '...XXX..XXX...', '....X....X....'], { X: PINK }, 0, 5 + ey)}</g>
      <g class="blush">{pixelRects(['..pp......pp..'], { p: '#F7A1B5' }, 0, 8 + ey)}</g>
    </>;
    case 'gg': return <g class="sign">{pixelRects(SIGN, { K: '#3D3D3A', W: '#F4F1EA', X: color === '#D97757' ? '#B8532F' : '#D97757' }, 0, -5)}</g>;
    default: return null;
  }
}

const CONFETTI: [number, number, string][] = [[-2, 1, '#E7B33C'], [0, -2, '#6A9BCC'], [3, -3, '#D97757'], [6, -1, '#788C5D'], [9, -3, '#E7B33C'], [12, -2, '#6A9BCC'], [15, 0, '#D97757'], [-1, 4, '#788C5D'], [15, 4, '#E7B33C'], [5, -4, '#C46BA8'], [10, 0, '#C46BA8']];

function ClawdFx({ anim, color }: { anim: ClawdAnim; color: string }) {
  switch (anim) {
    case 'asleep': return <g class="fx"><g class="z1">{pixelRects(FX_Z1, { X: color }, 11, 0)}</g><g class="z2">{pixelRects(FX_Z2, { X: color }, 13, -5)}</g></g>;
    case 'think': return <g class="fx">{[4, 7, 10].map((x, i) => <rect key={x} class={`dot d${i + 1}`} x={x} y={2} width={1} height={1} fill={color} />)}</g>;
    case 'wait': return <g class="fx"><g class="q">{pixelRects(FX_Q, { X: color }, 13, -2)}</g></g>;
    case 'error': return <g class="fx"><g class="bang2">{pixelRects(FX_BANG, { X: '#D9483B' }, 7, -3)}</g></g>;
    case 'yay': return <g class="fx"><g class="chk">{pixelRects(FX_CHECK, { X: '#4F9D8F' }, 5, -2)}</g></g>;
    case 'done': return <g class="fx">{CONFETTI.map(([x, y, c], i) => <rect key={i} class={`cf c${i % 4}`} x={x} y={y} width={1} height={1} fill={c} />)}</g>;
    case 'dance': return <g class="fx"><g class="n1">{pixelRects(FX_NOTE, { X: color }, 14, 0)}</g><g class="n2">{pixelRects(FX_NOTE, { X: color }, -3, 1)}</g></g>;
    case 'angry': return <g class="fx">
      <g class="v1">{pixelRects(VEIN, { X: RED }, 12, -2)}</g><g class="v2">{pixelRects(VEIN2, { X: RED }, 13, -1)}</g>
      <rect class="steam s1" x={0} y={1} width={2} height={2} fill="#B8B4AA" /><rect class="steam s2" x={12} y={2} width={2} height={2} fill="#B8B4AA" />
    </g>;
    case 'ponder': return <g class="fx">
      <rect class="td td1" x={12} y={3} width={1} height={1} fill="var(--muted, #85837B)" />
      <rect class="td td2" x={13} y={1} width={1} height={1} fill="var(--muted, #85837B)" />
      <rect class="td td3" x={14} y={-1} width={2} height={1} fill="var(--muted, #85837B)" />
      <g class="bulb">{pixelRects(BULB, { Y: '#F2C94C', y: '#FFF3B0', G: '#8C8A80' }, 5, -5)}</g>
      <g class="rays">{pixelRects(RAYS, { X: '#F2C94C' }, 4, -6)}</g>
    </g>;
    case 'laugh': return <g class="fx"><g class="ha1">{pixelRects(HA, { X: color }, 11, -2)}</g><g class="ha2">{pixelRects(HA, { X: color }, -4, 0)}</g></g>;
    case 'cry': return <g class="fx">
      <rect class="pud p1" x={5} y={13} width={4} height={1} fill="#7FB2D9" />
      <rect class="pud p2" x={3} y={13} width={8} height={1} fill="#7FB2D9" />
      <rect class="pud p3" x={1} y={13} width={12} height={1} fill="#7FB2D9" />
    </g>;
    case 'love': return <g class="fx">
      <g class="lh lh1">{pixelRects(HEART, { X: PINK }, -2, 3)}</g>
      <g class="lh lh2">{pixelRects(HEART, { X: PINK }, 13, 1)}</g>
      <g class="lh lh3">{pixelRects(HEART, { X: PINK }, 6, -3)}</g>
    </g>;
    default: return null;
  }
}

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

export function Clawd({ mood = 'idle', color = '#D97757', acc = 'none', face = 'normal', talking = false, fit = false, anim, class: cls = '', title }: {
  /** fit: enquadra também chapéus altos e capas largas (para avatares pequenos); 'auto' só quando a skin é da coleção nova */
  mood?: Mood; color?: string; acc?: Accessory; face?: Face; talking?: boolean; fit?: boolean | 'auto'; anim?: ClawdAnim; class?: string; title?: string;
}) {
  const shade = 'rgba(0,0,0,.14)';
  // acessório desconhecido (de uma versão mais nova do jogo) aparece como "sem acessório"
  const a = acc !== 'none' ? (ACC as Record<string, (typeof ACC)[keyof typeof ACC] | undefined>)[acc] : undefined;
  const s2 = SKIN2[acc];
  const pal = s2 && Object.fromEntries(Object.entries(s2.p).map(([k, v]) => [k, v === 'BODY' ? color : v]));
  const layer = (l: { x: number; y: number; r: readonly string[] }) => <g class="acc" transform="scale(.5)">{pixelRects(l.r, pal!, l.x, l.y)}</g>;
  const armsUp = mood === 'cheer';
  return (
    <svg viewBox={(fit === 'auto' ? s2 : fit) ? '-3 -4.5 20 18' : '0 -1 14 14'} overflow="visible" shape-rendering="crispEdges" class={`clawd mood-${mood}${talking ? ' talking' : ''}${anim ? ' anim-' + anim : ''} ${cls}`} role="img" aria-label={title ?? 'Clawd'}>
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
        {anim && <>
          <g class="eyes-alt shut">{pixelRects(['...XX....XX...'], { X: INK }, 0, 6 + (s2?.ey ?? 0))}</g>
          <g class="eyes-alt joy">{pixelRects(['....X....X....', '...X.X..X.X...'], { X: INK }, 0, 5 + (s2?.ey ?? 0))}</g>
        </>}
        {anim === 'angry' && !s2?.h && <rect class="flush" x="2" y="4" width="10" height="7" fill={RED} />}
        {anim && animFace(anim, s2?.ey ?? 0, color)}
        {anim === 'dance' && <g class="phones">{pixelRects(PHONES, { K: '#2B2926', P: '#7E5BB5' }, 0, 3)}</g>}
        {s2 && s2.f && layer(s2)}
        {s2?.fr && layer(s2.fr)}
        {a && a.front && <g class="acc" transform={a.hi ? 'scale(.5)' : undefined}>{pixelRects(a.rows, a.pal)}</g>}
        {mood === 'sad' && <rect class="drop" x="12" y="4" width="1" height="2" fill="#7FB2D9" />}
        {mood === 'shock' && <g class="bang">{pixelRects(['X', 'X', '.', 'X'], { X: '#D9483B' }, 13, 0)}</g>}
        {mood === 'sleep' && <g class="zzz">{pixelRects(['XXX', '.X.', 'XXX'], { X: 'var(--muted)' }, 11, 0)}</g>}
      </g>
      {anim && <ClawdFx anim={anim} color={anim === 'asleep' || anim === 'think' ? 'var(--muted, #85837B)' : color} />}
      <g class="legs">
        <g class="leg-a">{pixelRects(['..X......X....', '..X......X....'], { X: color }, 0, 11)}</g>
        <g class="leg-b">{pixelRects(['....X......X..', '....X......X..'], { X: color }, 0, 11)}</g>
      </g>
    </svg>
  );
}
