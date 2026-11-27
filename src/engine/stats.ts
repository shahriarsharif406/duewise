import type { ClientStats, Confidence, DayNum, Invoice } from '../types';

export function quantile(xs: number[], q: number): number | null {
  const n = xs.length;
  if (n === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const h = (n - 1) * q;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  return s[lo] + (h - lo) * (s[hi] - s[lo]);
}

export function median(xs: number[]): number | null {
  return quantile(xs, 0.5);
}

export function mad(xs: number[]): number | null {
  const m = median(xs);
  if (m === null) return null;
  const dev = median(xs.map((x) => Math.abs(x - m))) as number;
  return 1.4826 * dev;
}

export function confidenceOf(n: number): Confidence {
  return n === 0 ? 'none' : n < 3 ? 'insufficient' : n < 6 ? 'low' : 'ok';
}

const add = (rec: Record<string, number>, k: string, v: number) => {
  rec[k] = (rec[k] ?? 0) + v;
};

export function clientStats(invoices: Invoice[], today: DayNum): ClientStats {
  const name = invoices[0].client;
  const key = invoices[0].clientKey;
  const daysToPay: number[] = [];
  const daysLate: number[] = [];
  const paidTotal: Record<string, number> = {};
  const openTotal: Record<string, number> = {};
  const billed: Record<string, number> = {};
  let nOpen = 0;
  let nOverdue = 0;
  for (const inv of invoices) {
    add(billed, inv.currency, inv.amount);
    if (inv.paid !== undefined) {
      if (inv.issued <= today) {
        daysToPay.push(inv.paid - inv.issued);
        daysLate.push(inv.paid - inv.due);
      }
      add(paidTotal, inv.currency, inv.amount);
    } else if (inv.issued <= today) {
      nOpen++;
      add(openTotal, inv.currency, inv.amount);
      if (today > inv.due) nOverdue++;
    }
  }
  daysToPay.sort((a, b) => a - b);
  daysLate.sort((a, b) => a - b);
  const currencies = Object.keys(billed).sort((a, b) => billed[b] - billed[a] || a.localeCompare(b));
  const primaryCurrency = currencies[0];
  const nPaid = daysToPay.length;
  const o = openTotal[primaryCurrency] ?? 0;
  const p = paidTotal[primaryCurrency] ?? 0;
  return {
    key,
    name,
    currencies,
    primaryCurrency,
    nPaid,
    nOpen,
    nOverdue,
    confidence: confidenceOf(nPaid),
    daysToPay,
    daysLate,
    medianDaysToPay: median(daysToPay),
    p25DaysToPay: quantile(daysToPay, 0.25),
    p75DaysToPay: quantile(daysToPay, 0.75),
    p90DaysToPay: quantile(daysToPay, 0.9),
    madDaysToPay: mad(daysToPay),
    medianDaysLate: median(daysLate),
    onTimeRate: nPaid === 0 ? null : daysLate.filter((x) => x <= 0).length / nPaid,
    paidTotal,
    openTotal,
    openShare: o + p === 0 ? 0 : o / (o + p),
  };
}
