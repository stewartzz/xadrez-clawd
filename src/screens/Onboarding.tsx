import { useMemo, useState } from 'preact/hooks';
import { update } from '../store';
import { Tutor, type TutorMsg } from '../ui/Tutor';
import { go, ThemeToggle } from '../ui/common';
import { AccountCard } from '../ui/Account';

const LEVELS = [
  { r: 250, label: 'Nunca joguei', desc: 'Vamos começar do zero: como as peças andam.', start: 'licao/tabuleiro' },
  { r: 500, label: 'Sei as regras', desc: 'Sei mexer as peças, mas perco peças à toa.', start: 'aprender' },
  { r: 800, label: 'Jogo de vez em quando', desc: 'Conheço xeque-mate, roque, um pouco de tática.', start: 'jogar' },
  { r: 1100, label: 'Jogo bastante', desc: 'Conheço aberturas e táticas comuns.', start: 'jogar' },
  { r: 1500, label: 'Jogo online/clube', desc: 'Tenho rating 1400+ em sites de xadrez.', start: 'jogar' },
];

export function Onboarding() {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [login, setLogin] = useState(false);
  // o "olá, mundo!" vira "olá, <nome>!" enquanto a pessoa digita (sem redigitar o balão a cada tecla)
  const nm = name.trim().replace(/[{}*~]/g, '');
  const msgs: TutorMsg[] = useMemo(() => [
    { file: 'ola.ts', mood: 'happy', instant: !!nm, lines: [nm ? `> olá, *${nm}*! eu sou o *Clawd*.` : '> olá, mundo! eu sou o *Clawd*.', '// vou ser seu tutor de xadrez.', '// dou dicas, comento as partidas e', '// explico seus erros (sem bronca).'] },
    { file: 'perfil.ts', mood: 'think', lines: [nm ? `? prazer, *${nm}*! como você joga hoje?` : '? como você joga hoje?', '// isso ajusta seu Elo inicial e', '// o primeiro passo da sua trilha.'] },
  ], [nm]);
  function finish(l: typeof LEVELS[number]) {
    update((s) => {
      s.name = name.trim();
      s.rating = l.r; s.rd = 300;
      s.puzzleRating = Math.max(400, l.r + 200); s.puzzleRd = 300;
      s.onboarded = true;
      s.ratingHistory = [{ t: Date.now(), r: l.r }];
    });
    // veio por um convite (link de sala online): entra direto na sala
    if (!/^#\/online\//.test(location.hash)) go(l.start);
  }
  const invited = /^#\/online\/./.test(location.hash);
  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: '6vh 16px 40px', position: 'relative' }}>
      <div style={{ position: 'absolute', top: 14, right: 16 }}><ThemeToggle /></div>
      <div class="kicker fade-in">xadrez · com o clawd</div>
      <h1 class="fade-in d1" style={{ margin: '8px 0 22px' }}>Vamos te transformar num <em style={{ color: 'var(--clay-d)' }}>bom jogador</em> de xadrez.</h1>
      {invited && <div class="pixel-note small fade-in d1" style={{ marginBottom: 14 }}><span style={{ color: 'var(--gold)' }}>// convite:</span> alguém te chamou para uma partida online! Diga seu nome e seu nível: depois disso você entra direto na sala.</div>}
      <Tutor msg={msgs[step]} class="fade-in d2" />
      {step === 0 && (
        <div class="card fade-in d3" style={{ marginTop: 22 }}>
          <label class="small muted" for="nm">Como posso te chamar?</label>
          <div class="row" style={{ marginTop: 8 }}>
            <input id="nm" type="text" value={name} maxLength={24} placeholder="Seu nome (opcional)" onInput={(e) => setName((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && setStep(1)} />
            <button class="btn primary" onClick={() => setStep(1)}>Continuar</button>
          </div>
          <div style={{ marginTop: 14, borderTop: '1px dashed var(--line)', paddingTop: 12 }}>
            {login
              ? <AccountCard compact onDone={() => go('')} />
              : <button class="btn sm ghost" onClick={() => setLogin(true)}>Já tenho conta: entrar</button>}
          </div>
        </div>
      )}
      {step === 1 && (
        <div class="grid fade-in d3" style={{ marginTop: 22 }}>
          {LEVELS.map((l) => (
            <button key={l.r} class="card hover" style={{ textAlign: 'left', display: 'flex', gap: 14, alignItems: 'center' }} onClick={() => finish(l)}>
              <span class="mono" style={{ fontSize: 20, fontWeight: 600, color: 'var(--clay-d)', minWidth: 58 }}>~{l.r}</span>
              <span><b>{l.label}</b><br /><span class="muted small">{l.desc}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
