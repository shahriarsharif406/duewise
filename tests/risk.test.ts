import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { importCsv } from '../src/engine/importer';
import { analyze } from '../src/engine/analyze';

const tiny = readFileSync(new URL('./fixtures/tiny.csv', import.meta.url), 'utf8');
const S = { defaultTermsDays: 30, dateOrderOverride: 'auto' as const, forecastCurrency: null, startingCash: 0, weeklyExpenses: 0 };
const TODAY = 20513;
const an = analyze(importCsv(tiny, S, TODAY), S, TODAY);
const get = (id: string) => an.open.find((o) => o.invoice.id === id)!;

describe('risk', () => {
  it('A-6', () => {
    const a = get('A-6');
    expect(a.daysPastDue).toBe(-11);
    expect(a.risk).toBeCloseTo(23 / 56, 4);
    expect(a.band).toBe('medium');
    expect(a.basis).toBe('client');
    expect(a.riskEvidence).toEqual({ clientN: 5, clientLate: 2, pooledN: 7, pooledLate: 3 });
    expect(a.expectedP50).toBe(20524);
    expect(a.expectedP90).toBe(20532);
  });
  it('B-3', () => {
    const a = get('B-3');
    expect(a.daysPastDue).toBe(26);
    expect(a.risk).toBe(1);
    expect(a.band).toBe('overdue');
    expect(a.basis).toBe('beyond');
    expect(a.riskEvidence).toEqual({ clientN: 0, clientLate: 0, pooledN: 0, pooledLate: 0 });
    expect(a.expectedP50).toBe(20520);
    expect(a.expectedP90).toBe(20534);
  });
  it('B-4', () => {
    const a = get('B-4');
    expect(a.daysPastDue).toBe(-5);
    expect(a.risk).toBeCloseTo(0.5, 4);
    expect(a.band).toBe('medium');
    expect(a.basis).toBe('pooled');
    expect(a.riskEvidence).toEqual({ clientN: 0, clientLate: 0, pooledN: 6, pooledLate: 3 });
    expect(a.expectedP50).toBe(20521);
    expect(a.expectedP90).toBe(20531);
  });
  it('open order', () => {
    expect(an.open.map((o) => o.invoice.id)).toEqual(['B-3', 'B-4', 'A-6']);
  });
  it('no paid history', () => {
    const s = analyze(importCsv('client,amount,issued,due\nZ,100,2026-02-20,2026-03-20\n', S, TODAY), S, TODAY);
    expect(s.open[0].risk).toBeCloseTo(0.5, 4);
    expect(s.open[0].basis).toBe('beyond');
  });
  it('future issue is excluded', () => {
    const s = analyze(importCsv('client,amount,issued,due\nZ,100,2026-04-01,2026-05-01\n', S, TODAY), S, TODAY);
    expect(s.open[0].futureIssue).toBe(true);
    expect(s.forecast).toBeNull();
  });
});
