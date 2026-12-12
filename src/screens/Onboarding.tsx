import { useMemo, useState } from 'preact/hooks';
import { getState, update, useStore } from '../store';
import { Tutor, type TutorMsg } from '../ui/Tutor';
import { go, ThemeToggle } from '../ui/common';
import { AccountCard, useCloud } from '../ui/Account';
import { LookPicker } from './Online';

const LEVELS = [
  { r: 250, label: 'Nunca joguei', desc: 'Vamos começar do zero: como as peças andam.', start: 'licao/tabuleiro' },
  { r: 500, label: 'Sei as regras', desc: 'Sei mexer as peças, mas perco peças à toa.', start: 'aprender' },
  { r: 800, label: 'Jogo de vez em quando', desc: 'Conheço xeque-mate, roque, um pouco de tática.', start: 'jogar' },
  { r: 1100, label: 'Jogo bastante', desc: 'Conheço aberturas e táticas comuns.', start: 'jogar' },
  { r: 1500, label: 'Jogo online/clube', desc: 'Tenho rating 1400+ em sites de xadrez.', start: 'jogar' },
];

/**
 * Primeira vez no app: 1) entrar ou criar conta, 2) nick e Clawd, 3) nível.
 * Quem entra numa conta que já passou por aqui pula o resto: o save da conta
 * chega com "onboarded" e o app abre direto.
 */
export function Onboarding() {
  const s = useStore();
  const c = useCloud();
  // já logado (fechou o app no meio do cadastro): continua do nick
  const [step, setStep] = useState(c.session ? 1 : 0);
  const nm = s.name.trim().replace(/[{}*~]/g, '');
  const msgs: TutorMsg[] = useMemo(() => [
    { file: 'ola.ts', mood: 'happy', lines: ['> olá, mundo! eu sou o *Clawd*.', '// vou ser seu tutor de xadrez.', '// primeiro: crie sua conta (ou entre).', '// assim seu progresso vai junto pra', '// qualquer aparelho: PC, celular, APK.'] },
    { file: 'nick.ts', mood: 'happy', instant: !!nm, lines: [nm ? `> prazer, *${nm}*!` : '? como quer ser chamado?', '// esse é o seu nick: é o nome que', '// aparece pros outros no online.', '// e escolha a cor do seu Clawd.'] },
    { file: 'perfil.ts', mood: 'think', lines: [nm ? `? e aí, *${nm}*, como você joga hoje?` : '? como você joga hoje?', '// isso ajusta seu Elo inicial e', '// o primeiro passo da sua trilha.'] },
  ], [nm]);
  function finish(l: typeof LEVELS[number]) {
    update((st) => {
      st.name = st.name.trim();
      st.rating = l.r; st.rd = 300;
      st.puzzleRating = Math.max(400, l.r + 200); st.puzzleRd = 300;
      st.onboarded = true;
      st.ratingHistory = [{ t: Date.now(), r: l.r }];
    });
    // veio por um convite (link de sala online): entra direto na sala
    if (!/^#\/online\//.test(location.hash)) go(l.start);
  }
  function loggedIn() {
    // conta antiga já configurada: o save dela já trouxe tudo
    if (!getState().onboarded) setStep(1);
    else if (!/^#\/online\//.test(location.hash)) go('');
  }
  const invited = /^#\/online\/./.test(location.hash);
  const nickOk = s.name.trim().length > 0;
  return (
    <div class="onboard" style={{ maxWidth: 720, margin: '0 auto', padding: '6vh 16px 40px', position: 'relative' }}>
      <div style={{ position: 'absolute', top: 14, right: 16 }}><ThemeToggle /></div>
      <div class="kicker fade-in">xadrez · com o clawd</div>
      <h1 class="fade-in d1" style={{ margin: '8px 0 22px' }}>Vamos te transformar num <em style={{ color: 'var(--clay-d)' }}>bom jogador</em> de xadrez.</h1>
      {invited && <div class="pixel-note small fade-in d1" style={{ marginBottom: 14 }}><span style={{ color: 'var(--gold)' }}>// convite:</span> alguém te chamou para uma partida online! Entre na sua conta (ou crie uma), escolha seu nick e seu nível: depois disso você entra direto na sala.</div>}
      <div class="onb-steps fade-in d1" aria-label={`passo ${step + 1} de 3`}>
        {['Conta', 'Nick', 'Nível'].map((t, i) => <span key={t} class={i < step ? 'done' : i === step ? 'on' : ''}><i>{i < step ? '✓' : i + 1}</i>{t}</span>)}
      </div>
      <Tutor key={step} msg={msgs[step]} class="fade-in d2" />
      {step === 0 && (
        <div class="card fade-in d3" style={{ marginTop: 22 }}>
          <AccountCard start="up" onDone={loggedIn} />
          <div style={{ marginTop: 14, borderTop: '1px dashed var(--line)', paddingTop: 10, textAlign: 'center' }}>
            <button class="btn sm ghost" onClick={() => setStep(1)}>Agora não: jogar sem conta</button>
            <div class="small muted" style={{ marginTop: 4 }}>Sem conta o progresso fica só neste aparelho. Dá para criar a conta depois em Ajustes.</div>
          </div>
        </div>
      )}
      {step === 1 && (
        <div class="fade-in d3" style={{ marginTop: 22 }}>
          <LookPicker label="Seu nick" />
          <div class="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
            {!c.session ? <button class="btn ghost" onClick={() => setStep(0)}>← Voltar</button> : <span />}
            <button class="btn primary" disabled={!nickOk} onClick={() => setStep(2)}>Continuar</button>
          </div>
        </div>
      )}
      {step === 2 && (
        <div class="fade-in d3" style={{ marginTop: 22 }}>
          <div class="grid">
            {LEVELS.map((l) => (
              <button key={l.r} class="card hover" style={{ textAlign: 'left', display: 'flex', gap: 14, alignItems: 'center' }} onClick={() => finish(l)}>
                <span class="mono" style={{ fontSize: 20, fontWeight: 600, color: 'var(--clay-d)', minWidth: 58 }}>~{l.r}</span>
                <span><b>{l.label}</b><br /><span class="muted small">{l.desc}</span></span>
              </button>
            ))}
          </div>
          <button class="btn ghost" style={{ marginTop: 14 }} onClick={() => setStep(1)}>← Voltar</button>
        </div>
      )}
    </div>
  );
}
