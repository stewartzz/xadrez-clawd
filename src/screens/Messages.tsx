// Mensagens entre jogadores (fora da partida): conversas, conversa aberta e convite para jogar.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Clawd } from '../ui/pixel';
import { Icon, Modal, go, timeAgo } from '../ui/common';
import { Px } from '../ui/px';
import { TimePicker } from '../ui/TimePicker';
import { useCloud } from '../ui/Account';
import { useStore } from '../store';
import { parseClock } from '../data/clocks';
import { tcLabel } from './Online';
import { dmFind } from '../social/dmApi';
import { inviteState, preview, MAX_LEN, type DmMsg, type DmThread } from '../social/dm';
import { useInbox, loadConv, closeConv, loadOlder, sendText, sendTyping, sendInvite, answerInvite, cancelInvite, setBlocked, retry, typing } from '../social/inbox';
import { DmNotifyNudge } from '../ui/DmNotify';
import { OnlineNow } from '../ui/OnlineNow';
import { useLive } from '../social/live';

export function Messages({ peer }: { peer?: string }) {
  const cloud = useCloud();
  const ib = useInbox();
  useEffect(() => { if (peer && cloud.session) void loadConv(peer); else closeConv(); }, [peer, !!cloud.session]);
  useEffect(() => () => closeConv(), []);
  if (!cloud.session) {
    return (
      <div class="dm-empty card">
        <Px n="chat" />
        <h2>Converse com outros jogadores</h2>
        <p class="muted">Mande mensagens e convites para jogar. Para isso, entre ou crie uma conta (é rapidinho e não pede e-mail).</p>
        <a class="btn primary" href="#/ajustes/conta">Entrar ou criar conta</a>
      </div>
    );
  }
  return (
    <div class={`dm${peer ? ' dm-on' : ''}`}>
      <aside class="dm-side card">
        <h1>Mensagens</h1>
        <FindUser />
        <DmNotifyNudge />
        <OnlineNow compact onOpen={(u) => go('mensagens/' + u)} />
        <div class="dm-threads">
          {!ib.threads.length && <p class="muted small">Nenhuma conversa ainda. Procure um @usuário acima ou toque em "Mensagem" no perfil de alguém no Ranking.</p>}
          {ib.threads.map((t) => <ThreadRow key={t.username} t={t} on={t.username === peer} />)}
        </div>
      </aside>
      <section class="dm-main card">{peer ? <Conversation peer={peer.toLowerCase()} /> : <p class="muted dm-pick">Escolha uma conversa ou procure um @usuário.</p>}</section>
    </div>
  );
}

export function ThreadRow({ t, on, onOpen }: { t: DmThread; on: boolean; onOpen?: (u: string) => void }) {
  const typ = typing.isTyping(t.username);
  const live = useLive().list.some((p) => p.username === t.username);
  return (
    <a class={`dm-row${on ? ' on' : ''}${t.unread && !t.blocked ? ' unread' : ''}`} href={'#/mensagens/' + t.username} onClick={onOpen ? (e) => { e.preventDefault(); onOpen(t.username); } : undefined}>
      <span class={`dm-av${live && !t.blocked ? ' is-live' : ''}`} title={live && !t.blocked ? 'online agora' : undefined}><Clawd color={t.look.color} acc={t.look.acc} mood="idle" fit="auto" /></span>
      <span class="dm-ln">
        <b>{t.name || t.username}</b>
        <small class={typ ? 'dm-typing' : ''}>{t.blocked ? 'bloqueado' : typ ? 'digitando…' : preview(t.last)}</small>
      </span>
      <span class="dm-meta">
        <small>{timeAgo(Date.parse(t.last.at))}</small>
        {t.unread > 0 && !t.blocked && <i class="dm-badge">{t.unread}</i>}
      </span>
    </a>
  );
}

export function FindUser({ onOpen }: { onOpen?: (u: string) => void } = {}) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<{ username: string; name: string; look: any }[]>([]);
  useEffect(() => {
    const v = q.trim().replace(/^@/, '').toLowerCase();
    if (v.length < 2) { setRes([]); return; }
    const t = setTimeout(() => { dmFind(v).then(setRes).catch(() => setRes([])); }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const open = (u: string) => { setQ(''); setRes([]); if (onOpen) onOpen(u); else go('mensagens/' + u); };
  return (
    <form class="dm-find" onSubmit={(e) => { e.preventDefault(); const v = q.trim().replace(/^@/, '').toLowerCase(); if (v) open(res[0]?.username ?? v); }}>
      <input type="search" placeholder="@usuário" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Procurar @usuário" autocomplete="off" autocapitalize="none" />
      {res.length > 0 && (
        <div class="dm-sug" role="listbox">
          {res.map((r) => (
            <button key={r.username} type="button" role="option" onClick={() => open(r.username)}>
              <span class="dm-av sm"><Clawd color={r.look?.color} acc={r.look?.acc} mood="idle" fit="auto" /></span>
              <b>{r.name || r.username}</b><small>@{r.username}</small>
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

function Conversation({ peer }: { peer: string }) {
  const ib = useInbox();
  const info = ib.conv?.peer === peer ? ib.conv.info : null;
  const [inviting, setInviting] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => { setMenu(false); }, [peer]);
  const typ = typing.isTyping(peer);
  return (
    <div class="dm-conv">
      <header class="dm-head">
        <a class="btn icon ghost dm-back" href="#/mensagens" aria-label="Voltar para as conversas"><Icon name="prev" /></a>
        <span class="dm-av"><Clawd color={info?.look.color} acc={info?.look.acc} mood={typ ? 'think' : 'idle'} fit="auto" /></span>
        <div class="grow">
          <b>{info?.name || peer}</b>
          <small class={typ ? 'dm-typing' : 'muted'}>{typ ? 'digitando…' : '@' + peer}</small>
        </div>
        {!info?.blocked && <button class="btn sm primary dm-inv-btn" onClick={() => setInviting(true)} aria-label="Convidar para jogar"><Icon name="play" /><span> Convidar</span></button>}
        <div class="dm-menu">
          <button class="btn icon ghost" onClick={() => setMenu(!menu)} aria-label="Mais opções" aria-expanded={menu}>⋯</button>
          {menu && (
            <div class="dm-menu-pop" onClick={() => setMenu(false)}>
              <a href={'#/jogador/' + peer}>Ver perfil</a>
              <button type="button" onClick={() => setBlocked(peer, !info?.blocked)}>{info?.blocked ? 'Desbloquear' : 'Bloquear'}</button>
            </div>
          )}
        </div>
      </header>
      <ConvList peer={peer} />
      <ConvForm peer={peer} />
      {inviting && <InviteModal peer={peer} onClose={() => setInviting(false)} />}
    </div>
  );
}

/** As mensagens da conversa aberta (na tela de mensagens e na janelinha). */
export function ConvList({ peer }: { peer: string }) {
  const ib = useInbox();
  const c = ib.conv?.peer === peer ? ib.conv : null;
  const info = c?.info;
  const listRef = useRef<HTMLDivElement>(null);
  const lastId = c?.msgs.at(-1)?.id;
  const typ = typing.isTyping(peer);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [lastId, peer, typ]);
  const lastMineRead = [...(c?.msgs ?? [])].reverse().find((m) => m.mine && m.id > 0);
  return (
    <div class="dm-list" ref={listRef} aria-live="polite">
      {(!c || c.loading) && <p class="muted small">carregando…</p>}
      {c?.error && <p class="small" style={{ color: 'var(--red)' }}>{c.error}</p>}
      {c?.more && <button class="btn sm ghost dm-older" onClick={() => loadOlder()}>mensagens mais antigas</button>}
      {c && !c.loading && !c.msgs.length && !c.error && <p class="muted small">Diga oi para {info?.name || '@' + peer}!</p>}
      {c?.msgs.map((m) => m.kind === 'invite'
        ? <InviteCard key={m.id} m={m} who={info?.name || peer} />
        : (
          <div key={m.id} class={`chat-line${m.mine ? ' mine' : ''}${m.failed ? ' failed' : ''}`}>
            <span class="chat-text">{m.body}</span>
            {m.pending && <small class="dm-st">enviando…</small>}
            {m.failed && <button class="dm-st link" onClick={() => retry(peer, m)}>não enviada · tentar de novo</button>}
            {m === lastMineRead && m.read && <small class="dm-st">visto</small>}
          </div>
        ))}
      {typ && <div class="chat-line"><span class="chat-text dm-dots" aria-label="digitando"><i /><i /><i /></span></div>}
    </div>
  );
}

/** Campo de escrever (ou o aviso de bloqueio). */
export function ConvForm({ peer, autoFocus }: { peer: string; autoFocus?: boolean }) {
  const ib = useInbox();
  const info = ib.conv?.peer === peer ? ib.conv.info : null;
  const [text, setText] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { setText(''); if (autoFocus) ref.current?.focus({ preventScroll: true }); }, [peer]);
  const send = () => { const v = text.trim(); if (!v) return; setText(''); void sendText(peer, v); };
  if (info?.blocked) return <p class="muted small dm-blocked">Você bloqueou esta pessoa. <button class="link" onClick={() => setBlocked(peer, false)}>Desbloquear</button></p>;
  return (
    <form class="chat-form dm-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <input ref={ref} type="text" value={text} maxLength={MAX_LEN} placeholder="Escreva uma mensagem…" aria-label="Mensagem"
        onInput={(e) => { setText((e.target as HTMLInputElement).value); sendTyping(peer); }} />
      {text.length > MAX_LEN - 50 && <small class="dm-count mono">{MAX_LEN - text.length}</small>}
      <button class="btn primary" type="submit" disabled={!text.trim()}>Enviar</button>
    </form>
  );
}

export function InviteModal({ peer, name, onClose }: { peer: string; name?: string; onClose: () => void }) {
  const s = useStore();
  const ib = useInbox();
  const info = ib.conv?.peer === peer ? ib.conv.info : null;
  const [tc, setTc] = useState(s.online.tc);
  const go = () => { onClose(); const p = parseClock(tc); void sendInvite(peer, p ? { base: p.min * 60e3, inc: p.inc * 1e3 } : null); };
  return (
    <Modal onClose={onClose}>
      <div class="dm-invite-modal">
        <h3>Convidar {info?.name || name || '@' + peer} para jogar</h3>
        <p class="muted small">Eu crio uma sala e mando o convite. Ele vale por 10 minutos.</p>
        <TimePicker value={tc} onChange={setTc} />
        <div class="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
          <button class="btn ghost" onClick={onClose}>Agora não</button>
          <button class="btn primary" onClick={go}><Icon name="play" /> Convidar</button>
        </div>
      </div>
    </Modal>
  );
}

function InviteCard({ m, who }: { m: DmMsg; who: string }) {
  const st = inviteState(m)!;
  const tc = m.invite?.tc ?? null;
  return (
    <div class={`dm-invite${m.mine ? ' mine' : ''} st-${st}`}>
      <Icon name="play" />
      <div class="grow">
        <b>{m.mine ? `Você chamou ${who} para jogar` : `${who} te chamou para jogar`}</b>
        <small class="muted">{tcLabel(tc)}{st === 'pending' ? ' · vale por 10 min' : st === 'accepted' ? ' · aceito' : st === 'declined' ? ' · recusado' : st === 'canceled' ? ' · cancelado' : ' · expirou'}</small>
      </div>
      {(st === 'pending' || st === 'accepted') && (
        <div class="dm-inv-actions">
          {st === 'pending' && !m.mine && <>
            <button class="btn sm ghost" onClick={() => answerInvite(m, false)}>Agora não</button>
            <button class="btn sm primary" onClick={() => answerInvite(m, true)}>Aceitar</button>
          </>}
          {st === 'pending' && m.mine && <>
            <button class="btn sm ghost" onClick={() => cancelInvite(m.id)}>Cancelar</button>
            <a class="btn sm" href={'#/online/' + m.invite!.code}>Ir para a sala</a>
          </>}
          {st === 'accepted' && <a class="btn sm" href={'#/online/' + m.invite!.code}>Abrir a sala</a>}
        </div>
      )}
    </div>
  );
}
