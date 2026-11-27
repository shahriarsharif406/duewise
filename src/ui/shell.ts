import { store } from '../store';
import { bind, clear, h, isMobile } from './dom';
import { mountHeader, kpiList, toggle3d } from './header';
import { mountClientList } from './clientList';
import { mountInvoiceList } from './invoiceList';
import { mountForecast } from './forecastPanel';
import { mountDrawer } from './drawer';
import { settingsPanel } from './settingsPanel';
import { importReport, importSummary } from './importReport';
import { createSceneController } from './sceneController';
import { closeDrawer, newImport, setPopover } from '../actions';
import type { LeftTab } from '../store';

const TAB_LABEL: Record<LeftTab, string> = { clients: 'Clients', invoices: 'Open invoices', forecast: 'Forecast' };

export function mountDashboard(root: HTMLElement): () => void {
  clear(root);
  root.classList.add('app', 'dashboard');
  const unsubs: (() => void)[] = [];

  // ----- scene host
  const sceneNote = h('p', { class: 'sr-only', id: 'scene-desc' });
  const sceneHost = h('div', { class: 'scene-host' }, sceneNote);
  const statusPill = h('div', { class: 'scene-status', role: 'status', 'aria-live': 'polite' }, h('span', null));

  // ----- header
  const header = h('header', { class: 'panel hdr', 'aria-label': 'Summary' });

  // ----- left dock
  const tabIds: LeftTab[] = ['clients', 'invoices', 'forecast'];
  const tabEls = {} as Record<LeftTab, HTMLElement>;
  const panelEls = {} as Record<LeftTab, HTMLElement>;
  const tablist = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Clients, open invoices and forecast' });
  const visibleTabs = () => tabIds.filter((t) => tabEls[t].offsetParent !== null);
  tabIds.forEach((t) => {
    tabEls[t] = h('button', {
      type: 'button', role: 'tab', id: `tab-${t}`, class: `tab tab-${t}`, 'aria-controls': `panel-${t}`,
      onClick: () => store.set({ leftTab: t }),
      onKeydown: (e: KeyboardEvent) => {
        const vis = visibleTabs();
        const i = vis.indexOf(t);
        let n = -1;
        if (e.key === 'ArrowRight') n = (i + 1) % vis.length;
        else if (e.key === 'ArrowLeft') n = (i + vis.length - 1) % vis.length;
        else if (e.key === 'Home') n = 0;
        else if (e.key === 'End') n = vis.length - 1;
        if (n >= 0) {
          e.preventDefault();
          store.set({ leftTab: vis[n] });
          tabEls[vis[n]].focus();
        }
      },
    }, TAB_LABEL[t]);
    tablist.appendChild(tabEls[t]);
    panelEls[t] = h('div', { class: `tabpanel tabpanel-${t}`, role: 'tabpanel', id: `panel-${t}`, 'aria-labelledby': `tab-${t}`, tabindex: '-1' });
  });
  const clientsHost = h('div');
  const invoicesHost = h('div');
  const mobileForecastHost = h('div', { class: 'fc-host' });
  panelEls.clients.appendChild(clientsHost);
  panelEls.invoices.appendChild(invoicesHost);
  panelEls.forecast.appendChild(mobileForecastHost);
  const leftDock = h('section', { class: 'panel dock-left', 'aria-label': 'Clients and invoices' }, tablist, panelEls.clients, panelEls.invoices, panelEls.forecast);

  // ----- bottom dock (forecast, desktop)
  const bottomHost = h('div', { class: 'fc-host' });
  const bottomDock = h('section', { class: 'panel dock-bottom', 'aria-label': 'Cash forecast' }, bottomHost);

  // ----- drawer + popover
  const drawerHost = h('aside', { class: 'drawer', 'aria-label': 'Details', inert: true });
  const popHost = h('div', { class: 'popover-host' });

  const main = h('main', { id: 'main' }, sceneHost, leftDock, bottomDock, statusPill);
  root.appendChild(header);
  root.appendChild(main);
  root.appendChild(drawerHost);
  root.appendChild(popHost);

  unsubs.push(mountHeader(header));
  unsubs.push(mountClientList(clientsHost));
  unsubs.push(mountInvoiceList(invoicesHost));
  unsubs.push(mountForecast(bottomHost, { collapsible: true }));
  unsubs.push(mountForecast(mobileForecastHost, { collapsible: false }));
  unsubs.push(mountDrawer(drawerHost));
  const scene = createSceneController(sceneHost);

  // ----- tabs state
  unsubs.push(
    bind(store.subscribe, store.get, (s) => [s.leftTab, s.analysis], (s) => {
      let tab = s.leftTab;
      if (tab === 'forecast' && !isMobile()) tab = 'clients';
      tabIds.forEach((t) => {
        const on = t === tab;
        tabEls[t].setAttribute('aria-selected', String(on));
        tabEls[t].tabIndex = on ? 0 : -1;
        panelEls[t].hidden = !on;
      });
      if (s.analysis) {
        clear(tabEls.invoices);
        tabEls.invoices.append(h('span', { class: 'long' }, `Open invoices (${s.analysis.open.length})`), h('span', { class: 'short' }, `Invoices (${s.analysis.open.length})`));
      }
    }),
  );
  const onResize = () => {
    const s = store.get();
    if (!isMobile() && s.leftTab === 'forecast') store.set({ leftTab: 'clients' });
  };
  window.addEventListener('resize', onResize);

  // ----- root classes
  unsubs.push(
    bind(store.subscribe, store.get, (s) => [s.drawer !== null, s.forecastOpen], (s) => {
      root.classList.toggle('drawer-open', s.drawer !== null);
      root.classList.toggle('fc-open', s.forecastOpen);
    }),
  );

  // ----- scene text + status
  unsubs.push(
    bind(store.subscribe, store.get, (s) => [s.analysis, s.sceneMode], (s) => {
      const n = s.analysis ? Math.min(8, s.analysis.clients.length) : 0;
      sceneNote.textContent = `3D view: ${n} hourglass${n === 1 ? '' : 'es'}, one per client. Use the client list to explore.`;
      statusPill.firstElementChild!.textContent = s.sceneMode === 'loading' ? 'Building 3D scene…' : '';
    }),
  );

  // ----- popover
  let popTrigger: HTMLElement | null = null;
  unsubs.push(
    bind(store.subscribe, store.get, (s) => [s.popover, s.popover === 'import' ? s.parse : null], (s) => {
      clear(popHost);
      if (!s.popover) return;
      const close = () => setPopover(null);
      let content: HTMLElement;
      if (s.popover === 'settings') content = settingsPanel(close);
      else if (s.popover === 'import' && s.parse) {
        content = h('div', { class: 'import-pop', role: 'dialog', 'aria-label': 'Import report' },
          h('div', { class: 'pop-head' }, h('h2', { tabindex: '-1', id: 'pop-h' }, 'Import report'),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close import report', onClick: close },
              h('span', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' }))),
          importReport(s.parse, { canSwitch: true }),
        );
      } else {
        content = h('div', { class: 'menu-pop', role: 'dialog', 'aria-label': 'Menu' },
          h('div', { class: 'pop-head' }, h('h2', { tabindex: '-1', id: 'pop-h' }, 'Menu'),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close menu', onClick: close },
              h('span', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' }))),
          kpiList(),
          h('div', { class: 'menu-actions' },
            h('button', { type: 'button', class: 'btn btn-light', onClick: () => newImport() }, 'New import'),
            h('button', { type: 'button', class: 'btn btn-light', onClick: () => setPopover('settings') }, 'Settings'),
            s.parse ? h('button', { type: 'button', class: 'btn btn-light', onClick: () => setPopover('import') }, importSummary(s.parse)) : null,
            h('button', { type: 'button', class: 'btn btn-light', 'aria-pressed': String(s.settings.scene3d), onClick: () => { toggle3d(); } }, '3D ', s.settings.scene3d ? 'on' : 'off'),
          ),
        );
      }
      popHost.appendChild(h('div', { class: 'panel popover' }, content));
      const trigger = document.querySelector<HTMLElement>(`[data-pop="${s.popover}"]`);
      if (trigger) popTrigger = trigger;
      requestAnimationFrame(() => (popHost.querySelector('#pop-h') as HTMLElement | null)?.focus({ preventScroll: true }));
    }),
  );
  // return focus to the trigger when a popover closes
  unsubs.push(
    store.subscribe((s, p) => {
      if (p.popover && !s.popover && popTrigger && !(s.drawer && !p.drawer)) {
        const t = document.querySelector<HTMLElement>(`[data-pop="${p.popover}"]`) ?? popTrigger;
        if (t && t.isConnected && s.view === 'dashboard') t.focus();
      }
    }),
  );

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    const s = store.get();
    if (s.popover) {
      setPopover(null);
      e.preventDefault();
    } else if (s.drawer) {
      closeDrawer();
      e.preventDefault();
    }
  };
  const onDown = (e: PointerEvent) => {
    const s = store.get();
    if (!s.popover) return;
    const t = e.target as HTMLElement;
    if (t.closest('.popover') || t.closest('[data-pop]')) return;
    setPopover(null);
  };
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onDown);

  return () => {
    unsubs.forEach((u) => u());
    scene.dispose();
    window.removeEventListener('resize', onResize);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('pointerdown', onDown);
    root.classList.remove('app', 'dashboard', 'drawer-open', 'fc-open');
    clear(root);
  };
}
