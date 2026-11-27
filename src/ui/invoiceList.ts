import { store } from '../store';
import { bind, clear, h } from './dom';
import { expectedText, riskPill } from './text';
import { fmtMoney, relativeDue } from '../engine/format';
import { openInvoice } from '../actions';
import type { OpenAssessment, Settings } from '../types';

export function needsNudge(a: OpenAssessment): boolean {
  return !a.futureIssue && (a.band === 'overdue' || a.band === 'high' || (a.daysPastDue <= 0 && a.daysPastDue >= -3));
}

export function invoiceRow(a: OpenAssessment, settings: Settings, opts: { showClient?: boolean; button?: string; onOpen: (el: HTMLElement) => void }): HTMLElement {
  const inv = a.invoice;
  const dueTxt = a.futureIssue ? 'not issued yet' : relativeDue(a.daysPastDue);
  const label = `${inv.client}, invoice ${inv.id}, ${fmtMoney(inv.amount, inv.currency, settings.locale)}, ${dueTxt}`;
  const li = h('li', { class: 'inv' + (a.futureIssue ? ' inv-future' : '') },
    h('button', { type: 'button', class: 'inv-btn', 'aria-label': opts.button ? undefined : label, onClick: (e: Event) => opts.onOpen(e.currentTarget as HTMLElement) },
      h('span', { class: 'inv-top' },
        h('span', { class: 'inv-client' }, opts.showClient === false ? inv.id : inv.client),
        h('span', { class: 'inv-amt num' }, fmtMoney(inv.amount, inv.currency, settings.locale)),
      ),
      h('span', { class: 'inv-mid' },
        h('span', { class: 'inv-id' }, opts.showClient === false ? '' : inv.id),
        h('span', { class: a.band === 'overdue' && !a.futureIssue ? 'inv-due late' : 'inv-due' }, dueTxt),
        riskPill(a),
      ),
      h('span', { class: 'inv-exp' }, expectedText(a, settings.locale)),
      opts.button ? h('span', { class: 'inv-cta' }, opts.button, ' →') : null,
    ),
  );
  return li;
}

export function mountInvoiceList(host: HTMLElement): () => void {
  return bind(
    store.subscribe,
    store.get,
    (s) => [s.analysis, s.settings.locale, s.needsNudge],
    (s) => {
      clear(host);
      const an = s.analysis;
      if (!an) return;
      if (an.open.length === 0) {
        host.appendChild(h('p', { class: 'empty' }, 'No open invoices — nice.'));
        return;
      }
      const chip = h('button', {
        type: 'button',
        class: 'chip-toggle',
        'aria-pressed': String(s.needsNudge),
        onClick: () => store.set({ needsNudge: !store.get().needsNudge }),
      }, 'Needs a nudge');
      const list = s.needsNudge ? an.open.filter(needsNudge) : an.open;
      host.appendChild(h('div', { class: 'filter-row' }, chip, h('span', { class: 'muted small' }, `${list.length} of ${an.open.length} open`)));
      if (list.length === 0) {
        host.appendChild(h('p', { class: 'empty' }, 'Nothing needs a nudge right now. Turn the filter off to see all open invoices.'));
        return;
      }
      host.appendChild(
        h('ul', { class: 'inv-list', 'aria-label': 'Open invoices' },
          list.map((a) => invoiceRow(a, s.settings, { onOpen: (el) => openInvoice(a.invoice.id, el) })),
        ),
      );
    },
  );
}
