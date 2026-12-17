// Moedas: o ícone, o chip com o saldo e o aviso "+N" quando você ganha moedas jogando.
import { useEffect, useState } from 'preact/hooks';
import { getState, onChange, onReplace, useStore } from '../store';
import { coinBalance, keepClassics } from '../data/shop';
import { Pixels } from './pixel';
import { sfx } from './sound';
import { go } from './common';

const COIN = ['..XXX..', '.XYYYX.', 'XYYWYYX', 'XYYWYYX', 'XYYWYYX', '.XYYYX.', '..XXX..'];
const COIN_PAL = { X: '#A8741A', Y: '#F2C230', W: '#FFF1B0' };
export function CoinIcon({ class: cls = 'coin-ico' }: { class?: string }) {
  return <Pixels rows={COIN} palette={COIN_PAL} class={cls} />;
}

/** Saldo de moedas (leva à lojinha). */
export function CoinChip({ big = false }: { big?: boolean }) {
  const s = useStore();
  return (
    <a class={`coin-chip${big ? ' big' : ''}`} href="#/loja" title="Suas moedas: gaste na lojinha">
      <CoinIcon /><b class="mono">{coinBalance(s)}</b>
    </a>
  );
}

const INTRO = 'xadrez-tutor:shop-intro';

/** "+12" flutuando quando o jogo dá moedas; e, uma vez, o aviso de que a lojinha abriu. */
export function CoinHost() {
  const [pops, setPops] = useState<{ id: number; n: number }[]>([]);
  const [intro, setIntro] = useState(0);
  useEffect(() => {
    keepClassics();
    let last = coinBalance(getState());
    const offR = onReplace(() => { keepClassics(); last = coinBalance(getState()); });
    const offC = onChange(() => queueMicrotask(() => {
      const b = coinBalance(getState());
      if (b > last) {
        const id = Math.random();
        setPops((p) => [...p.slice(-2), { id, n: b - last }]);
        setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 2600);
        sfx.coin();
      }
      last = b;
    }));
    let t = 0;
    try {
      if (!localStorage.getItem(INTRO)) {
        t = window.setTimeout(() => { setIntro(coinBalance(getState())); localStorage.setItem(INTRO, '1'); }, 2500);
      }
    } catch { /* */ }
    return () => { offR(); offC(); clearTimeout(t); };
  }, []);
  useEffect(() => {
    if (!intro) return;
    const t = setTimeout(() => setIntro(0), 9000);
    return () => clearTimeout(t);
  }, [intro]);
  return (
    <>
      {pops.length > 0 && (
        <div class="coin-pops" aria-live="polite">
          {pops.map((p) => <div key={p.id} class="coin-pop"><CoinIcon /><b>+{p.n}</b></div>)}
        </div>
      )}
      {intro > 0 && (
        <button class="unlock-pop shop-intro" style={{ '--rar': '#E7B33C' }} onClick={() => { setIntro(0); go('loja'); }}>
          <span class="up-ray" />
          <span class="up-sprite"><CoinIcon class="intro-coin" /></span>
          <span class="up-txt">
            <small>novidade · <b>lojinha</b></small>
            <b>Você tem {intro} moedas!</b>
            <em>ganhas com o que já jogou · ver a loja →</em>
          </span>
        </button>
      )}
    </>
  );
}
