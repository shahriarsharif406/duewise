import type { FieldKey, ParseResult } from '../types';
import { ALIASES, FIELD_LABEL } from '../engine/importer';
import { h } from './dom';
import { updateSettings } from '../actions';

export function mappingChips(p: ParseResult): HTMLElement {
  const chips = Object.entries(p.mapping).map(([f, idx]) =>
    h('li', { class: 'chip' }, `${FIELD_LABEL[f as FieldKey]} → "${p.headers[idx as number]}"`),
  );
  return h('ul', { class: 'chips', 'aria-label': 'Detected columns' }, chips);
}

export function importSummary(p: ParseResult): string {
  const skipped = p.issues.filter((i) => i.action === 'skipped').length;
  return `Import: ${p.totalRows} rows${skipped ? `, ${skipped} skipped` : ''}`;
}

/** Issues table + detected mapping + ambiguity banner. */
export function importReport(p: ParseResult, opts: { canSwitch: boolean }): HTMLElement {
  const root = h('div', { class: 'import-report' });
  root.appendChild(h('p', { class: 'report-sum' }, importSummary(p)));
  if (Object.keys(p.mapping).length) root.appendChild(mappingChips(p));
  if (p.dateOrderAmbiguous && opts.canSwitch) {
    root.appendChild(
      h('div', { class: 'banner banner-amber', role: 'note' },
        h('span', null, 'Dates like 03/04/2026 are ambiguous. We read them as DD/MM/YYYY.'),
        h('button', { type: 'button', class: 'btn btn-small btn-amber', onClick: () => updateSettings({ dateOrderOverride: 'MDY' }) }, 'Switch to MM/DD/YYYY'),
      ),
    );
  }
  if (p.issues.length === 0) {
    root.appendChild(h('p', { class: 'muted' }, 'No problems found.'));
    return root;
  }
  const rows = p.issues.map((i) =>
    h('tr', null,
      h('td', { 'data-label': 'Line' }, i.line === 0 ? 'File' : String(i.line)),
      h('td', { 'data-label': 'Field' }, i.field ? FIELD_LABEL[i.field] : '—'),
      h('td', { 'data-label': 'Problem' }, i.message),
      h('td', { 'data-label': 'What we did' }, i.action === 'skipped' ? 'Skipped row' : i.action === 'adjusted' ? 'Adjusted' : 'Note'),
    ),
  );
  root.appendChild(
    h('div', { class: 'table-scroll' },
      h('table', { class: 'tbl report-tbl' },
        h('caption', { class: 'sr-only' }, 'Import issues'),
        h('thead', null, h('tr', null, ['Line', 'Field', 'Problem', 'What we did'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', null, rows),
      ),
    ),
  );
  return root;
}

export function csvHelp(): HTMLElement {
  const row = (f: FieldKey, req: string) =>
    h('div', { class: 'help-row' },
      h('dt', null, FIELD_LABEL[f], h('span', { class: 'req' }, req)),
      h('dd', null, ALIASES[f].slice(0, 6).join(', ')),
    );
  return h('div', { class: 'csv-help' },
    h('p', null, 'First row = headers. Header names are matched loosely. Comma, semicolon or tab separated.'),
    h('dl', null,
      row('client', 'required'), row('amount', 'required'), row('issued', 'required'),
      row('due', 'optional'), row('paid', 'optional'), row('currency', 'optional'),
      row('invoiceId', 'optional'), row('email', 'optional'), row('contact', 'optional'),
    ),
    h('p', null, 'No due date? We assume your default payment terms. No paid date? The invoice counts as open. Dates: 2026-03-01, 01/03/2026 or 1 Mar 2026.'),
  );
}
