import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Clawd, type Mood } from './pixel';
import { useStore } from '../store';
import { sfx } from './sound';
import type { Accessory } from '../data/bots';

export interface TutorAction { label: string; onClick: () => void; kind?: 'primary' | 'ghost' }
export interface TutorMsg {
  /** nome do "arquivo" no topo do balão, ex.: tutor.ts */
  file?: string;
  mood?: Mood;
  /** linhas: '//' comentário, '>' prompt, '!' alerta, '+' acerto, '?' pergunta. Marcação: {lance}, *ênfase*, ~apagado~ */
  lines: string[];
  actions?: TutorAction[];
  /** sem animação de digitação */
  instant?: boolean;
}

interface Tok { text: string; cls: string }

function tokenize(line: string): { kind: string; toks: Tok[] } {
  let kind = 'plain';
  let body = line;
  if (line.startsWith('//')) { kind = 'comment'; body = line; }
  else if (line.startsWith('> ')) { kind = 'prompt'; body = line.slice(2); }
  else if (line.startsWith('! ')) { kind = 'warn'; body = line.slice(2); }
  else if (line.startsWith('+ ')) { kind = 'good'; body = line.slice(2); }
  else if (line.startsWith('? ')) { kind = 'ask'; body = line.slice(2); }
  const toks: Tok[] = [];
  const re = /\{([^}]+)\}|\*([^*]+)\*|~([^~]+)~|(?<![\w.])([+-]?\d+(?:[.,]\d+)?%?)(?![\w])/g;
  let last = 0; let m: RegExpExecArray | null;
  // comentários: só lances {..} e ênfase *..* são destacados; o resto fica apagado
  const base = kind === 'comment' ? 'tk-comment' : '';
  while ((m = re.exec(body))) {
    if (kind === 'comment' && m[4]) continue;
    if (m.index > last) toks.push({ text: body.slice(last, m.index), cls: base });
    if (m[1]) toks.push({ text: m[1], cls: 'tk-move' });
    else if (m[2]) toks.push({ text: m[2], cls: kind === 'comment' ? 'tk-em tk-comment-em' : 'tk-em' });
    else if (m[3]) toks.push({ text: m[3], cls: kind === 'comment' ? base : 'tk-muted' });
    else if (m[4]) toks.push({ text: m[4], cls: 'tk-num' });
    last = m.index + m[0].length;
  }
  if (last < body.length) toks.push({ text: body.slice(last), cls: base });
  return { kind, toks };
}

const PREFIX: Record<string, string> = { prompt: '$', warn: '!', good: '+', ask: '?' };

export function Bubble({ msg, onDone, tail = 'left' }: { msg: TutorMsg; onDone?: () => void; tail?: 'left' | 'bottom' | 'none' }) {
  const speed = useStore().settings.typeSpeed;
  const parsed = useMemo(() => msg.lines.map(tokenize), [msg]);
  const total = useMemo(() => parsed.reduce((n, l) => n + l.toks.reduce((a, t) => a + t.text.length, 0) + 1, 0), [parsed]);
  const [shown, setShown] = useState(msg.instant ? total : 0);
  const timer = useRef(0);

  useEffect(() => {
    if (msg.instant || speed <= 0) { setShown(total); onDone?.(); return; }
    setShown(0);
    let n = 0;
    const step = Math.max(1, Math.round(16 / Math.max(1, speed)));
    clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      n += step;
      setShown(n);
      if (n >= total) { clearInterval(timer.current); onDone?.(); }
    }, Math.max(8, speed));
    return () => clearInterval(timer.current);
  }, [msg, total]);

  const done = shown >= total;
  let budget = shown;
  return (
    <div class={`bubble tail-${tail}`} onClick={() => { if (!done) { clearInterval(timer.current); setShown(total); onDone?.(); } }}>
      <div class="bubble-bar">
        <i /><i /><i />
        <span>{msg.file ?? 'clawd.tutor'}</span>
      </div>
      <div class="bubble-code">
        {parsed.map((l, i) => {
          if (budget <= 0 && i > 0) return null;
          const out: preact.JSX.Element[] = [];
          for (const [j, t] of l.toks.entries()) {
            if (budget <= 0) break;
            const txt = t.text.slice(0, budget);
            budget -= txt.length;
            out.push(<span key={j} class={t.cls}>{txt}</span>);
          }
          budget -= 1;
          const isLast = budget < 0 || i === parsed.length - 1;
          return (
            <div key={i} class={`ln ln-${l.kind}`}>
              <span class="gutter">{i + 1}</span>
              {PREFIX[l.kind] && <span class="pfx">{PREFIX[l.kind]}</span>}
              <span class="txt">{out}{isLast && <span class={`cursor${done ? ' blink' : ''}`} />}</span>
            </div>
          );
        })}
      </div>
      {done && msg.actions && msg.actions.length > 0 && (
        <div class="bubble-actions">
          {msg.actions.map((a, i) => (
            <button key={i} class={`pbtn ${a.kind === 'ghost' ? 'ghost' : ''}`} onClick={(e) => { e.stopPropagation(); a.onClick(); }}>{a.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Clawd + balão. */
export function Tutor({ msg, color, acc, layout = 'row', sound = true, class: cls = '' }: {
  msg: TutorMsg | null; color?: string; acc?: Accessory; layout?: 'row' | 'stack'; sound?: boolean; class?: string;
}) {
  const [talking, setTalking] = useState(false);
  useEffect(() => {
    if (!msg) return;
    setTalking(!msg.instant);
    if (sound && !msg.instant) sfx.blip();
  }, [msg]);
  return (
    <div class={`tutor tutor-${layout} ${cls}`}>
      <div class="tutor-sprite">
        <Clawd mood={msg?.mood ?? 'idle'} talking={talking} color={color} acc={acc} />
      </div>
      {msg && <Bubble msg={msg} tail={layout === 'row' ? 'left' : 'bottom'} onDone={() => setTalking(false)} />}
    </div>
  );
}
