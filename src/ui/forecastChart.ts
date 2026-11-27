import type { Forecast } from '../types';
import { fmtDateShort, fmtMoney } from '../engine/format';
import { esc } from './dom';
import { forecastSummary } from './text';

const W = 560;
const HGT = 160;
const L = 46;
const R = 24;
const T = 12;
const B = 26;

function niceStep(range: number): number {
  const raw = range / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

/** Pure SVG string for the 8-week forecast. */
export function forecastSvg(f: Forecast, locale: string): string {
  const cashMode = f.startingCash === 0 && f.weeklyExpenses === 0;
  const likely = f.weeks.map((w) => w.likelyBalance);
  const cautious = f.weeks.map((w) => w.cautiousBalance);
  const noPay = f.weeks.map((_, k) => f.startingCash - f.weeklyExpenses * (k + 1));
  const showExp = f.weeklyExpenses > 0;
  const all = [0, ...likely, ...cautious, ...(showExp ? noPay : [])];
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  if (hi - lo < 1) hi = lo + 1;
  const step = niceStep(hi - lo);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const x = (k: number) => L + ((W - L - R) * k) / 7;
  const y = (v: number) => T + (HGT - T - B) * (1 - (v - lo) / (hi - lo));
  const compact = (() => {
    try {
      return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
    } catch {
      return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
    }
  })();
  const pts = (arr: number[]) => arr.map((v, k) => `${x(k).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const band = `${pts(likely)} ${[...cautious].map((v, k) => `${x(k).toFixed(1)},${y(v).toFixed(1)}`).reverse().join(' ')}`;
  let grid = '';
  for (let v = lo; v <= hi + step / 2; v += step) {
    grid += `<line class="fc-grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="fc-tick" x="${L - 6}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${esc(compact.format(v))}</text>`;
  }
  let xl = '';
  f.weeks.forEach((w, k) => {
    xl += `<text class="fc-tick" x="${x(k).toFixed(1)}" y="${HGT - 8}" text-anchor="middle">${esc(fmtDateShort(w.start, locale))}</text>`;
  });
  let dots = '';
  cautious.forEach((v, k) => {
    if (v < 0) dots += `<circle class="fc-neg" cx="${x(k).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4"/>`;
  });
  const zero = `<line class="fc-zero" x1="${L}" x2="${W - R}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>`;
  const title = cashMode ? 'Cumulative expected receipts' : 'Cash forecast';
  return `<svg class="fc-svg" viewBox="0 0 ${W} ${HGT}" role="img" preserveAspectRatio="xMidYMid meet">
<title>${esc(title)}</title><desc>${esc(forecastSummary(f, locale))}</desc>
${grid}${zero}
<polygon class="fc-band" points="${band}"/>
${showExp ? `<polyline class="fc-exp" points="${pts(noPay)}" fill="none"/>` : ''}
<polyline class="fc-cautious" points="${pts(cautious)}" fill="none"/>
<polyline class="fc-likely" points="${pts(likely)}" fill="none"/>
${dots}${xl}
</svg>`;
}

export function forecastTableRows(f: Forecast, locale: string): { week: string; likely: string; cautious: string }[] {
  return f.weeks.map((w) => ({
    week: fmtDateShort(w.start, locale),
    likely: fmtMoney(w.likelyBalance, f.currency, locale),
    cautious: fmtMoney(w.cautiousBalance, f.currency, locale),
  }));
}
