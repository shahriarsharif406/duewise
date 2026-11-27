import type { Analysis, ClientStats, Invoice, OpenAssessment, ParseResult, Settings, DayNum } from '../types';
import { clientStats } from './stats';
import { assess } from './risk';
import { forecast } from './forecast';

type AnalyzeSettings = Pick<Settings, 'forecastCurrency' | 'startingCash' | 'weeklyExpenses'>;

export function analyze(parse: Pick<ParseResult, 'invoices'>, settings: AnalyzeSettings, today: DayNum): Analysis {
  const byClient = new Map<string, Invoice[]>();
  for (const inv of parse.invoices) {
    const list = byClient.get(inv.clientKey);
    if (list) list.push(inv);
    else byClient.set(inv.clientKey, [inv]);
  }
  const stats = new Map<string, ClientStats>();
  for (const [k, list] of byClient) stats.set(k, clientStats(list, today));

  const pooledDaysLate: number[] = [];
  const pooledDaysToPay: number[] = [];
  for (const cs of stats.values()) {
    pooledDaysLate.push(...cs.daysLate);
    pooledDaysToPay.push(...cs.daysToPay);
  }
  pooledDaysLate.sort((a, b) => a - b);
  pooledDaysToPay.sort((a, b) => a - b);

  const open: OpenAssessment[] = parse.invoices
    .filter((i) => i.paid === undefined)
    .map((i) => assess(i, stats.get(i.clientKey), pooledDaysLate, today));
  const rank = (a: OpenAssessment) => (a.futureIssue ? 2 : a.band === 'overdue' ? 0 : 1);
  open.sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    if (ra === 0 && a.daysPastDue !== b.daysPastDue) return b.daysPastDue - a.daysPastDue;
    if (ra === 1 && a.risk !== b.risk) return b.risk - a.risk;
    return a.invoice.due - b.invoice.due || a.invoice.id.localeCompare(b.invoice.id);
  });

  const clients = [...stats.values()].sort((a, b) => {
    const oa = a.openTotal[a.primaryCurrency] ?? 0;
    const ob = b.openTotal[b.primaryCurrency] ?? 0;
    return ob - oa || a.name.localeCompare(b.name);
  });

  const openByCur: Record<string, number> = {};
  const allCur = new Set<string>();
  for (const inv of parse.invoices) {
    allCur.add(inv.currency);
    if (inv.paid === undefined && inv.issued <= today) openByCur[inv.currency] = (openByCur[inv.currency] ?? 0) + inv.amount;
  }
  const currencies = [...allCur].sort((a, b) => (openByCur[b] ?? 0) - (openByCur[a] ?? 0) || a.localeCompare(b));
  const fcCur =
    settings.forecastCurrency && allCur.has(settings.forecastCurrency)
      ? settings.forecastCurrency
      : currencies.find((c) => (openByCur[c] ?? 0) > 0) ?? null;
  const fc = fcCur ? forecast(open, fcCur, settings.startingCash, settings.weeklyExpenses, today) : null;

  return { today, clients, pooledDaysLate, pooledDaysToPay, open, currencies, forecast: fc };
}
