import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { importCsv } from '../src/engine/importer';
import { analyze } from '../src/engine/analyze';
import { quantile, mad, median } from '../src/engine/stats';

const tiny = readFileSync(new URL('./fixtures/tiny.csv', import.meta.url), 'utf8');
const S = { defaultTermsDays: 30, dateOrderOverride: 'auto' as const, forecastCurrency: null, startingCash: 0, weeklyExpenses: 0 };
export const TODAY = 20513;
const an = analyze(importCsv(tiny, S, TODAY), S, TODAY);

describe('quantile helpers', () => {
  it('basic', () => {
    expect(quantile([20, 25, 30, 35, 40], 0.9)).toBe(38);
    expect(quantile([10, 30], 0.9)).toBe(28);
    expect(quantile([], 0.5)).toBeNull();
    expect(mad([30, 30, 30])).toBe(0);
    expect(quantile([30, 30, 30], 0.9)).toBe(30);
    expect(median([3, 1, 2])).toBe(2);
  });
});

describe('client stats', () => {
  it('Acme Studio', () => {
    const c = an.clients.find((x) => x.name === 'Acme Studio')!;
    expect(c.nPaid).toBe(5);
    expect(c.confidence).toBe('low');
    expect(c.daysToPay).toEqual([20, 25, 30, 35, 40]);
    expect(c.medianDaysToPay).toBe(30);
    expect(c.p25DaysToPay).toBe(25);
    expect(c.p75DaysToPay).toBe(35);
    expect(c.p90DaysToPay).toBe(38);
    expect(c.madDaysToPay).toBeCloseTo(7.413, 3);
    expect(c.daysLate).toEqual([-10, -5, 0, 5, 10]);
    expect(c.medianDaysLate).toBe(0);
    expect(c.onTimeRate).toBeCloseTo(0.6, 4);
    expect(c.nOpen).toBe(1);
    expect(c.openTotal).toEqual({ USD: 1000 });
    expect(c.paidTotal).toEqual({ USD: 5000 });
    expect(c.openShare).toBeCloseTo(1000 / 6000, 4);
  });
  it('Beta GmbH', () => {
    const c = an.clients.find((x) => x.name === 'Beta GmbH')!;
    expect(c.nPaid).toBe(2);
    expect(c.confidence).toBe('insufficient');
    expect(c.daysToPay).toEqual([10, 30]);
    expect(c.medianDaysToPay).toBe(20);
    expect(c.p90DaysToPay).toBe(28);
    expect(c.madDaysToPay).toBeCloseTo(14.826, 3);
    expect(c.daysLate).toEqual([-4, 16]);
    expect(c.onTimeRate).toBeCloseTo(0.5, 4);
    expect(c.nOpen).toBe(2);
    expect(c.nOverdue).toBe(1);
    expect(c.openTotal).toEqual({ EUR: 1300 });
  });
  it('pooled', () => {
    expect(an.pooledDaysToPay).toEqual([10, 20, 25, 30, 30, 35, 40]);
    expect(median(an.pooledDaysToPay)).toBe(30);
    expect(quantile(an.pooledDaysToPay, 0.9)).toBeCloseTo(37, 4);
    expect(an.pooledDaysLate).toEqual([-10, -5, -4, 0, 5, 10, 16]);
    expect(median(an.pooledDaysLate)).toBe(0);
    expect(quantile(an.pooledDaysLate, 0.9)).toBeCloseTo(12.4, 4);
  });
});
