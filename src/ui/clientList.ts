import { store } from '../store';
import { bind, clear, h } from './dom';
import { confBadge, clientAria } from './text';
import { fmtMoney, fmtNum, fmtPct } from '../engine/format';
import { openClient } from '../actions';
import { sandColor } from './sceneClients';

export function mountClientList(host: HTMLElement): () => void {
  const markSelected = () => {
    const d = store.get().drawer;
    const key = d && d.mode === 'client' ? d.key : null;
    host.querySelectorAll<HTMLElement>('tr[data-key]').forEach((tr) => tr.classList.toggle('selected', tr.dataset.key === key));
  };
  const u2 = store.subscribe((s, p) => {
    if (s.drawer !== p.drawer) markSelected();
  });
  const u1 = bind(
    store.subscribe,
    store.get,
    (s) => [s.analysis, s.settings.locale],
    (s) => {
      clear(host);
      const an = s.analysis;
      if (!an) return;
      const sel = s.drawer && s.drawer.mode === 'client' ? s.drawer.key : null;
      const rows = an.clients.map((c) => {
        const open = c.openTotal[c.primaryCurrency] ?? 0;
        const tr = h('tr', {
          class: 'row-btn' + (sel === c.key ? ' selected' : ''),
          tabindex: '0',
          'data-key': c.key,
          'aria-label': clientAria(c),
          onClick: (e: Event) => openClient(c.key, e.currentTarget as HTMLElement),
          onKeydown: (e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openClient(c.key, e.currentTarget as HTMLElement);
            }
          },
          onMouseenter: () => store.set({ highlight: c.key }),
          onMouseleave: () => store.get().highlight === c.key && store.set({ highlight: null }),
          onFocus: () => store.set({ highlight: c.key }),
          onBlur: () => store.get().highlight === c.key && store.set({ highlight: null }),
        },
          h('td', { class: 'c-name', 'data-label': 'Client' },
            h('span', { class: 'dot', style: `background:${sandColor(c)}`, 'aria-hidden': 'true' }),
            h('span', { class: 'nm' }, c.name),
            h('span', { class: 'conf-wrap' }, confBadge(c.confidence)),
          ),
          h('td', { class: 'c-pays', 'data-label': 'Pays in' },
            c.medianDaysToPay === null ? '—' : [`${fmtNum(c.medianDaysToPay)} d`, h('small', null, ` n=${c.nPaid}`)],
          ),
          h('td', { class: 'c-ontime num', 'data-label': 'On time' }, c.onTimeRate === null ? '—' : fmtPct(c.onTimeRate)),
          h('td', { class: 'c-open num', 'data-label': 'Open' }, open > 0 ? fmtMoney(open, c.primaryCurrency, s.settings.locale).replace(/\.00$/, '') : '—'),
        );
        return tr;
      });
      host.appendChild(
        h('table', { class: 'tbl clients-tbl' },
          h('caption', { class: 'sr-only' }, 'Clients and payment patterns'),
          h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Client'), h('th', { scope: 'col' }, 'Pays in'), h('th', { scope: 'col', class: 'num' }, 'On time'), h('th', { scope: 'col', class: 'num' }, 'Open'))),
          h('tbody', null, rows),
        ),
      );
    },
  );
  return () => {
    u1();
    u2();
  };
}
