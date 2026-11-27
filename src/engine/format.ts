import type { DayNum } from '../types';

function safe<T>(fn: (locale: string) => T, locale: string): T {
  try {
    return fn(locale);
  } catch {
    return fn('en-US');
  }
}

export function fmtMoney(v: number, cur: string, locale: string): string {
  return safe((l) => new Intl.NumberFormat(l, { style: 'currency', currency: cur }).format(v), locale);
}

/** Money without decimals for compact KPI use. */
export function fmtMoneyShort(v: number, cur: string, locale: string): string {
  return safe(
    (l) => new Intl.NumberFormat(l, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(v),
    locale,
  );
}

export function fmtDate(day: DayNum, locale: string): string {
  return safe(
    (l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(day * 86400000)),
    locale,
  );
}

export function fmtDateShort(day: DayNum, locale: string): string {
  return safe(
    (l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(day * 86400000)),
    locale,
  );
}

export function fmtDays(n: number): string {
  return n === 1 ? '1 day' : `${n} days`;
}

/** At most 1 decimal, drop trailing .0 */
export function fmtNum(n: number, digits = 1): string {
  const r = Number(n.toFixed(digits));
  return String(r);
}

export function fmtPct(r: number): string {
  return `${Math.round(r * 100)}%`;
}

/** "in 2 days", "due today", "14 days overdue" */
export function relativeDue(daysPastDue: number): string {
  if (daysPastDue === 0) return 'due today';
  if (daysPastDue < 0) return `in ${fmtDays(-daysPastDue)}`;
  return `${fmtDays(daysPastDue)} overdue`;
}

/** Risk rounded to nearest 5 percent. */
export function riskPct(risk: number): number {
  return Math.round(risk * 20) * 5;
}
