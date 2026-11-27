import { store } from '../store';
import { bind, clear, h } from './dom';
import { forecastSummary } from './text';
import { forecastSvg, forecastTableRows } from './forecastChart';
import { updateSettings } from '../actions';

let uid = 0;

export function mountForecast(host: HTMLElement, opts: { collapsible: boolean }): () => void {
  const id = `fc${++uid}`;
  const summary = h('span', { class: 'fc-summary', id: `${id}-sum` });
  const chevron = h('span', { class: 'chev', 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' });
  const toggleBtn = h('button', {
    type: 'button',
    class: 'fc-toggle',
    'aria-expanded': 'false',
    'aria-controls': `${id}-body`,
    onClick: () => store.set({ forecastOpen: !store.get().forecastOpen }),
  }, h('span', { class: 'fc-title' }, 'Cash forecast'), summary, opts.collapsible ? chevron : null);

  const cur = h('select', { id: `${id}-cur`, onChange: () => updateSettings({ forecastCurrency: cur.value }) });
  let debounce: ReturnType<typeof setTimeout> | undefined;
  const num = (field: 'startingCash' | 'weeklyExpenses', label: string) => {
    const input = h('input', {
      type: 'number', min: '0', step: '100', inputmode: 'decimal', id: `${id}-${field}`, placeholder: '0',
      onInput: () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => {
          const v = Math.max(0, Number(input.value) || 0);
          updateSettings({ [field]: v });
        }, 180);
      },
    });
    return { input, wrap: h('label', { class: 'fld', for: `${id}-${field}` }, h('span', null, label), input) };
  };
  const cash = num('startingCash', 'Starting cash');
  const exp = num('weeklyExpenses', 'Weekly expenses');
  const inputs = h('div', { class: 'fc-inputs' },
    h('label', { class: 'fld', for: `${id}-cur` }, h('span', null, 'Currency'), cur),
    cash.wrap, exp.wrap,
  );
  const chart = h('div', { class: 'fc-chart' });
  const legend = h('ul', { class: 'legend' },
    h('li', null, h('i', { class: 'sw sw-likely' }), 'Likely'),
    h('li', null, h('i', { class: 'sw sw-cautious' }), 'Cautious'),
  );
  const expLegend = h('li', null, h('i', { class: 'sw sw-exp' }), 'Expenses');
  const note = h('p', { class: 'muted small' }, 'Per currency. No exchange-rate conversion.');
  const tableHost = h('div');
  const body = h('div', { class: 'fc-body', id: `${id}-body` }, inputs, h('div', { class: 'fc-right' }, chart, h('div', { class: 'fc-meta' }, legend, note), tableHost));
  host.appendChild(h('div', { class: 'fc' }, toggleBtn, body));

  const unsubs: (() => void)[] = [];
  unsubs.push(
    bind(store.subscribe, store.get, (s) => [s.analysis, s.settings.locale], (s) => {
      const an = s.analysis;
      if (!an) return;
      const f = an.forecast;
      summary.textContent = forecastSummary(f, s.settings.locale);
      summary.title = summary.textContent;
      // currency options
      clear(cur);
      const choices = an.currencies.length ? an.currencies : ['USD'];
      choices.forEach((c) => cur.appendChild(h('option', { value: c, selected: f ? f.currency === c : false }, c)));
      if (f) cur.value = f.currency;
      if (document.activeElement !== cash.input) cash.input.value = s.settings.startingCash ? String(s.settings.startingCash) : '';
      if (document.activeElement !== exp.input) exp.input.value = s.settings.weeklyExpenses ? String(s.settings.weeklyExpenses) : '';
      clear(chart);
      clear(tableHost);
      if (!f) {
        chart.appendChild(h('p', { class: 'empty' }, 'Nothing outstanding to forecast.'));
        return;
      }
      chart.innerHTML = forecastSvg(f, s.settings.locale);
      expLegend.remove();
      if (f.weeklyExpenses > 0) legend.appendChild(expLegend);
      const rows = forecastTableRows(f, s.settings.locale);
      tableHost.appendChild(
        h('table', { class: 'sr-only' },
          h('caption', null, 'Cash forecast by week'),
          h('thead', null, h('tr', null, h('th', null, 'Week of'), h('th', null, 'Likely balance'), h('th', null, 'Cautious balance'))),
          h('tbody', null, rows.map((r) => h('tr', null, h('td', null, r.week), h('td', null, r.likely), h('td', null, r.cautious)))),
        ),
      );
    }),
  );
  unsubs.push(
    bind(store.subscribe, store.get, (s) => [s.forecastOpen], (s) => {
      const open = !opts.collapsible || s.forecastOpen;
      host.classList.toggle('fc-open', open);
      toggleBtn.setAttribute('aria-expanded', String(open));
      body.hidden = !open;
    }),
  );
  return () => unsubs.forEach((u) => u());
}
