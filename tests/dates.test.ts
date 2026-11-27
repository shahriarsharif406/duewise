import { describe, it, expect } from 'vitest';
import { toDay, parseDate, detectDateOrder, isoOf, fromDay } from '../src/engine/dates';

describe('dates', () => {
  it('toDay', () => {
    expect(toDay(2026, 3, 1)).toBe(20513);
    expect(toDay(2026, 11, 30)).toBe(20787);
    expect(toDay(2026, 2, 30)).toBeNull();
    expect(toDay(2024, 2, 29)).not.toBeNull();
    expect(toDay(2026, 2, 29)).toBeNull();
  });
  it('isoOf / fromDay round trip', () => {
    expect(isoOf(20513)).toBe('2026-03-01');
    expect(fromDay(20787)).toEqual({ y: 2026, m: 11, d: 30 });
  });
  it('detectDateOrder', () => {
    expect(detectDateOrder(['03/04/2026', '25/04/2026'])).toEqual({ order: 'DMY', ambiguous: false });
    expect(detectDateOrder(['04/25/2026'])).toEqual({ order: 'MDY', ambiguous: false });
    expect(detectDateOrder(['03/04/2026'])).toEqual({ order: 'DMY', ambiguous: true });
    expect(detectDateOrder(['2026-03-04'])).toEqual({ order: 'DMY', ambiguous: false });
  });
  it('parseDate', () => {
    expect(parseDate('2026-03-01T10:00:00Z')).toBe(20513);
    expect(parseDate('1 Mar 2026')).toBe(20513);
    expect(parseDate('March 1, 2026')).toBe(20513);
    expect(parseDate('03/01/2026', 'MDY')).toBe(20513);
    expect(parseDate('01/03/26', 'DMY')).toBe(20513);
    expect(parseDate('2026-03-01 08:30')).toBe(20513);
    expect(parseDate('30/02/2026', 'DMY')).toBeNull();
    expect(parseDate('hello')).toBeNull();
  });
});
