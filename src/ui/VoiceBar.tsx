// Barra do chat de voz na partida online: ligar/desligar, mudo, volume do adversário.
import { useEffect, useState } from 'preact/hooks';
import { Px } from './px';
import { Voice, type VoiceState } from '../online/voice';
import { getState, update } from '../store';

export function VoiceBar({ voice, oppName }: { voice: Voice; oppName: string }) {
  const [s, setS] = useState<VoiceState>(voice.state);
  useEffect(() => voice.listen(setS), [voice]);
  if (s.status === 'unsupported') return null;
  const on = s.status !== 'off' && s.status !== 'denied' && s.status !== 'mic';
  const setVol = (v: number) => { voice.setVolume(v); update((st) => { st.settings.voiceVolume = v; }); };

  let state: preact.ComponentChildren;
  if (s.status === 'off') state = s.oppJoined ? <><b>{oppName}</b> ligou a voz. Quer conversar?</> : <>Conversar por voz com <b>{oppName}</b></>;
  else if (s.status === 'mic') state = 'Pedindo o microfone…';
  else if (s.status === 'denied') state = <span style={{ color: 'var(--red)' }}>Sem permissão do microfone. Libere nas configurações do navegador/celular.</span>;
  else if (s.status === 'waiting') state = <><span class="voice-live wait" />Esperando <b>{oppName}</b> ligar a voz…</>;
  else if (s.status === 'connecting') state = <><span class="voice-live wait" />Conectando com <b>{oppName}</b>…</>;
  else if (s.status === 'failed') state = <><span class="voice-live bad" />Não deu para conectar a voz (a rede de um de vocês bloqueia). Tente desligar e ligar de novo, ou use o chat.</>;
  else state = <><span class="voice-live" /><span class={`voice-opp${s.oppSpeaking ? ' talk' : ''}`}>{oppName}</span>{s.oppMuted ? ' está no mudo' : s.oppSpeaking ? ' falando…' : ' na voz'}{s.muted && <span class="voice-mutenote"> · seu microfone está mudo, você continua ouvindo</span>}</>;

  return (
    <div class="voice">
      <span class="voice-state">{state}</span>
      {!on ? (
        <button class="btn sm primary" disabled={s.status === 'mic'} onClick={() => void voice.join()}><Px n="mic" />Ligar voz</button>
      ) : (
        <>
          <button class={`btn sm voice-mic${s.muted ? ' muted' : ''}${s.meSpeaking ? ' talk' : ''}`} aria-pressed={s.muted}
            title={s.muted ? 'ligar seu microfone de novo' : `silenciar só o seu microfone (você continua ouvindo ${oppName})`}
            onClick={() => voice.setMuted(!s.muted)}>{s.muted ? <><Px n="micOff" />Desmutar</> : <><Px n="mic" />Mutar microfone</>}</button>
          <label class="voice-vol" title={`volume de ${oppName}`}>
            <Px n={s.volume === 0 ? 'speakerOff' : 'speaker'} />
            <input type="range" class="vol" min={0} max={100} step={5} value={Math.round(s.volume * 100)} aria-label={`volume de ${oppName}`}
              onInput={(e) => setVol(+(e.target as HTMLInputElement).value / 100)} />
          </label>
          <button class="btn sm ghost" onClick={() => voice.leave()}>Desligar</button>
        </>
      )}
    </div>
  );
}

export const voiceVolume = () => getState().settings.voiceVolume ?? 1;
