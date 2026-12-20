// Ajustes das mensagens + notificação no celular (só no APK).
import { useState } from 'preact/hooks';
import { useLive, setLiveHide } from '../social/live';
import { useInbox, setOpen } from '../social/inbox';
import { useCloud } from './Account';
import { dmDeviceRegister, dmDeviceForget } from '../social/dmApi';
import { toast, Switch } from './common';

const KEY = 'xadrez-clawd:dmkey';
const app = (): any => (window as any).XadrezApp;
export const isApk = () => typeof app()?.dmNotify === 'function';
const nativeOn = (): boolean => { try { return !!JSON.parse(app().dmNotifyState()).on; } catch { return false; } };

export async function enableDmNotify(): Promise<boolean> {
  if (!isApk()) return false;
  let key = localStorage.getItem(KEY);
  if (!key) { const b = crypto.getRandomValues(new Uint8Array(32)); key = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem(KEY, key); }
  try { await dmDeviceRegister(key); app().dmNotify(key); return true; }
  catch (e: any) { toast(e?.message || 'Não deu para ligar as notificações.'); return false; }
}
export async function disableDmNotify() {
  const key = localStorage.getItem(KEY);
  if (isApk()) app().dmNotifyOff();
  if (key) { localStorage.removeItem(KEY); await dmDeviceForget(key).catch(() => {}); }
}

export function useDmNotify(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => isApk() && nativeOn());
  return [on, (v) => { void (v ? enableDmNotify() : disableDmNotify().then(() => true)).then((ok) => setOn(v && ok)); }];
}

/** Na tela de mensagens (só no APK, enquanto estiver desligado). */
export function DmNotifyNudge() {
  const [on, set] = useDmNotify();
  const [hide, setHide] = useState(() => localStorage.getItem('xadrez-clawd:dmnudge') === '1');
  if (!isApk() || on || hide) return null;
  return (
    <div class="dm-nudge">
      <small>Receber avisos de mensagem com o app fechado?</small>
      <button class="btn sm primary" onClick={() => set(true)}>Ativar</button>
      <button class="btn sm ghost" onClick={() => { localStorage.setItem('xadrez-clawd:dmnudge', '1'); setHide(true); }}>Não</button>
    </div>
  );
}

export function DmSettings() {
  const cloud = useCloud();
  const ib = useInbox();
  const [on, set] = useDmNotify();
  const live = useLive();
  if (!cloud.session) return null;
  return (
    <div class="card">
      <h3>Mensagens</h3>
      <div class="settings-row">
        <div class="lbl"><b>Aceitar mensagens novas</b><small>desligado: só quem já te mandou mensagem consegue escrever</small></div>
        <Switch on={ib.me?.open !== false} onChange={(v) => { if (ib.me) setOpen(v).catch(() => toast('Não deu para salvar.')); }} />
      </div>
      <div class="settings-row">
        <div class="lbl"><b>Aparecer como online</b><small>desligado: você some da lista "online agora" dos outros (e continua vendo quem está)</small></div>
        <Switch on={!live.hide} onChange={(v) => setLiveHide(!v).catch(() => toast('Não deu para salvar.'))} />
      </div>
      {isApk() && (
        <div class="settings-row">
          <div class="lbl"><b>Notificações no celular</b><small>avisa de mensagens e convites com o app fechado (confere a cada ~15 min)</small></div>
          <Switch on={on} onChange={set} />
        </div>
      )}
    </div>
  );
}
