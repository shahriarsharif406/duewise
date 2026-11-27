import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { importCsv } from '../src/engine/importer';
import { analyze } from '../src/engine/analyze';
import { toDay } from '../src/engine/dates';

const csv = readFileSync(new URL('../src/data/sample-invoices.csv', import.meta.url), 'utf8');
const TODAY = toDay(2026, 11, 30)!;
const S = { defaultTermsDays: 30, dateOrderOverride: 'auto' as const, forecastCurrency: 'USD', startingCash: 2000, weeklyExpenses: 3000 };
const r = importCsv(csv, S, TODAY);
const an = analyze(r, S, TODAY);
const client = (n: string) => an.clients.find((c) => c.name === n)!;
const open = (id: string) => an.open.find((o) => o.invoice.id === id)!;

describe('sample dataset', () => {
  it('counts', () => {
    expect(TODAY).toBe(20787);
    expect(r.invoices).toHaveLength(43);
    expect(r.issues).toHaveLength(0);
    expect(an.clients).toHaveLength(6);
    expect(r.invoices.filter((i) => i.paid !== undefined)).toHaveLength(36);
    expect(an.open).toHaveLength(7);
    expect(an.currencies.sort()).toEqual(['EUR', 'GBP', 'USD']);
  });
  it('client stats', () => {
    const n = client('Northwind Studio');
    expect(n.nPaid).toBe(9);
    expect(n.confidence).toBe('ok');
    expect(n.medianDaysToPay).toBe(29);
    expect(n.p90DaysToPay).toBeCloseTo(30.2, 4);
    expect(n.onTimeRate).toBeCloseTo(0.8889, 4);
    const a = client('Atlas Logistics');
    expect(a.nPaid).toBe(8);
    expect(a.medianDaysToPay).toBe(48);
    expect(a.onTimeRate).toBe(0);
    expect(a.medianDaysLate).toBe(18);
    expect(client('Lumen Apps').confidence).toBe('low');
    expect(client('Lumen Apps').nPaid).toBe(4);
    expect(client('Pinecone Media').confidence).toBe('insufficient');
    expect(client('Pinecone Media').nPaid).toBe(2);
  });
  it('risk', () => {
    expect(open('INV-1040').risk).toBeCloseTo(0.9174, 4);
    expect(open('INV-1040').band).toBe('high');
    expect(open('INV-1040').basis).toBe('client');
    expect(open('INV-1042').risk).toBeCloseTo(0.2431, 4);
    expect(open('INV-1042').band).toBe('low');
    expect(open('INV-1042').basis).toBe('client');
    expect(open('INV-1043').risk).toBeCloseTo(0.7273, 4);
    expect(open('INV-1043').band).toBe('high');
    expect(open('INV-1043').basis).toBe('client');
    expect(open('INV-1039').band).toBe('overdue');
    expect(open('INV-1039').basis).toBe('pooled');
    expect(open('INV-1036').band).toBe('overdue');
    expect(open('INV-1036').basis).toBe('beyond');
    expect(open('INV-1038').band).toBe('overdue');
    expect(open('INV-1038').basis).toBe('pooled');
    expect(open('INV-1041').band).toBe('overdue');
    expect(open('INV-1041').basis).toBe('pooled');
  });
  it('forecast', () => {
    const f = an.forecast!;
    expect(f.currency).toBe('USD');
    expect(f.weeks.map((w) => w.likelyIn)).toEqual([1200, 9700, 4800, 0, 0, 0, 0, 0]);
    expect(f.weeks.map((w) => w.cautiousIn)).toEqual([0, 8800, 0, 0, 6900, 0, 0, 0]);
    expect(f.weeks[0].cautiousBalance).toBe(-1000);
    expect(f.firstNegativeCautious).toBe(0);
    expect(f.firstNegativeLikely).toBe(5);
  });
});
