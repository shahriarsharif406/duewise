import type { DayNum, Forecast, ForecastWeek, OpenAssessment } from '../types';

export const WEEKS = 8;

export function forecast(
  open: OpenAssessment[],
  currency: string,
  startingCash: number,
  weeklyExpenses: number,
  today: DayNum,
): Forecast | null {
  const rel = open.filter((a) => !a.futureIssue && a.invoice.currency === currency);
  if (rel.length === 0) return null;
  const likelyIn = new Array<number>(WEEKS).fill(0);
  const cautiousIn = new Array<number>(WEEKS).fill(0);
  let beyondLikely = 0;
  let beyondCautious = 0;
  for (const a of rel) {
    const wl = Math.floor((a.expectedP50 - today) / 7);
    const wc = Math.floor((a.expectedP90 - today) / 7);
    if (wl < WEEKS) likelyIn[wl] += a.invoice.amount;
    else beyondLikely += a.invoice.amount;
    if (wc < WEEKS) cautiousIn[wc] += a.invoice.amount;
    else beyondCautious += a.invoice.amount;
  }
  const weeks: ForecastWeek[] = [];
  let cumL = 0;
  let cumC = 0;
  let firstNegativeLikely: number | null = null;
  let firstNegativeCautious: number | null = null;
  let minLikely = Infinity;
  let minCautious = Infinity;
  for (let k = 0; k < WEEKS; k++) {
    cumL += likelyIn[k];
    cumC += cautiousIn[k];
    const lb = startingCash + cumL - weeklyExpenses * (k + 1);
    const cb = startingCash + cumC - weeklyExpenses * (k + 1);
    if (lb < 0 && firstNegativeLikely === null) firstNegativeLikely = k;
    if (cb < 0 && firstNegativeCautious === null) firstNegativeCautious = k;
    minLikely = Math.min(minLikely, lb);
    minCautious = Math.min(minCautious, cb);
    weeks.push({
      start: today + 7 * k,
      likelyIn: likelyIn[k],
      cautiousIn: cautiousIn[k],
      expenses: weeklyExpenses,
      likelyBalance: lb,
      cautiousBalance: cb,
    });
  }
  return { currency, weeks, startingCash, weeklyExpenses, beyondLikely, beyondCautious, firstNegativeLikely, firstNegativeCautious, minLikely, minCautious };
}
