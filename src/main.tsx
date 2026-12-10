import { render } from 'preact';
import './styles.css';
import { App } from './app';

render(<App />, document.getElementById('app')!);

// PWA: funciona offline e pode ser instalado no PC e no celular
if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('androidplatform.net')) {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
