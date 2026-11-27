import { store } from '../store';
import { h } from './dom';
import { LOCALES, type Settings, type Tone } from '../types';
import { updateSettings } from '../actions';
import { isoOf, todayLocal } from '../engine/dates';

export function settingsPanel(onClose: () => void): HTMLElement {
  const s: Settings = store.get().settings;
  const asOf = store.get().today;
  const fld = (id: string, label: string, control: HTMLElement, hint?: string) =>
    h('div', { class: 'fld fld-col' }, h('label', { for: id }, label), control, hint ? h('p', { class: 'muted small', id: `${id}-hint` }, hint) : null);

  const name = h('input', { id: 'st-name', type: 'text', value: s.senderName, autocomplete: 'off', onInput: () => updateSettings({ senderName: name.value }) });
  const pay = h('textarea', { id: 'st-pay', rows: '3', placeholder: 'e.g. Bank transfer to the account on the invoice, or a payment link', onInput: () => updateSettings({ paymentInstructions: pay.value }) });
  pay.value = s.paymentInstructions;
  const loc = h('select', { id: 'st-loc', 'aria-describedby': 'st-loc-hint', onChange: () => updateSettings({ locale: loc.value }) },
    LOCALES.map((l) => h('option', { value: l, selected: l === s.locale }, l)));
  const tone = h('select', { id: 'st-tone', onChange: () => updateSettings({ tone: tone.value as Tone }) },
    (['friendly', 'neutral', 'firm'] as Tone[]).map((t) => h('option', { value: t, selected: t === s.tone }, t[0].toUpperCase() + t.slice(1))));
  const dfmt = h('select', { id: 'st-date', onChange: () => updateSettings({ dateOrderOverride: dfmt.value as Settings['dateOrderOverride'] }) },
    [['auto', 'Auto-detect'], ['DMY', 'DD/MM/YYYY'], ['MDY', 'MM/DD/YYYY']].map(([v, l]) => h('option', { value: v, selected: v === s.dateOrderOverride }, l)));
  const terms = h('input', { id: 'st-terms', type: 'number', min: '0', max: '365', step: '1', value: String(s.defaultTermsDays), onChange: () => {
    const v = Math.min(365, Math.max(0, Math.round(Number(terms.value) || 0)));
    updateSettings({ defaultTermsDays: v });
  } });
  const asof = h('input', { id: 'st-asof', type: 'date', value: isoOf(asOf), onChange: () => {
    if (asof.value) updateSettings({ todayOverride: asof.value });
  } });
  const reset = h('button', { type: 'button', class: 'btn btn-small btn-light', onClick: () => {
    updateSettings({ todayOverride: null });
    asof.value = isoOf(todayLocal());
  } }, 'Reset to today');
  const sceneChk = h('input', { id: 'st-3d', type: 'checkbox', checked: s.scene3d, onChange: () => updateSettings({ scene3d: sceneChk.checked }) });

  const root = h('div', { class: 'settings', role: 'dialog', 'aria-label': 'Settings', 'aria-modal': 'false' },
    h('div', { class: 'pop-head' }, h('h2', { tabindex: '-1', id: 'pop-h' }, 'Settings'),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close settings', onClick: onClose },
        h('span', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' }))),
    fld('st-name', 'Your name / business', name, 'Signs the follow-up messages.'),
    fld('st-pay', 'Payment instructions', pay, 'Added to messages exactly as you type it.'),
    h('div', { class: 'two' },
      fld('st-loc', 'Format locale', loc, 'Formats numbers and dates. Message text is English.'),
      fld('st-tone', 'Default tone', tone),
    ),
    h('div', { class: 'two' },
      fld('st-date', 'Date format', dfmt, 'Re-reads the current CSV.'),
      fld('st-terms', 'Default payment terms (days)', terms, 'Used when a row has no due date.'),
    ),
    h('div', { class: 'fld fld-col' }, h('label', { for: 'st-asof' }, 'As-of date'), h('div', { class: 'inline' }, asof, reset)),
    h('label', { class: 'check', for: 'st-3d' }, sceneChk, h('span', null, '3D scene')),
    h('p', { class: 'muted small' }, 'Settings are saved in this browser. Invoice data is never saved.'),
  );
  return root;
}
