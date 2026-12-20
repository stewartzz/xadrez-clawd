// "Online agora": quem está com o jogo aberto neste momento, com Mensagem e Convidar para jogar.
import { useEffect, useState } from 'preact/hooks';
import { Clawd } from './pixel';
import { Icon } from './common';
import { useCloud } from './Account';
import { useLive, refreshLive, liveLabel } from '../social/live';
import { openDock } from '../social/inbox';
import { InviteModal } from '../screens/Messages';

export function OnlineNow({ compact, onOpen, signIn }: { compact?: boolean; onOpen?: (u: string) => void; signIn?: boolean }) {
  const cloud = useCloud();
  const lv = useLive();
  const [inviting, setInviting] = useState<{ u: string; name: string } | null>(null);
  useEffect(() => { void refreshLive(); }, []); // abriu a lista: atualiza na hora
  if (!cloud.session) {
    return signIn ? (
      <div class="live-box">
        <div class="live-head"><span class="live-dot">online agora</span></div>
        <p class="small muted">Entre na sua conta para ver quem está jogando agora e chamar para uma partida.</p>
        <a class="btn sm" href="#/ajustes/conta">Entrar ou criar conta</a>
      </div>
    ) : null;
  }
  const n = lv.list.length;
  return (
    <div class={`live-box${compact ? ' compact' : ''}`}>
      <div class="live-head">
        <span class={`live-dot${n ? ' on' : ''}`}>online agora{n ? ` · ${n}` : ''}</span>
        {lv.hide && <a class="small muted" href="#/ajustes/conta" title="Mude em Ajustes › Conta › Mensagens">você está invisível</a>}
      </div>
      {!lv.loaded ? <p class="small muted">Procurando…</p>
        : !n ? <p class="small muted">Ninguém online agora. Quando um amigo abrir o jogo, ele aparece aqui.</p>
        : (
          <ul class="live-list">
            {lv.list.map((p) => (
              <li key={p.username} class="live-row">
                <span class="dm-av sm live-av"><Clawd color={p.look.color} acc={p.look.acc} mood={p.st === 'livre' ? 'idle' : 'think'} fit="auto" /></span>
                <span class="live-ln">
                  <b>{p.name || '@' + p.username}</b>
                  <small class={`live-st st-${p.st}`}>{liveLabel(p.st)}</small>
                </span>
                <button type="button" class="btn sm ghost icon-btn" onClick={() => (onOpen ? onOpen(p.username) : openDock(p.username))} title={`Mandar mensagem para ${p.name || '@' + p.username}`} aria-label={`Mensagem para ${p.name || p.username}`}>
                  <Icon name="chat" />{!compact && <span>Mensagem</span>}
                </button>
                <button type="button" class="btn sm primary icon-btn" onClick={() => setInviting({ u: p.username, name: p.name })} title={`Convidar ${p.name || '@' + p.username} para jogar`} aria-label={`Convidar ${p.name || p.username} para jogar`}>
                  <Icon name="play" />{!compact && <span>Convidar</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      {inviting && <InviteModal peer={inviting.u} name={inviting.name} onClose={() => setInviting(null)} />}
    </div>
  );
}
