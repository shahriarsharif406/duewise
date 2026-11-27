import { store } from '../store';
import { bind, clear, h } from './dom';
import { brandIcon } from './icons';
import { fmtDate, fmtMoneyShort } from '../engine/format';
import { likelyIn30, openTotals } from './text';
import { importSummary } from './importReport';
import { newImport, setPopover, updateSettings } from '../actions';
import { toast } from './toast';
import { shouldUseLite } from '../scene/capability';

export function kpiList(): HTMLElement {
  const { analysis: an, settings } = store.get();
  const ul = h('ul', { class: 'kpis' });
  if (!an) return ul;
  const totals = openTotals(an);
  const curs = an.currencies.filter((c) => (totals[c] ?? 0) > 0);
  const top = curs[0];
  const kpi = (label: string, value: string, extra?: string, tone?: string) =>
    h('li', { class: `kpi ${tone ?? ''}` }, h('span', { class: 'kpi-label' }, label), h('span', { class: 'kpi-val' }, value), extra ? h('span', { class: 'kpi-extra' }, extra) : null);
  ul.appendChild(
    kpi('Open', top ? fmtMoneyShort(totals[top], top, settings.locale) : 'None', curs.length > 1 ? `+${curs.length - 1} ${curs.length - 1 === 1 ? 'currency' : 'currencies'}` : undefined),
  );
  const overdue = an.open.filter((a) => a.band === 'overdue' && !a.futureIssue).length;
  ul.appendChild(kpi('Overdue', String(overdue), undefined, overdue > 0 ? 'kpi-warn' : ''));
  const l30 = likelyIn30(an);
  ul.appendChild(kpi('Likely in 30 days', l30 ? fmtMoneyShort(l30.amount, l30.currency, settings.locale) : '—'));
  return ul;
}

export function toggle3d(): void {
  const s = store.get();
  const next = !s.settings.scene3d;
  updateSettings({ scene3d: next });
  if (next && shouldUseLite({ scene3d: true })) {
    toast('3D is not available here (device, browser or ?lite link) — showing lite view.');
  }
}

function syncPop(host: HTMLElement, pop: string | null): void {
  host.querySelectorAll<HTMLElement>('[data-pop]').forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.pop === pop)));
}

export function mountHeader(host: HTMLElement): () => void {
  const u2 = store.subscribe((s, p) => {
    if (s.popover !== p.popover) syncPop(host, s.popover);
  });
  const u1 = bind(
    store.subscribe,
    store.get,
    (s) => [s.analysis, s.settings.locale, s.settings.scene3d, s.isSample, s.sceneMode, s.parse, s.today],
    (s) => {
      clear(host);
      const an = s.analysis;
      if (!an) return;
      const brand = h('div', { class: 'brand-row hdr-brand' },
        h('span', { class: 'brand-glyph', html: brandIcon(26) }),
        h('span', { class: 'brand brand-sm' }, 'DueWise'),
      );
      const asOf = h('span', { class: 'asof' }, 'As of ', h('strong', null, fmtDate(s.today, s.settings.locale)), s.isSample ? h('span', { class: 'demo' }, ' (demo date)') : null);
      const notes: HTMLElement[] = [];
      if (s.sceneMode === 'lite') notes.push(h('span', { class: 'pill pill-outline' }, 'Lite view'));
      if (an.clients.length > 8) notes.push(h('span', { class: 'hdr-note' }, `3D shows 8 of ${an.clients.length} clients`));
      const importBtn = s.parse
        ? h('button', { type: 'button', class: 'btn-ghost import-chip', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-pop': 'import', onClick: () => setPopover(store.get().popover === 'import' ? null : 'import') },
            importSummary(s.parse), ' ▸')
        : null;
      const menuBtn = h('button', { type: 'button', class: 'btn btn-small btn-light btn-menu', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-pop': 'menu', onClick: () => setPopover(store.get().popover === 'menu' ? null : 'menu') }, 'Menu');
      const actions = h('div', { class: 'hdr-actions' },
        h('button', { type: 'button', class: 'btn btn-small btn-light', onClick: () => newImport() }, 'New import'),
        h('button', { type: 'button', class: 'btn btn-small btn-light', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-pop': 'settings', onClick: () => setPopover(store.get().popover === 'settings' ? null : 'settings') }, 'Settings'),
        h('button', { type: 'button', class: 'btn btn-small btn-light', 'aria-pressed': String(s.settings.scene3d), onClick: toggle3d }, '3D ', s.settings.scene3d ? 'on' : 'off'),
      );
      host.appendChild(brand);
      host.appendChild(h('div', { class: 'hdr-kpis' }, kpiList()));
      host.appendChild(h('div', { class: 'hdr-meta' }, ...notes, importBtn, asOf));
      host.appendChild(actions);
      host.appendChild(menuBtn);
      syncPop(host, s.popover);
    },
  );
  return () => {
    u1();
    u2();
  };
}
