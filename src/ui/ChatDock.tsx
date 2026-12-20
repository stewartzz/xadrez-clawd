// Janelinha de mensagens que flutua por cima do jogo (estilo chat do Google): dá para conversar sem sair da partida.
import { useEffect } from 'preact/hooks';
import { useState } from 'preact/hooks';
import { Clawd } from './pixel';
import { Icon, go } from './common';
import { useInbox, openDock, minimizeDock, closeDock, loadConv, closeConv, typing } from '../social/inbox';
import { ConvList, ConvForm, InviteModal, ThreadRow, FindUser } from '../screens/Messages';
import { OnlineNow } from './OnlineNow';

export function ChatDock({ route }: { route: string[] }) {
  const ib = useInbox();
  const d = ib.dock;
  const onPage = route[0] === 'mensagens';
  const peer = d?.peer ?? null;
  const open = !!d && !d.min && !onPage && !!peer;
  const [inviting, setInviting] = useState(false);
  // a tela de mensagens manda na conversa aberta; fora dela, a janelinha aberta é quem manda
  useEffect(() => {
    if (onPage) return;
    if (open && peer) void loadConv(peer);
    else closeConv();
  }, [peer, open, onPage]);
  useEffect(() => { setInviting(false); }, [peer]);
  // os avisos de rodapé (atualização, código de recuperação) não podem tapar a janelinha
  const mode = !ib.on || !d || onPage ? '' : d.min ? 'dock-min-on' : 'dock-on';
  useEffect(() => {
    if (!mode) return;
    document.documentElement.classList.add(mode);
    return () => document.documentElement.classList.remove(mode);
  }, [mode]);
  if (!ib.on || !d || onPage) return null;

  const t = peer ? ib.threads.find((x) => x.username === peer) : null;
  const info = (ib.conv?.peer === peer ? ib.conv?.info : null) ?? t;
  const name = peer ? info?.name || '@' + peer : 'Mensagens';
  const typ = !!peer && typing.isTyping(peer);
  const unread = peer ? (t && !t.blocked ? t.unread : 0) : ib.unread;
  const full = () => { closeDock(); go('mensagens' + (peer ? '/' + peer : '')); };

  if (d.min) {
    return (
      <div class={`dock-min${unread ? ' has-new' : ''}`}>
        <button type="button" class="dock-min-open" onClick={() => minimizeDock(false)} aria-label={`Abrir conversa: ${name}`}>
          {peer ? <span class="dm-av sm"><Clawd color={info?.look.color} acc={info?.look.acc} mood="idle" fit="auto" /></span> : <Icon name="chat" />}
          <span class="dock-min-name"><b>{name}</b>{typ && <small class="dm-typing">digitando…</small>}</span>
          {unread > 0 && <i class="dm-badge">{unread}</i>}
        </button>
        <button type="button" class="dock-btn" onClick={closeDock} aria-label="Fechar">×</button>
      </div>
    );
  }

  return (
    <div class="dock" role="dialog" aria-label={peer ? `Conversa com ${name}` : 'Mensagens'}>
      <header class="dock-head">
        {peer && <button type="button" class="dock-btn" onClick={() => openDock(null)} aria-label="Voltar para as conversas"><Icon name="prev" /></button>}
        {peer ? <span class="dm-av sm"><Clawd color={info?.look.color} acc={info?.look.acc} mood={typ ? 'think' : 'idle'} fit="auto" /></span> : <Icon name="chat" />}
        <button type="button" class="dock-title" onClick={() => minimizeDock(true)} title="Minimizar">
          <b>{name}</b>
          {peer && <small class={typ ? 'dm-typing' : 'muted'}>{typ ? 'digitando…' : '@' + peer}</small>}
        </button>
        {peer && !info?.blocked && <button type="button" class="dock-btn" onClick={() => setInviting(true)} aria-label="Convidar para jogar" title="Convidar para jogar"><Icon name="play" /></button>}
        <button type="button" class="dock-btn" onClick={() => minimizeDock(true)} aria-label="Minimizar" title="Minimizar">–</button>
        <button type="button" class="dock-btn" onClick={full} aria-label="Abrir em tela cheia" title="Abrir em tela cheia">⤢</button>
        <button type="button" class="dock-btn" onClick={closeDock} aria-label="Fechar" title="Fechar">×</button>
      </header>
      {peer ? (
        <>
          <ConvList peer={peer} />
          <ConvForm peer={peer} autoFocus />
        </>
      ) : (
        <div class="dock-threads">
          <FindUser onOpen={(u) => openDock(u)} />
          <OnlineNow compact onOpen={(u) => openDock(u)} />
          {!ib.threads.length && <p class="muted small">Nenhuma conversa ainda. Procure um @usuário.</p>}
          {ib.threads.map((x) => <ThreadRow key={x.username} t={x} on={false} onOpen={(u) => openDock(u)} />)}
        </div>
      )}
      {inviting && peer && <InviteModal peer={peer} onClose={() => setInviting(false)} />}
    </div>
  );
}
