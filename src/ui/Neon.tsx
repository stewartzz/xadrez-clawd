import { update, useStore } from '../store';

/** Tabuleiro Neon: quem tem pode escolher as duas cores do brilho (1: moldura, peças pretas e coordenadas; 2: peças brancas e destaques). */
export type NeonPair = [string, string];
export const NEON_DEFAULT: NeonPair = ['#4FE3FF', '#FF4FB0'];
export const NEON_PRESETS: { n: string; c: NeonPair }[] = [
  { n: 'Ciano e rosa', c: NEON_DEFAULT },
  { n: 'Verde e roxo', c: ['#5CFF8A', '#B45CFF'] },
  { n: 'Laranja e azul', c: ['#FF9F3A', '#3A8BFF'] },
  { n: 'Amarelo e vermelho', c: ['#FFE14F', '#FF4F5E'] },
  { n: 'Menta e lilás', c: ['#4FFFC8', '#C79BFF'] },
  { n: 'Dourado e branco', c: ['#FFC94F', '#F4F1FF'] },
];

const HEX = /^#[0-9a-f]{6}$/i;
export const neonOf = (v: unknown): NeonPair =>
  Array.isArray(v) && HEX.test(v[0]) && HEX.test(v[1]) ? [v[0].toUpperCase(), v[1].toUpperCase()] : NEON_DEFAULT;

const rgba = (h: string, a: number) => `rgba(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)}, ${a})`;

/** Põe as cores em variáveis do CSS (sem color-mix: funciona em WebView antigo). */
export function applyNeon(v: unknown) {
  const [a, b] = neonOf(v);
  const st = document.documentElement.style;
  st.setProperty('--na', a);
  for (const k of [35, 45, 80, 90]) st.setProperty(`--na${k}`, rgba(a, k / 100));
  st.setProperty('--nb', b);
  for (const k of [45, 50, 60, 80, 90]) st.setProperty(`--nb${k}`, rgba(b, k / 100));
}

export function NeonPicker() {
  const s = useStore();
  const [a, b] = neonOf(s.settings.neon);
  const set = (v: NeonPair) => update((x) => { x.settings.neon = v; });
  return (
    <div class="neon-pick">
      <div class="np-presets" role="group" aria-label="Combinações prontas">
        {NEON_PRESETS.map((p) => {
          const on = p.c[0] === a && p.c[1] === b;
          return (
            <button key={p.n} type="button" class={`np-chip${on ? ' on' : ''}`} title={p.n} aria-label={p.n} aria-pressed={on} onClick={() => set(p.c)}>
              <i style={{ background: p.c[0], boxShadow: `0 0 6px ${p.c[0]}` }} /><i style={{ background: p.c[1], boxShadow: `0 0 6px ${p.c[1]}` }} />
            </button>
          );
        })}
      </div>
      <div class="np-custom">
        <label><input type="color" value={a} onInput={(e) => set([(e.target as HTMLInputElement).value, b])} /> cor 1</label>
        <label><input type="color" value={b} onInput={(e) => set([a, (e.target as HTMLInputElement).value])} /> cor 2</label>
      </div>
    </div>
  );
}
