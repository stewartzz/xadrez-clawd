// Escolha do relógio: "só o tempo" (3, 5, 10 min...) ou "com acréscimo" (10+5...), com a explicação embaixo.
import { Seg } from './common';
import { PLAIN, WITH_INC, clockExplain } from '../data/clocks';

export function TimePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div class="tc-pick">
      <div class="tc-row">
        <span class="tc-k">Só o tempo</span>
        <Seg value={value} onChange={onChange} options={[{ v: 'none', label: 'Sem relógio' }, ...PLAIN.map((c) => ({ v: c.v, label: `${c.min} min` }))]} />
      </div>
      <div class="tc-row">
        <span class="tc-k">Com acréscimo <span class="muted">(+ segundos a cada lance)</span></span>
        <Seg value={value} onChange={onChange} options={WITH_INC.map((c) => ({ v: c.v, label: `${c.min}+${c.inc}` }))} />
      </div>
      <p class="small muted tc-help">{clockExplain(value)}</p>
    </div>
  );
}
