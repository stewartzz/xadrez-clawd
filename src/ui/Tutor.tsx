import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Clawd, type Mood, type ClawdAnim } from './pixel';
import { useStore, getState } from '../store';
import { sfx, tutorVoice, typeTick } from './sound';
import type { Accessory } from '../data/bots';
import { tutorLook, type Face } from '../tutor/persona';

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
  /** quantas linhas do início são "histórico" (já lidas): aparecem apagadas e sem digitar */
  keep?: number;
  /** sem o "blip" (narração curta e frequente) */
  quiet?: boolean;
  /** animação do Clawd junto com a fala (só nos tutores cuja personalidade combina; ver ANIMS_BY_PERSONA) */
  anim?: 'yay' | 'error' | 'wait';
}

/** Quais tutores fazem cada animação: o Gentil e o Animado vibram com acerto; o Zen não se abala com erro... */
const ANIMS_BY_PERSONA: Record<string, ClawdAnim[]> = {
  gentil: ['yay', 'error', 'wait'],
  animado: ['yay', 'error', 'wait'],
  bravo: ['error', 'wait'],
  sarcastico: ['wait', 'error'],
  lorde: ['wait'],
  zen: ['yay'],
};

/** Junta a mensagem nova embaixo da anterior, como um terminal que rola (o histórico fica apagado). */
export function appendMsg(prev: TutorMsg | null, next: TutorMsg, maxOld = 8): TutorMsg {
  if (!prev || !prev.lines.length) return next;
  const old = prev.lines.slice(-maxOld);
  return { ...next, lines: [...old, ...next.lines], keep: old.length, instant: next.instant };
}

/** Tempo (ms) para digitar e ler as linhas novas de uma mensagem. */
export function readingTime(msg: TutorMsg, typeSpeed: number): number {
  const chars = msg.lines.slice(msg.keep ?? 0).reduce((n, l) => n + l.replace(/[{}*~]/g, '').length + 1, 0);
  const typing = msg.instant || typeSpeed <= 0 ? 0 : (chars * Math.max(8, typeSpeed)) / Math.max(1, Math.round(16 / Math.max(1, typeSpeed)));
  return typing + Math.min(2600, Math.max(700, chars * 30));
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

/** Identidade da fala pelo conteúdo: a tela redesenha (minimizar, rolar, salvar...) e cria um objeto novo
 *  com o mesmo texto — isso não pode fazer o tutor digitar de novo nem tocar o som outra vez. */
export const msgSig = (m: TutorMsg | null | undefined) => m ? JSON.stringify([m.file, m.mood, m.lines, m.instant, m.keep, m.quiet, m.anim]) : '';

const PREFIX: Record<string, string> = { prompt: '$', warn: '!', good: '+', ask: '?' };

export function Bubble({ msg, onDone, onSkip, onTick, tail = 'left' }: { msg: TutorMsg; onDone?: () => void; onSkip?: () => void; onTick?: () => void; tail?: 'left' | 'bottom' | 'none' }) {
  const { typeSpeed: speed, typeTicks: ticks = 'word' } = useStore().settings;
  const sig = msgSig(msg);
  const parsed = useMemo(() => msg.lines.map(tokenize), [sig]);
  const lineLen = (l: { toks: Tok[] }) => l.toks.reduce((a, t) => a + t.text.length, 0) + 1;
  const total = useMemo(() => parsed.reduce((n, l) => n + lineLen(l), 0), [parsed]);
  // linhas de histórico já aparecem prontas; a digitação continua a partir delas
  const kept = useMemo(() => parsed.slice(0, msg.keep ?? 0).reduce((n, l) => n + lineLen(l), 0), [parsed, msg.keep]);
  const [shown, setShown] = useState(msg.instant ? total : kept);
  const timer = useRef(0);
  const codeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // texto instantâneo: um tique só
    if (msg.instant || speed <= 0) { setShown(total); if (!msg.instant && onTick && total > kept && ticks !== 'off') onTick(); onDone?.(); return; }
    setShown(kept);
    let n = kept;
    const flat = parsed.map((l) => l.toks.map((t) => t.text).join('') + '\n').join('');
    const step = Math.max(1, Math.round(16 / Math.max(1, speed)));
    clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      const before = n;
      n += step;
      setShown(n);
      if (onTick && n < total && ticks !== 'off') {
        if (ticks === 'letter') { if (Math.floor(n / 2) > Math.floor(before / 2)) onTick(); } // a cada 2 letras
        else {
          // a cada palavra: quando começa uma palavra nova
          for (let i = before; i < n; i++) if (/\S/.test(flat[i] ?? '') && (i === 0 || /\s/.test(flat[i - 1]))) { onTick(); break; }
        }
      }
      if (n >= total) { clearInterval(timer.current); onDone?.(); }
    }, Math.max(8, speed));
    return () => clearInterval(timer.current);
  }, [sig]);

  const done = shown >= total;
  // o balão tem altura máxima: acompanha a última linha, como um terminal
  useLayoutEffect(() => { const el = codeRef.current; if (el) el.scrollTop = el.scrollHeight; }, [shown, sig]);
  let budget = shown;
  return (
    <div class={`bubble tail-${tail}`} onClick={() => { if (!done) { clearInterval(timer.current); setShown(total); onDone?.(); } onSkip?.(); }}>
      <div class="bubble-bar">
        <i /><i /><i />
        <span>{msg.file ?? 'clawd.tutor'}</span>
      </div>
      <div class="bubble-code" ref={codeRef}>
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
            <div key={i} class={`ln ln-${l.kind}${i < (msg.keep ?? 0) ? ' ln-old' : ''}`}>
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

/** Clawd + balão. Sem cor/acessório: usa a aparência do tutor (personalidade + skin dos Ajustes).
 *  role="narrator": o Clawd narrador, de microfone. */
export function Tutor({ msg, color, acc, face, role = 'tutor', label, layout = 'row', sound = true, class: cls = '', onSkip }: {
  msg: TutorMsg | null; color?: string; acc?: Accessory; face?: Face; role?: 'tutor' | 'narrator'; label?: string; layout?: 'row' | 'stack'; sound?: boolean; class?: string; onSkip?: () => void;
}) {
  const [talking, setTalking] = useState(false);
  useStore(); // redesenha quando a personalidade/skin muda
  const sig = msgSig(msg);
  const look = role === 'narrator' ? { color: '#D97757', acc: 'mic' as Accessory, face: 'normal' as Face } : tutorLook();
  useEffect(() => {
    if (!msg) return;
    setTalking(!msg.instant);
    if (sound && !msg.instant && !msg.quiet && !(role === 'tutor' && !color && tutorVoice(getState().settings.persona, msg.mood ?? 'idle'))) sfx.blip();
  }, [sig]);
  // a animação só vale para o tutor (não para o narrador nem bots) e se combina com a personalidade
  const anim = role === 'tutor' && !color && msg?.anim && (ANIMS_BY_PERSONA[getState().settings.persona] ?? []).includes(msg.anim) ? msg.anim : undefined;
  const animKey = useMemo(() => Math.random(), [sig]);
  const tick = sound && role === 'tutor' && !color && msg && !msg.quiet ? () => typeTick(getState().settings.persona) : undefined;
  return (
    <div class={`tutor tutor-${layout} tutor-role-${role} ${cls}`} style={role === 'tutor' ? { '--who': color ?? look.color } : undefined}>
      <div class="tutor-sprite">
        <Clawd mood={msg?.mood ?? 'idle'} talking={talking && !anim} anim={anim} color={color ?? look.color} acc={acc ?? look.acc} face={face ?? (color ? 'normal' : look.face)} key={anim ? `${anim}-${animKey}` : 'still'} />
        {label && <span class="tutor-label">{label}</span>}
      </div>
      {msg && <Bubble msg={msg} tail={layout === 'row' ? 'left' : 'bottom'} onDone={() => setTalking(false)} onSkip={onSkip} onTick={tick} />}
    </div>
  );
}
