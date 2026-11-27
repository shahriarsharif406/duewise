import { store } from '../store';
import { bind, clear, h, isMobile } from './dom';
import { closeDrawer, openClient, openInvoice } from '../actions';
import { confBadge, evidenceText, expectedText, riskPill, statsText } from './text';
import { fmtDate, fmtMoney, relativeDue, fmtNum } from '../engine/format';
import { invoiceRow } from './invoiceList';
import { ladderView } from './ladderView';
import type { ClientStats } from '../types';

function stripPlot(c: ClientStats): string {
  const W = 280;
  const Hh = 66;
  const max = Math.max(10, ...c.daysToPay) + 5;
  const x = (v: number) => 10 + ((W - 20) * v) / max;
  let dots = '';
  c.daysToPay.forEach((d, i) => {
    dots += `<circle class="sp-dot" cx="${x(d).toFixed(1)}" cy="${20 + (i % 3) * 8}" r="4.5"/>`;
  });
  const med = c.medianDaysToPay;
  const medTick = med === null ? '' : `<line class="sp-med" x1="${x(med).toFixed(1)}" x2="${x(med).toFixed(1)}" y1="8" y2="46"/><text class="sp-t" x="${Math.min(W - 40, Math.max(40, x(med))).toFixed(1)}" y="7" text-anchor="middle">median ${fmtNum(med)}</text>`;
  return `<svg viewBox="0 0 ${W} ${Hh}" width="100%" class="strip" role="img" aria-label="Days from issue to paid: ${c.daysToPay.join(', ')}">
<line class="sp-axis" x1="10" x2="${W - 10}" y1="48" y2="48"/>
<text class="sp-t" x="10" y="59">0</text><text class="sp-t" x="${W - 10}" y="59" text-anchor="end">${max}</text>
<text class="sp-t" x="${W / 2}" y="59" text-anchor="middle">days from issue to paid</text>
${dots}${medTick}</svg>`;
}

export function mountDrawer(host: HTMLElement): () => void {
  const panel = h('div', { class: 'drawer-panel', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'drawer-h' });
  host.appendChild(panel);
  let lastSeq = 0;
  let clearTimer: ReturnType<typeof setTimeout> | undefined;

  return bind(
    store.subscribe,
    store.get,
    (s) => [s.drawer, s.drawerSeq, s.analysis, s.settings.locale, s.settings.senderName, s.settings.paymentInstructions, s.settings.tone],
    (s) => {
      const d = s.drawer;
      const an = s.analysis;
      clearTimeout(clearTimer);
      if (!d || !an) {
        host.classList.remove('open');
        host.setAttribute('inert', '');
        clearTimer = setTimeout(() => clear(panel), 420);
        return;
      }
      const fresh = s.drawerSeq !== lastSeq;
      lastSeq = s.drawerSeq;
      const scrollTop = panel.scrollTop;
      clear(panel);
      const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close details', onClick: () => closeDrawer() },
        h('span', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' }));
      let heading: HTMLElement;

      if (d.mode === 'client') {
        const c = an.clients.find((x) => x.key === d.key);
        if (!c) return;
        heading = h('h2', { id: 'drawer-h', tabindex: '-1' }, c.name);
        panel.appendChild(h('div', { class: 'drawer-head' }, h('div', { class: 'dh-main' }, heading, confBadge(c.confidence)), closeBtn));
        panel.appendChild(h('div', { class: 'drawer-sec' }, ...statsText(c)));
        if (c.daysToPay.length > 0) panel.appendChild(h('div', { class: 'drawer-sec', html: stripPlot(c) }));
        const money = c.currencies.map((cur) => `${cur}: ${fmtMoney(c.openTotal[cur] ?? 0, cur, s.settings.locale)} open · ${fmtMoney(c.paidTotal[cur] ?? 0, cur, s.settings.locale)} paid`);
        panel.appendChild(h('ul', { class: 'money-list' }, money.map((m) => h('li', null, m))));
        const mine = an.open.filter((a) => a.invoice.clientKey === c.key);
        panel.appendChild(h('h3', null, 'Open invoices'));
        if (mine.length === 0) panel.appendChild(h('p', { class: 'empty' }, 'No open invoices — nice.'));
        else
          panel.appendChild(
            h('ul', { class: 'inv-list' }, mine.map((a) => invoiceRow(a, s.settings, { showClient: false, button: 'Write follow-up', onOpen: (el) => openInvoice(a.invoice.id, undefined, c.key) }))),
          );
      } else {
        const a = an.open.find((x) => x.invoice.id === d.id);
        if (!a) return;
        const inv = a.invoice;
        heading = h('h2', { id: 'drawer-h', tabindex: '-1' }, `Invoice ${inv.id}`);
        const back = h('button', { type: 'button', class: 'btn-ghost back', onClick: () => openClient(inv.clientKey) }, '← ', inv.client);
        panel.appendChild(h('div', { class: 'drawer-head' }, h('div', { class: 'dh-main' }, back, heading), closeBtn));
        const dl = h('dl', { class: 'facts' });
        const row = (k: string, v: string | Node) => {
          dl.appendChild(h('dt', null, k));
          dl.appendChild(h('dd', null, v));
        };
        row('Amount', fmtMoney(inv.amount, inv.currency, s.settings.locale));
        row('Issued', fmtDate(inv.issued, s.settings.locale));
        row('Due', fmtDate(inv.due, s.settings.locale));
        row('Status', a.futureIssue ? 'Not issued yet' : relativeDue(a.daysPastDue));
        row('Late risk', riskPill(a));
        row('Expected', expectedText(a, s.settings.locale));
        panel.appendChild(h('div', { class: 'drawer-sec' }, dl, h('p', { class: 'muted small' }, evidenceText(a))));
        panel.appendChild(h('h3', null, 'Follow-up messages'));
        panel.appendChild(ladderView(a, s.settings, an.today));
      }
      host.classList.add('open');
      host.removeAttribute('inert');
      if (fresh) {
        panel.scrollTop = 0;
        requestAnimationFrame(() => heading.focus({ preventScroll: true }));
      } else panel.scrollTop = scrollTop;
    },
  );
}

export function drawerWidthPx(): number {
  return isMobile() ? 0 : 380;
}
