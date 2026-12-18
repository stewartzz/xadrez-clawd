// Treino do dia: as três missões de hoje (feitas a partir dos seus erros), o bônus, a sequência
// e o plano da semana com o baú. O cartãozinho do Início (DailyCard) mostra o mesmo resumido.
import { useEffect } from 'preact/hooks';
import { Px } from '../ui/px';
import { useStore, getState, today, type State } from '../store';
import {
  ALL_DONE_BONUS, WEEK_CHEST, WEEK_GOAL, allId, claimAll, claimMission, claimWeek, claimed, daysDone, ensurePlan, isDone, makePlan,
  missionId, missionRoute, missionText, progressOf, trainStreak, weekDays, weekId, type DailyPlan, type Mission,
} from '../data/daily';
import { THEMES, themeName } from '../data/themes';
import { Tutor } from '../ui/Tutor';
import { CoinIcon } from '../ui/Coins';
import { go, Icon } from '../ui/common';

const KIND_ICON: Record<Mission['kind'], string> = { review: 'retry', analyze: 'search', puzzles: 'puzzle', theme: 'target', game: 'play', lesson: 'learn', journey: 'map' };
const WD = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

/** O plano de hoje (guarda na primeira vez do dia). */
export function useDaily(): { s: State; plan: DailyPlan } {
  const s = useStore();
  const day = today();
  const fresh = s.daily?.day === day && s.daily.missions?.length;
  useEffect(() => { if (!fresh) ensurePlan(getState()); }, [fresh, day]);
  return { s, plan: fresh ? s.daily! : makePlan(s, day) };
}

function MissionRow({ s, plan, i, compact }: { s: State; plan: DailyPlan; i: number; compact?: boolean }) {
  const m = plan.missions[i];
  const p = Math.min(m.n, progressOf(s, m, plan.day));
  const done = p >= m.n, got = claimed(s, missionId(plan.day, i));
  const t = missionText(m);
  return (
    <div class={`td-m${done ? ' done' : ''}${got ? ' got' : ''}${compact ? ' compact' : ''}`}>
      <span class="td-ic"><Icon name={got ? 'check' : KIND_ICON[m.kind]} /></span>
      <span class="grow td-txt">
        <b>{t.title}</b>
        {!compact && <small>{t.sub}</small>}
        <span class="td-bar"><i style={{ width: `${(p / m.n) * 100}%` }} /></span>
      </span>
      <span class="td-act">
        {got ? <span class="td-ok">feito</span>
          : done ? <button class="btn primary sm" onClick={() => claimMission(getState(), plan, i)}><CoinIcon /> +{m.coins}</button>
          : <button class="btn sm" onClick={() => go(missionRoute(m))}>{compact ? `${p}/${m.n}` : 'Ir'} →</button>}
      </span>
    </div>
  );
}

function BonusRow({ s, plan }: { s: State; plan: DailyPlan }) {
  const allClaimed = plan.missions.every((_, i) => claimed(s, missionId(plan.day, i)));
  const got = claimed(s, allId(plan.day));
  return (
    <div class={`td-bonus${got ? ' got' : allClaimed ? ' ready' : ''}`}>
      <span class="td-chest" aria-hidden="true"><Px n={got ? 'confetti' : 'gift'} /></span>
      <span class="grow">
        <b>{got ? 'Treino de hoje completo!' : 'Feche as três missões'}</b>
        <small>{got ? 'volte amanhã para manter a sequência' : `bônus de ${ALL_DONE_BONUS} moedas e +1 dia na sequência`}</small>
      </span>
      {!got && allClaimed && <button class="btn primary sm" onClick={() => claimAll(getState(), plan)}><CoinIcon /> +{ALL_DONE_BONUS}</button>}
      {!got && !allClaimed && <span class="mono small muted">+{ALL_DONE_BONUS}</span>}
    </div>
  );
}

/** Cartão do Início. */
export function DailyCard() {
  const { s, plan } = useDaily();
  const nDone = plan.missions.filter((m) => isDone(s, m, plan.day)).length;
  const streak = trainStreak(s);
  return (
    <section class="card td-card fade-in">
      <div class="td-head">
        <a href="#/treino" class="grow td-title"><span class="td-kick">Treino do dia · {nDone}/{plan.missions.length}</span><b>Foco da semana: {themeName(plan.focus)}</b></a>
        {streak > 0 && <span class="td-streak" title="dias seguidos com o treino completo"><Px n="fire" /> {streak}</span>}
        <a class="btn sm" href="#/treino">Plano da semana →</a>
      </div>
      {plan.missions.map((_, i) => <MissionRow key={i} s={s} plan={plan} i={i} compact />)}
      {(claimed(s, allId(plan.day)) || plan.missions.every((_, i) => claimed(s, missionId(plan.day, i)))) && <BonusRow s={s} plan={plan} />}
    </section>
  );
}

export function Daily() {
  const { s, plan } = useDaily();
  const week = plan.week;
  const days = weekDays(week);
  const nWeek = daysDone(s, week);
  const chestGot = claimed(s, weekId(week));
  const streak = trainStreak(s);
  const tip = THEMES[plan.focus]?.tip;
  const nDone = plan.missions.filter((m) => isDone(s, m, plan.day)).length;
  return (
    <div class="td-page">
      <div class="section-title" style={{ marginTop: 0 }}>
        <h1 style={{ fontSize: 34 }}>Treino do dia</h1>
        <span class="muted">{streak > 0 ? <><Px n="fire" /> {streak} {streak === 1 ? 'dia' : 'dias'} seguidos</> : 'complete as três para começar a sequência'}</span>
      </div>
      <Tutor msg={{
        file: 'treino.ts', mood: nDone === plan.missions.length ? 'cheer' : 'happy',
        lines: [
          nDone === plan.missions.length ? '+ missões de hoje feitas!' : `> hoje: ${plan.missions.length - nDone} ${plan.missions.length - nDone === 1 ? 'missão' : 'missões'} pela frente.`,
          `> foco da semana: *${themeName(plan.focus)}*`,
          `// por quê: ${plan.why}.`,
          ...(tip ? [`// dica: ${tip}`] : []),
          '// as missões mudam todo dia, a partir dos seus erros.',
        ],
      }} />
      <div class="td-list">
        {plan.missions.map((_, i) => <MissionRow key={i} s={s} plan={plan} i={i} />)}
        <BonusRow s={s} plan={plan} />
      </div>

      <div class="section-title"><h2>Plano da semana</h2><span class="muted small">{nWeek}/{WEEK_GOAL} dias completos</span></div>
      <div class="card td-week">
        <div class="td-days">
          {days.map((d, i) => {
            const ok = claimed(s, allId(d)), isToday = d === plan.day, past = d < plan.day;
            return (
              <div key={d} class={`td-day${ok ? ' ok' : ''}${isToday ? ' today' : ''}${past && !ok ? ' miss' : ''}`}>
                <small>{WD[i]}</small>
                <span>{ok ? '✓' : isToday ? '•' : Number(d.slice(8))}</span>
              </div>
            );
          })}
        </div>
        <div class={`td-bonus week${chestGot ? ' got' : nWeek >= WEEK_GOAL ? ' ready' : ''}`}>
          <span class="td-chest" aria-hidden="true"><Px n={chestGot ? 'trophy' : 'chest'} /></span>
          <span class="grow">
            <b>{chestGot ? 'Baú da semana aberto!' : 'Baú da semana'}</b>
            <small>{chestGot ? 'semana que vem tem outro' : `feche o treino em ${WEEK_GOAL} dias desta semana`}</small>
            <span class="td-bar"><i style={{ width: `${Math.min(1, nWeek / WEEK_GOAL) * 100}%` }} /></span>
          </span>
          {!chestGot && nWeek >= WEEK_GOAL ? <button class="btn primary sm" onClick={() => claimWeek(getState(), week)}><CoinIcon /> +{WEEK_CHEST}</button>
            : !chestGot && <span class="mono small muted">+{WEEK_CHEST}</span>}
        </div>
        <p class="small muted" style={{ marginTop: 10 }}>
          Como funciona: a 1ª missão vem dos erros das suas partidas (o baralho de <a href="#/puzzles/erros">Meus erros</a>; quando não tem erro para revisar, é analisar uma partida, que é onde eu acho os erros). A 2ª é o foco da semana: o tema de puzzle em que você mais erra. A 3ª muda todo dia (uma partida, uma aula, uma fase da Jornada...).
        </p>
      </div>
    </div>
  );
}
