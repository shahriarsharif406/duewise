import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { importCsv } from '../src/engine/importer';
import { analyze } from '../src/engine/analyze';
import { forecast } from '../src/engine/forecast';

const tiny = readFileSync(new URL('./fixtures/tiny.csv', import.meta.url), 'utf8');
const S = { defaultTermsDays: 30, dateOrderOverride: 'auto' as const, forecastCurrency: null, startingCash: 0, weeklyExpenses: 0 };
const TODAY = 20513;
const an = analyze(importCsv(tiny, S, TODAY), S, TODAY);

describe('forecast', () => {
  it('USD with cash and expenses', () => {
    const f = forecast(an.open, 'USD', 500, 400, TODAY)!;
    expect(f.weeks.map((w) => w.likelyIn)).toEqual([0, 1000, 0, 0, 0, 0, 0, 0]);
    expect(f.weeks.map((w) => w.cautiousIn)).toEqual([0, 0, 1000, 0, 0, 0, 0, 0]);
    expect(f.weeks.map((w) => w.likelyBalance)).toEqual([100, 700, 300, -100, -500, -900, -1300, -1700]);
    expect(f.weeks.map((w) => w.cautiousBalance)).toEqual([100, -300, 300, -100, -500, -900, -1300, -1700]);
    expect(f.firstNegativeLikely).toBe(3);
    expect(f.firstNegativeCautious).toBe(1);
    expect(f.minLikely).toBe(-1700);
    expect(f.minCautious).toBe(-1700);
    expect(f.beyondLikely).toBe(0);
    expect(f.beyondCautious).toBe(0);
    expect(f.weeks[0].start).toBe(20513);
    expect(f.weeks[7].start).toBe(20562);
  });
  it('EUR with zero cash', () => {
    const f = forecast(an.open, 'EUR', 0, 0, TODAY)!;
    expect(f.weeks.map((w) => w.likelyIn)).toEqual([0, 1300, 0, 0, 0, 0, 0, 0]);
    expect(f.weeks.map((w) => w.cautiousIn)).toEqual([0, 0, 800, 500, 0, 0, 0, 0]);
    expect(f.firstNegativeLikely).toBeNull();
    expect(f.firstNegativeCautious).toBeNull();
  });
  it('GBP has no open invoices', () => {
    expect(forecast(an.open, 'GBP', 0, 0, TODAY)).toBeNull();
  });
});
