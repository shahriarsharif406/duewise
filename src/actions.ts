import type { DayNum, Settings } from './types';
import { store } from './store';
import { importCsv, MAX_BYTES } from './engine/importer';
import { analyze } from './engine/analyze';
import { parseDate, todayLocal } from './engine/dates';
import { SAMPLE_CSV, SAMPLE_FORECAST, SAMPLE_TODAY } from './data/sample';
import { saveSettings } from './settings';
import { toast } from './ui/toast';
import { announce } from './ui/dom';

export function effectiveToday(s: Settings): DayNum {
  if (s.todayOverride) {
    const d = parseDate(s.todayOverride, 'DMY');
    if (d !== null) return d;
  }
  return todayLocal();
}

let lastTrigger: HTMLElement | null = null;

/** Parse + analyse CSV text. Returns true when the dashboard was entered. */
export function loadCsv(text: string, opts: { sample?: boolean } = {}): boolean {
  const sample = Boolean(opts.sample);
  const base = store.get().settings;
  const settings: Settings = sample
    ? {
        ...base,
        todayOverride: SAMPLE_TODAY,
        forecastCurrency: SAMPLE_FORECAST.currency,
        startingCash: SAMPLE_FORECAST.startingCash,
        weeklyExpenses: SAMPLE_FORECAST.weeklyExpenses,
        dateOrderOverride: 'auto',
      }
    : base;
  const today = effectiveToday(settings);
  const parse = importCsv(text, settings, today);
  if (parse.invoices.length === 0) {
    store.set({ parse, landingError: parse, reading: false, view: 'landing' });
    return false;
  }
  const analysis = analyze(parse, settings, today);
  store.set({
    view: 'dashboard',
    settings,
    csvText: text,
    parse,
    analysis,
    today,
    isSample: sample,
    landingError: null,
    reading: false,
    drawer: null,
    highlight: null,
    leftTab: 'clients',
    popover: !sample && parse.dateOrderAmbiguous ? 'import' : null,
    forecastOpen: false,
  });
  return true;
}

export async function readFile(file: File): Promise<void> {
  store.set({ reading: true, landingError: null });
  try {
    if (file.size > MAX_BYTES) {
      store.set({
        reading: false,
        landingError: {
          invoices: [], issues: [], mapping: {}, headers: [], delimiter: ',', dateOrder: 'DMY', dateOrderAmbiguous: false, totalRows: 0,
          fatal: 'File too large (max 5 MB / 5,000 rows).',
        },
      });
      return;
    }
    const text = await file.text();
    await new Promise((r) => setTimeout(r, 30));
    loadCsv(text);
  } catch {
    store.set({
      reading: false,
      landingError: {
        invoices: [], issues: [], mapping: {}, headers: [], delimiter: ',', dateOrder: 'DMY', dateOrderAmbiguous: false, totalRows: 0,
        fatal: "Couldn't read that file. Please choose a .csv file.",
      },
    });
  }
}

export function trySample(): void {
  store.set({ reading: true, landingError: null });
  setTimeout(() => loadCsv(SAMPLE_CSV, { sample: true }), 30);
}

export function downloadSample(): void {
  const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'duewise-sample.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function newImport(): void {
  store.set({ view: 'landing', csvText: null, parse: null, analysis: null, drawer: null, popover: null, landingError: null, highlight: null, isSample: false });
}

const REIMPORT_KEYS: (keyof Settings)[] = ['dateOrderOverride', 'defaultTermsDays', 'todayOverride'];
const FORECAST_KEYS: (keyof Settings)[] = ['forecastCurrency', 'startingCash', 'weeklyExpenses'];

export function updateSettings(partial: Partial<Settings>): void {
  const st = store.get();
  const prev = st.settings;
  const next: Settings = { ...prev, ...partial };
  const changed = (keys: (keyof Settings)[]) => keys.some((k) => prev[k] !== next[k]);
  if (partial.todayOverride !== undefined && st.isSample) {
    // Changing the as-of date means this is no longer the pure demo.
    store.set({ isSample: false });
  }
  if (st.csvText && changed(REIMPORT_KEYS)) {
    const today = effectiveToday(next);
    const parse = importCsv(st.csvText, next, today);
    if (parse.invoices.length === 0) {
      toast("That setting leaves no usable invoices, so it wasn't applied.");
      return;
    }
    store.set({ settings: next, parse, today, analysis: analyze(parse, next, today) });
  } else if (st.csvText && changed(FORECAST_KEYS) && st.parse) {
    store.set({ settings: next, analysis: analyze(st.parse, next, st.today) });
  } else {
    store.set({ settings: next });
  }
  saveSettings(next, store.get().isSample);
}

export function openClient(key: string, trigger?: HTMLElement | null): void {
  if (trigger) lastTrigger = trigger;
  const s = store.get();
  store.set({ drawer: { mode: 'client', key }, drawerSeq: s.drawerSeq + 1, popover: null });
}

export function openInvoice(id: string, trigger?: HTMLElement | null, from?: string): void {
  if (trigger) lastTrigger = trigger;
  const s = store.get();
  store.set({ drawer: { mode: 'invoice', id, from }, drawerSeq: s.drawerSeq + 1, popover: null });
}

export function closeDrawer(): void {
  if (!store.get().drawer) return;
  store.set({ drawer: null });
  const t = lastTrigger;
  lastTrigger = null;
  if (t && t.isConnected) t.focus();
  else document.querySelector<HTMLElement>('.tab[aria-selected="true"]')?.focus();
}

export function setPopover(p: 'settings' | 'import' | 'menu' | null): void {
  store.set({ popover: p });
}

export function copyText(text: string): void {
  const done = (ok: boolean) => {
    toast(ok ? 'Copied' : 'Copy failed — select the text manually');
    announce(ok ? 'Copied' : 'Copy failed');
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => done(true), () => fallbackCopy(text, done));
  } else fallbackCopy(text, done);
}

function fallbackCopy(text: string, done: (ok: boolean) => void): void {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  done(ok);
}
