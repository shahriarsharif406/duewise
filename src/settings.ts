import { LOCALES, type Settings } from './types';

const KEY = 'duewise.settings.v1';

export function defaultSettings(): Settings {
  const nav = typeof navigator !== 'undefined' ? navigator.language : 'en-US';
  const locale = (LOCALES as readonly string[]).includes(nav) ? nav : 'en-US';
  return {
    senderName: 'Your name',
    paymentInstructions: '',
    locale,
    tone: 'neutral',
    dateOrderOverride: 'auto',
    defaultTermsDays: 30,
    todayOverride: null,
    forecastCurrency: null,
    startingCash: 0,
    weeklyExpenses: 0,
    scene3d: true,
  };
}

function readRaw(): Partial<Settings> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Partial<Settings>) : {};
  } catch {
    return {};
  }
}

export function loadSettings(): Settings {
  const d = defaultSettings();
  const s = readRaw();
  const out: Settings = { ...d };
  if (typeof s.senderName === 'string') out.senderName = s.senderName;
  if (typeof s.paymentInstructions === 'string') out.paymentInstructions = s.paymentInstructions;
  if (typeof s.locale === 'string' && (LOCALES as readonly string[]).includes(s.locale)) out.locale = s.locale;
  if (s.tone === 'friendly' || s.tone === 'neutral' || s.tone === 'firm') out.tone = s.tone;
  if (s.dateOrderOverride === 'auto' || s.dateOrderOverride === 'DMY' || s.dateOrderOverride === 'MDY') out.dateOrderOverride = s.dateOrderOverride;
  if (typeof s.defaultTermsDays === 'number' && s.defaultTermsDays >= 0 && s.defaultTermsDays <= 365) out.defaultTermsDays = s.defaultTermsDays;
  if (typeof s.todayOverride === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.todayOverride)) out.todayOverride = s.todayOverride;
  if (typeof s.forecastCurrency === 'string' || s.forecastCurrency === null) out.forecastCurrency = s.forecastCurrency ?? null;
  if (typeof s.startingCash === 'number') out.startingCash = Math.max(0, s.startingCash);
  if (typeof s.weeklyExpenses === 'number') out.weeklyExpenses = Math.max(0, s.weeklyExpenses);
  if (typeof s.scene3d === 'boolean') out.scene3d = s.scene3d;
  return out;
}

/** Persist settings. Invoice data is never stored. While the demo is loaded, demo-only values are not persisted. */
export function saveSettings(s: Settings, demo: boolean): void {
  try {
    const prev = loadSettings();
    const toSave: Settings = demo
      ? { ...s, todayOverride: prev.todayOverride, forecastCurrency: prev.forecastCurrency, startingCash: prev.startingCash, weeklyExpenses: prev.weeklyExpenses }
      : s;
    localStorage.setItem(KEY, JSON.stringify(toSave));
  } catch {
    /* storage unavailable: settings last for this session only */
  }
}
