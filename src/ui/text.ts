import type { Analysis, ClientStats, Confidence, Forecast, OpenAssessment } from '../types';
import { fmtDate, fmtDateShort, fmtMoney, fmtNum, fmtPct, riskPct } from '../engine/format';
import { h, type Child } from './dom';

export const CONF_LABEL: Record<Confidence, string> = {
  ok: 'Solid data',
  low: 'Low data',
  insufficient: 'Too little data',
  none: 'No history',
};

export function confBadge(c: Confidence): HTMLElement {
  return h('span', { class: `pill conf-${c}` }, CONF_LABEL[c]);
}

export function riskLabel(a: OpenAssessment): string {
  if (a.futureIssue) return 'Not issued yet';
  if (a.band === 'overdue') return 'Overdue';
  const name = a.band === 'high' ? 'High' : a.band === 'medium' ? 'Medium' : 'Low';
  return `${name} · ~${riskPct(a.risk)}%`;
}

export function riskPill(a: OpenAssessment): HTMLElement {
  if (a.futureIssue) return h('span', { class: 'pill pill-outline' }, 'Not issued yet');
  return h('span', { class: `pill risk-${a.band}` }, riskLabel(a));
}

export function evidenceText(a: OpenAssessment): string {
  if (a.futureIssue) return 'Issue date is after today, so it is left out of risk and forecast.';
  const e = a.riskEvidence;
  if (a.basis === 'pooled' && e.clientN === 0) {
    return `Not enough history for this client — using all clients. Based on ${e.pooledN} similar invoices across all clients.`;
  }
  if (a.basis === 'beyond') {
    return 'This invoice is older than almost all paid invoices, so the dates below are a rough placeholder.';
  }
  return `Based on ${e.clientN} similar invoices from this client and ${e.pooledN} across all clients.`;
}

export function expectedText(a: OpenAssessment, locale: string): string {
  if (a.futureIssue) return 'Not issued yet';
  return `Likely by ${fmtDate(a.expectedP50, locale)} · cautious ${fmtDate(a.expectedP90, locale)}`;
}

export function clientAria(c: ClientStats): string {
  const pay = c.medianDaysToPay === null ? 'no paid invoices yet' : `usually pays in ${fmtNum(c.medianDaysToPay)} days, based on ${c.nPaid} ${c.nPaid === 1 ? 'invoice' : 'invoices'}`;
  return `${c.name}, ${pay}, ${CONF_LABEL[c.confidence].toLowerCase()}, ${c.nOpen} open`;
}

/** Plain-language pattern text for a client (see spec 5.2). Returns nodes with bold numbers. */
export function statsText(c: ClientStats): HTMLElement[] {
  const b = (t: string | number) => h('strong', null, String(t));
  const out: HTMLElement[] = [];
  if (c.nPaid >= 3) {
    const spread: Child[] =
      (c.madDaysToPay ?? 0) === 0 ? ['very consistent'] : ['spread ±', String(Math.round(c.madDaysToPay as number)), ' days'];
    out.push(
      h('p', { class: 'stats-text' },
        'Usually pays ', b(`${fmtNum(c.medianDaysToPay as number)} days`), ' after issue · 9 in 10 within ',
        b(`${Math.ceil(c.p90DaysToPay as number)} days`), ' · ', ...spread, ' · ',
        fmtPct(c.onTimeRate as number), ' on time · based on ', b(`${c.nPaid} paid invoices`), '.'),
    );
    if (c.confidence === 'low') {
      out.push(h('p', { class: 'note note-amber' }, `Based on only ${c.nPaid} paid invoices — treat as a rough guide.`));
    }
  } else if (c.confidence === 'insufficient') {
    out.push(
      h('p', { class: 'note note-coral' },
        `Only ${c.nPaid} paid invoice${c.nPaid === 1 ? '' : 's'} — too little data to describe this client. Forecasts for this client use your overall history across all clients.`),
      h('p', { class: 'stats-text' }, 'Paid in ', c.daysToPay.map((d) => `${d}`).join(' and '), ' days.'),
    );
  } else {
    out.push(h('p', { class: 'stats-text' }, 'No paid invoices yet.'));
  }
  return out;
}

export function forecastSummary(f: Forecast | null, locale: string): string {
  if (!f) return 'Nothing outstanding to forecast.';
  const m = (v: number) => fmtMoney(v, f.currency, locale);
  if (f.weeklyExpenses === 0 && f.startingCash === 0) {
    const l = f.weeks.reduce((s, w) => s + w.likelyIn, 0);
    const c = f.weeks.reduce((s, w) => s + w.cautiousIn, 0);
    let t = `Expected in next 8 weeks: ${m(l)} likely, ${m(c)} in the cautious case.`;
    if (f.beyondLikely > 0) t += ` ${m(f.beyondLikely)} expected after 8 weeks.`;
    return t;
  }
  const part = (name: string, first: number | null, min: number) =>
    first !== null
      ? `${name} case: cash goes below zero in the week of ${fmtDateShort(f.weeks[first].start, locale)}, lowest ${m(min)}.`
      : `${name} case stays above zero for 8 weeks (lowest ${m(min)}).`;
  let t = `${part('Cautious', f.firstNegativeCautious, f.minCautious)} ${part('Likely', f.firstNegativeLikely, f.minLikely)}`;
  if (f.beyondLikely > 0) t += ` ${m(f.beyondLikely)} expected after 8 weeks.`;
  return t;
}

export function openTotals(an: Analysis): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of an.clients) for (const [k, v] of Object.entries(c.openTotal)) out[k] = (out[k] ?? 0) + v;
  return out;
}

export function likelyIn30(an: Analysis): { amount: number; currency: string } | null {
  if (!an.forecast) return null;
  const cur = an.forecast.currency;
  const amount = an.open
    .filter((a) => !a.futureIssue && a.invoice.currency === cur && a.expectedP50 <= an.today + 30)
    .reduce((s, a) => s + a.invoice.amount, 0);
  return { amount, currency: cur };
}
