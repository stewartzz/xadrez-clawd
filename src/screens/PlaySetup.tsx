import { useState } from 'preact/hooks';
import { useStore, update, newId, expected } from '../store';
import { BOTS, botById } from '../data/bots';
import { Clawd } from '../ui/pixel';
import { go, Seg, toast } from '../ui/common';
import { START_FEN } from '../chess/util';
import { useRoute } from '../ui/common';
import { finishGame } from '../chess/session';
import { PlayTabs } from './Online';

const CLOCKS = [
  { v: 'none', label: 'Sem relógio', base: 0, inc: 0 },
  { v: '30+0', label: '30 min', base: 30, inc: 0 },
  { v: '15+10', label: '15+10', base: 15, inc: 10 },
  { v: '10+0', label: '10 min', base: 10, inc: 0 },
  { v: '5+3', label: '5+3', base: 5, inc: 3 },
];

export function PlaySetup() {
  const s = useStore();
  const route = useRoute();
  const recommended = BOTS.find((b) => b.elo >= s.rating - 120 && !(s.botStats[b.id]?.w > 0)) ?? BOTS[BOTS.length - 1];
  const [sel, setSel] = useState(route[1] ? botById(route[1]).id : recommended.id);
  const [color, setColor] = useState<'w' | 'b' | 'r'>('w');
  const [mode, setMode] = useState<'coach' | 'rated'>(s.rd > 200 ? 'coach' : 'coach');
  const [clock, setClock] = useState('none');
  const bot = botById(sel);
  const rec = s.botStats[bot.id] ?? { w: 0, d: 0, l: 0 };
  const chance = Math.round(expected(s.rating, bot.elo, 60) * 100);

  function start() {
    if (s.current && !confirm('Abandonar a partida em andamento? (conta como derrota se for valendo)')) return;
    if (s.current) {
      // abandonar a partida em andamento = derrota (só muda o Elo se era valendo)
      const cur = s.current;
      finishGame(cur, cur.color === 'w' ? '0-1' : '1-0', 'abandono');
      toast(`Partida contra ${botById(cur.botId).name} abandonada.`);
    }
    const c = CLOCKS.find((x) => x.v === clock)!;
    const col = color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
    update((st) => {
      st.current = {
        id: newId(), botId: bot.id, color: col, startFen: START_FEN, moves: [], rated: mode === 'rated', coach: mode === 'coach',
        clock: c.base ? { base: c.base * 60000, inc: c.inc * 1000, w: c.base * 60000, b: c.base * 60000 } : undefined,
        hintsUsed: 0, takebacks: 0,
      };
    });
    go('partida');
  }

  return (
    <div>
      <PlayTabs active="bots" />
      <div class="kicker" style={{ marginTop: 18 }}>jogar</div>
      <h1 style={{ margin: '6px 0 6px' }}>Escolha seu adversário</h1>
      <p class="muted" style={{ maxWidth: '60ch' }}>Os bots vão do Elo 250 ao 3100. Comece pelo seu nível e suba um degrau de cada vez: vencer um bot ~100 pontos acima de você é o treino ideal.</p>

      {s.current && (
        <div class="card row wrap" style={{ marginTop: 16, borderColor: 'var(--clay)' }}>
          <span style={{ width: 40, height: 40 }}><Clawd color={botById(s.current.botId).color} acc={botById(s.current.botId).acc} /></span>
          <span class="grow">Partida em andamento contra <b>{botById(s.current.botId).name}</b> ({Math.ceil(s.current.moves.length / 2)} lances)</span>
          <button class="btn primary" onClick={() => go('partida')}>Continuar</button>
        </div>
      )}

      <div class="game-layout" style={{ marginTop: 20 }}>
        <div class="bot-ladder">
          {BOTS.map((b, i) => {
            const r = s.botStats[b.id];
            return (
              <button key={b.id} class={`bot-card fade-in${b.id === sel ? ' on' : ''}`} style={{ animationDelay: `${i * 18}ms` }} onClick={() => setSel(b.id)}>
                <div class="rec">
                  {r?.w ? <span class="medal">VENCIDO</span> : b.id === recommended.id ? <span class="medal next">DESAFIO</span> : null}
                </div>
                <Clawd color={b.color} acc={b.acc} />
                <span class="name">{b.title ? <span class="chip clay" style={{ marginRight: 6, fontSize: 10, padding: '1px 6px' }}>{b.title}</span> : null}{b.name}</span>
                <span class="elo">{b.elo} Elo</span>
              </button>
            );
          })}
        </div>

        <div class="side-col" style={{ position: 'sticky', top: 20 }}>
          <div class="card">
            <div class="bot-detail">
              <div class="big"><Clawd color={bot.color} acc={bot.acc} mood="happy" /></div>
              <div>
                <h2>{bot.name}</h2>
                <div class="row wrap" style={{ gap: 6, margin: '6px 0 8px' }}>
                  <span class="chip clay mono">{bot.elo} Elo</span>
                  {bot.title && <span class="chip">{bot.title}</span>}
                  <span class="chip">{rec.w}V · {rec.d}E · {rec.l}D</span>
                </div>
                <p class="small">{bot.bio}</p>
              </div>
            </div>
            <div class="pixel-note small" style={{ marginTop: 14 }}>
              <span style={{ color: 'var(--gold)' }}>// como vencer:</span> {bot.tip}
            </div>
            <p class="small muted" style={{ marginTop: 10 }}>Sua chance estimada: <b class="mono">{chance}%</b></p>
          </div>

          <div class="card">
            <div class="small muted" style={{ marginBottom: 6 }}>Modo</div>
            <Seg value={mode} onChange={setMode} options={[{ v: 'coach', label: '🎓 Treino com tutor' }, { v: 'rated', label: '🏆 Valendo Elo' }]} />
            <p class="small muted" style={{ marginTop: 8 }}>
              {mode === 'coach' ? 'O Clawd comenta, avisa quando você vai errar feio, dá dicas e deixa voltar lances. Não muda seu Elo.' : 'Sem dicas nem voltar lance. O resultado muda seu Elo. A análise fica disponível no fim.'}
            </p>
            <div class="small muted" style={{ margin: '14px 0 6px' }}>Cor</div>
            <Seg value={color} onChange={setColor} options={[{ v: 'w', label: '♔ Brancas' }, { v: 'r', label: 'Aleatório' }, { v: 'b', label: '♚ Pretas' }]} />
            <div class="small muted" style={{ margin: '14px 0 6px' }}>Relógio</div>
            <Seg value={clock} onChange={setClock} options={CLOCKS.map((c) => ({ v: c.v, label: c.label }))} />
            <button class="btn primary lg block" style={{ marginTop: 18 }} onClick={start}>Jogar contra {bot.name}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
