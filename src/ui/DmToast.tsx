// Pop-up de mensagem nova (com o jogo aberto). Na partida fica discreto: só o som baixinho.
import { useEffect, useState } from 'preact/hooks';
import { Clawd } from './pixel';
import { go } from './common';
import { onDmNew, answerInvite } from '../social/inbox';
import { preview, type DmThread } from '../social/dm';
import { dmSound } from './sound';

export function DmToast({ route }: { route: string[] }) {
  const [t, setT] = useState<DmThread | null>(null);
  const playing = route[0] === 'partida' || (route[0] === 'online' && !!route[1]);
  useEffect(() => onDmNew((x) => {
    if (route[0] === 'mensagens' && route[1] === x.username) return;
    dmSound(playing);
    if (!playing) setT(x);
  }), [route.join('/'), playing]);
  useEffect(() => { if (!t) return; const h = setTimeout(() => setT(null), 6000); return () => clearTimeout(h); }, [t]);
  if (!t) return null;
  const inv = t.last.kind === 'invite';
  const open = () => { setT(null); go('mensagens/' + t.username); };
  return (
    <div class="dm-toast" role="status">
      <span class="dm-av"><Clawd color={t.look.color} acc={t.look.acc} mood="happy" fit="auto" /></span>
      <div class="grow">
        <b>{t.name || t.username}</b>
        <small>{inv ? 'te chamou para jogar' : preview(t.last)}</small>
      </div>
      {inv
        ? <button class="btn sm primary" onClick={() => { setT(null); void answerInvite(t.last, true); }}>Aceitar</button>
        : <button class="btn sm primary" onClick={open}>Responder</button>}
      {inv && <button class="btn sm" onClick={open}>Ver</button>}
      <button class="btn icon ghost sm" onClick={() => setT(null)} aria-label="Fechar">×</button>
    </div>
  );
}
