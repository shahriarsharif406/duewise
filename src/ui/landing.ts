import { store } from '../store';
import { bind, clear, h } from './dom';
import { brandIcon, coinStackSvg } from './icons';
import { csvHelp, importReport } from './importReport';
import { downloadSample, readFile, trySample } from '../actions';

export function mountLanding(root: HTMLElement): () => void {
  clear(root);
  const fileInput = h('input', {
    type: 'file',
    accept: '.csv,text/csv,text/plain',
    class: 'sr-only',
    tabindex: '-1',
    'aria-hidden': 'true',
    onChange: () => {
      const f = fileInput.files?.[0];
      if (f) void readFile(f);
      fileInput.value = '';
    },
  });
  const openPicker = () => fileInput.click();

  const sampleBtn = h('button', { type: 'button', class: 'btn btn-primary btn-xl', onClick: () => trySample() },
    h('span', { class: 'spinner', 'aria-hidden': 'true' }),
    h('span', { class: 'btn-label' }, 'Try sample data'),
  );

  const helpId = 'drop-help';
  const drop = h('div', {
    class: 'drop',
    role: 'button',
    tabindex: '0',
    'aria-describedby': helpId,
    onClick: openPicker,
    onKeydown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPicker();
      }
    },
    onDragenter: (e: Event) => { e.preventDefault(); drop.classList.add('over'); },
    onDragover: (e: Event) => { e.preventDefault(); drop.classList.add('over'); },
    onDragleave: () => drop.classList.remove('over'),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      drop.classList.remove('over');
      const f = e.dataTransfer?.files?.[0];
      if (f) void readFile(f);
    },
  },
    h('span', { class: 'drop-icon', 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M12 16V5m0 0-4 4m4-4 4 4M5 15v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' }),
    h('span', null, 'Drop invoice CSV here or ', h('strong', null, 'browse')),
  );
  const help = h('p', { id: helpId, class: 'drop-help' }, 'One row per invoice. Needs client, amount and issue date. Paid date optional.');

  const errorHost = h('div', { 'aria-live': 'polite' });
  const details = h('details', { class: 'csv-details' }, h('summary', null, 'CSV format'), csvHelp());

  const panel = h('section', { class: 'panel landing-panel', 'aria-labelledby': 'landing-h1' },
    h('div', { class: 'brand-row' },
      h('span', { class: 'brand-glyph', html: brandIcon(34) }),
      h('span', { class: 'brand' }, 'DueWise'),
    ),
    h('h1', { id: 'landing-h1' }, 'Know when your clients will really pay.'),
    h('p', { class: 'lede' }, "Load your invoice CSV. See each client's real payment pattern, which invoices will slip, and when the cash lands — with honest uncertainty."),
    sampleBtn,
    drop,
    help,
    errorHost,
    h('p', { class: 'privacy' }, 'Runs entirely in your browser. Nothing is uploaded. No account.'),
    h('div', { class: 'link-row' },
      h('button', { type: 'button', class: 'linklike', 'aria-expanded': 'false', onClick: (e: Event) => {
        details.open = !details.open;
        (e.currentTarget as HTMLElement).setAttribute('aria-expanded', String(details.open));
        if (details.open) details.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } }, 'CSV format'),
      h('span', { 'aria-hidden': 'true' }, '·'),
      h('button', { type: 'button', class: 'linklike', onClick: downloadSample }, 'Download sample CSV'),
    ),
    details,
  );
  // The summary inside <details> is redundant with the link; keep it for no-JS-state clarity but hide it visually.
  details.querySelector('summary')!.classList.add('sr-only');

  const strip = h('div', { class: 'landing-strip', 'aria-hidden': 'true' },
    h('div', { class: 'strip-row' },
      h('div', { html: coinStackSvg({ sand: '#E9B949', openShare: 0.2, openCount: 2, overdueCount: 0, confidence: 'ok' }) }),
      h('div', { html: coinStackSvg({ sand: '#F0643C', openShare: 0.55, openCount: 4, overdueCount: 2, confidence: 'ok' }) }),
      h('div', { html: coinStackSvg({ sand: '#EBA043', openShare: 0.4, openCount: 1, overdueCount: 0, confidence: 'insufficient' }) }),
    ),
    h('div', { class: 'strip-desk' }),
  );
  const legend = h('ul', { class: 'landing-legend' },
    h('li', null, 'Gold coins: pays on time'),
    h('li', null, 'Coral coins: pay late'),
    h('li', null, 'Silver under glass: too little data'),
  );

  const main = h('main', { class: 'landing', id: 'main' }, h('div', { class: 'landing-inner' }, panel, legend), strip);
  root.appendChild(main);
  root.appendChild(fileInput);

  const stopWindowDrop = (e: DragEvent) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files') && !drop.contains(e.target as Node)) e.preventDefault();
  };
  window.addEventListener('dragover', stopWindowDrop);
  window.addEventListener('drop', stopWindowDrop);

  const unsub = bind(store.subscribe, store.get, (s) => [s.reading, s.landingError], (s) => {
    sampleBtn.disabled = s.reading;
    sampleBtn.setAttribute('aria-busy', String(s.reading));
    sampleBtn.classList.toggle('busy', s.reading);
    sampleBtn.querySelector('.btn-label')!.textContent = s.reading ? 'Reading…' : 'Try sample data';
    clear(errorHost);
    if (s.landingError) {
      const e = s.landingError;
      errorHost.appendChild(
        h('div', { class: 'error-box', role: 'alert' },
          h('strong', null, e.fatal ?? 'Something went wrong.'),
          e.issues.length || Object.keys(e.mapping).length ? importReport(e, { canSwitch: false }) : null,
        ),
      );
    }
  });

  return () => {
    unsub();
    window.removeEventListener('dragover', stopWindowDrop);
    window.removeEventListener('drop', stopWindowDrop);
  };
}
