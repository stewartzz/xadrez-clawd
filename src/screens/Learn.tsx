import { useStore } from '../store';
import { CHAPTERS, nextLesson } from '../data/lessons';
import { go, Icon } from '../ui/common';
import { PixelStar } from '../ui/pixel';
import { pieceSvg } from '../ui/pieces';
import { Tutor } from '../ui/Tutor';

export function LessonIcon({ icon }: { icon: string }) {
  if ('pnbrqk'.includes(icon) && icon.length === 1) return <span class="pc" style={{ width: '100%', height: '100%', display: 'block' }} dangerouslySetInnerHTML={{ __html: pieceSvg('w', icon) }} />;
  return <span style={{ color: 'var(--clay)', width: '80%', height: '80%', display: 'block' }}><Icon name={icon} /></span>;
}

export function Learn() {
  const s = useStore();
  const next = nextLesson(s.lessons);
  const total = CHAPTERS.reduce((n, c) => n + c.lessons.length, 0);
  const done = Object.keys(s.lessons).length;
  return (
    <div>
      <div class="hero" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div>
          <div class="kicker">aprender</div>
          <h1 style={{ margin: '6px 0 8px' }}>A trilha</h1>
          <p class="muted">Do primeiro lance ao nível de clube. Cada aula tem exercícios no tabuleiro; complete-as em ordem ou pule para o que precisa.</p>
          <div class="progress" style={{ marginTop: 16 }}><i style={{ width: `${(done / total) * 100}%` }} /></div>
          <p class="small muted" style={{ marginTop: 6 }}>{done} de {total} aulas concluídas</p>
        </div>
        {next && <div><Tutor msg={{ file: 'trilha.ts', mood: 'happy', lines: ['> próxima aula:', `// *${next.title}* — ${next.sub}`], actions: [{ label: 'começar()', onClick: () => go('licao/' + next.id) }] }} /></div>}
      </div>
      <div class="lesson-path" style={{ marginTop: 20 }}>
        {CHAPTERS.map((c, ci) => {
          const cdone = c.lessons.filter((l) => s.lessons[l.id]).length;
          return (
            <section key={c.id} class="chapter fade-in" style={{ animationDelay: `${ci * 40}ms` }}>
              <h2><span class="ch-no">{String(ci + 1).padStart(2, '0')}</span>{c.title}<span class="small muted" style={{ fontFamily: 'var(--sans)', fontWeight: 500, marginLeft: 'auto' }}>{cdone}/{c.lessons.length}</span></h2>
              <p class="muted small" style={{ marginTop: 4 }}>{c.desc}</p>
              <div class="lesson-grid">
                {c.lessons.map((l) => {
                  const st = s.lessons[l.id] ?? 0;
                  return (
                    <button key={l.id} class={`lesson-card${st ? ' done' : ''}`} onClick={() => go('licao/' + l.id)} style={next?.id === l.id ? { borderColor: 'var(--clay)' } : undefined}>
                      <span class="li"><LessonIcon icon={l.icon} /></span>
                      <span class="grow">
                        <b>{l.title}</b>
                        <small>{l.sub}</small>
                        <span class="stars">{[1, 2, 3].map((i) => <PixelStar key={i} filled={st >= i} />)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
