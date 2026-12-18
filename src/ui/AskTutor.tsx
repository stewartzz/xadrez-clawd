// "Pergunte ao tutor": o aluno escreve uma dúvida e o Clawd (com a personalidade escolhida)
// responde usando a IA, com os fatos da posição/partida que o jogo calcula.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Px } from './px';
import { askTutor, type QA } from '../sync/ask';
import { useCloud } from './Account';
import { Clawd } from './pixel';
import { tutorLook, persona } from '../tutor/persona';
import { useStore } from '../store';

/** O modelo às vezes usa **negrito** e # títulos: mostra o negrito e limpa o resto. */
function rich(t: string) {
  const clean = t.replace(/^#{1,6}\s+/gm, '').replace(/^\s*[-*]\s+/gm, '• ');
  return clean.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <b key={i}>{part.slice(2, -2)}</b> : part.replace(/\*\*/g, '')));
}

// Conversas guardadas por assunto (ex.: uma partida), enquanto o app está aberto:
// assim o papo continua quando o aluno vai da revisão para o tabuleiro de análise e volta.
type Entry = QA & { err?: boolean };
const chats = new Map<string, Entry[]>();
const opened = new Set<string>();
const contexts = new Map<string, string>();
const subs = new Map<string, Set<() => void>>();
let lastLeft: number | null = null;
/** Fatos de fundo de uma conversa (ex.: o resumo da partida), para outras telas usarem. */
export const setChatContext = (key: string, facts: string) => contexts.set(key, facts);
export const chatContext = (key: string) => contexts.get(key) ?? '';
export const chatLength = (key: string) => chats.get(key)?.length ?? 0;

export function AskTutor({ facts, placeholder = 'Ex.: por que isso é mate? dava pra ganhar mais rápido?', suggestions = [], chatKey }: {
  /** monta os fatos na hora da pergunta (posição atual, partida...) */
  facts: () => Promise<string> | string;
  placeholder?: string;
  suggestions?: string[];
  /** mesma chave = mesma conversa, mesmo trocando de tela */
  chatKey?: string;
}) {
  useStore();
  const c = useCloud();
  const [open, setOpenState] = useState(() => !!chatKey && opened.has(chatKey));
  const setOpen = (v: boolean) => { setOpenState(v); if (chatKey) { if (v) opened.add(chatKey); else opened.delete(chatKey); } };
  const [q, setQ] = useState('');
  const [log, setLogState] = useState<Entry[]>(() => (chatKey && chats.get(chatKey)) || []);
  // a resposta pode chegar depois que o aluno trocou de tela: guarda na conversa e avisa quem estiver aberto
  useEffect(() => {
    if (!chatKey) return;
    const f = () => setLogState(chats.get(chatKey) ?? []);
    let set = subs.get(chatKey);
    if (!set) subs.set(chatKey, (set = new Set()));
    set.add(f);
    return () => { set!.delete(f); };
  }, [chatKey]);
  const setLog = (f: (l: Entry[]) => Entry[]) => {
    if (!chatKey) { setLogState(f); return; }
    chats.set(chatKey, f(chats.get(chatKey) ?? []));
    subs.get(chatKey)?.forEach((g) => g());
  };
  const [busy, setBusy] = useState(false);
  const [left, setLeftState] = useState<number | null>(lastLeft);
  const setLeft = (n: number) => { lastLeft = n; setLeftState(n); };
  const listRef = useRef<HTMLDivElement>(null);
  const look = tutorLook();
  useLayoutEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [log.length, busy]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setBusy(true); setQ('');
    try {
      const f = await facts();
      const r = await askTutor(question, f, log.filter((x) => !x.err));
      setLog((l) => [...l, { q: question, a: r.answer }]);
      if (r.left != null) setLeft(r.left);
    } catch (e) {
      setLog((l) => [...l, { q: question, a: (e as Error).message, err: true }]);
    } finally { setBusy(false); }
  }

  if (!open) {
    return <button class="btn ask-open" onClick={() => setOpen(true)}><Px n="chat" />Perguntar ao tutor</button>;
  }
  return (
    <div class="ask">
      <div class="chat-head">
        <b>Pergunte ao tutor</b>
        <span class="small muted">· {persona().name.toLowerCase()}{left != null ? ` · ${left} perguntas hoje` : ''}</span>
        <span class="grow" />
        <button class="btn sm ghost" onClick={() => setOpen(false)}>Fechar</button>
      </div>
      {!c.session ? (
        <p class="small muted" style={{ margin: 0 }}>Para conversar com o tutor com IA, entre na sua conta em <a href="#/ajustes/conta">Ajustes → Conta</a>.</p>
      ) : (
        <>
          <div class="ask-list" ref={listRef}>
            {!log.length && !busy && (
              <div class="ask-empty">
                <span class="small muted">Escreva qualquer dúvida sobre esta posição, a partida ou as regras.</span>
                {suggestions.length > 0 && <div class="reactions" style={{ marginTop: 6 }}>{suggestions.map((s) => <button key={s} class="btn sm ghost" onClick={() => void send(s)}>{s}</button>)}</div>}
              </div>
            )}
            {log.map((x, i) => (
              <div key={i}>
                <div class="chat-line mine"><span class="chat-text">{x.q}</span></div>
                <div class={`ask-answer${x.err ? ' err' : ''}`}>
                  <span class="ask-avatar"><Clawd mood={x.err ? 'sad' : 'happy'} color={look.color} acc={look.acc} face={look.face} fit="auto" /></span>
                  <span class="chat-text">{x.err ? x.a : rich(x.a)}</span>
                </div>
              </div>
            ))}
            {busy && (
              <div class="ask-answer">
                <span class="ask-avatar"><Clawd mood="think" anim="think" color={look.color} acc={look.acc} face={look.face} fit="auto" /></span>
                <span class="chat-text"><span class="thinking"><i /><i /><i /></span></span>
              </div>
            )}
          </div>
          <form class="chat-form" onSubmit={(e) => { e.preventDefault(); void send(q); }}>
            <input type="text" value={q} maxLength={500} placeholder={placeholder} disabled={busy} enterKeyHint="send"
              onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
            <button class="btn sm primary" type="submit" disabled={busy || !q.trim()}>Perguntar</button>
          </form>
        </>
      )}
    </div>
  );
}
