import { render } from 'preact';
import './styles.css';
import { App } from './app';
import { startCloudSync } from './sync/cloud';

render(<App />, document.getElementById('app')!);

// conta na nuvem: sincroniza o progresso (só se a pessoa entrou numa conta)
startCloudSync();

// PWA: funciona offline e pode ser instalado no PC e no celular
if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('androidplatform.net')) {
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
