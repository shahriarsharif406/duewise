import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/layout.css';
import { store } from './store';
import { mountLanding } from './ui/landing';
import { mountDashboard } from './ui/shell';
import { shouldUseLite } from './scene/capability';

const root = document.getElementById('app') as HTMLElement;
let teardown: (() => void) | null = null;
let prefetched = false;

function prefetch3d(): void {
  if (prefetched || shouldUseLite(store.get().settings)) return;
  prefetched = true;
  const go = () => void import('./scene/scene3d').catch(() => undefined);
  if ('requestIdleCallback' in window) (window as unknown as { requestIdleCallback(cb: () => void): void }).requestIdleCallback(go);
  else setTimeout(go, 1500);
}

function render(view: 'landing' | 'dashboard'): void {
  teardown?.();
  root.className = '';
  if (view === 'landing') {
    document.title = 'DueWise — know when your clients will really pay';
    teardown = mountLanding(root);
    root.classList.add('on-sky');
    prefetch3d();
  } else {
    document.title = 'DueWise — client payment patterns';
    teardown = mountDashboard(root);
  }
  window.scrollTo(0, 0);
}

store.subscribe((s, p) => {
  if (s.view !== p.view) render(s.view);
});
render(store.get().view);
