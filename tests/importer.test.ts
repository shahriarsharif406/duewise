import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { importCsv, parseAmount } from '../src/engine/importer';
import { toDay } from '../src/engine/dates';

const tiny = readFileSync(new URL('./fixtures/tiny.csv', import.meta.url), 'utf8');
const S = { defaultTermsDays: 30, dateOrderOverride: 'auto' as const };
const TODAY = 20513;

describe('importer (tiny.csv)', () => {
  const r = importCsv(tiny, S, TODAY);
  it('maps headers', () => {
    expect(r.mapping).toEqual({ invoiceId: 0, client: 1, amount: 2, currency: 3, issued: 4, due: 5, paid: 6 });
    expect(r.fatal).toBeUndefined();
  });
  it('detects date order and counts rows', () => {
    expect(r.dateOrder).toBe('DMY');
    expect(r.dateOrderAmbiguous).toBe(false);
    expect(r.totalRows).toBe(14);
  });
  it('keeps 10 invoices in order', () => {
    expect(r.invoices.map((i) => i.id)).toEqual(['A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'A-6', 'B-1', 'B-2', 'B-3', 'B-4']);
    expect(r.invoices[0].amount).toBe(1000);
    expect(r.invoices[9].amount).toBe(800);
    expect(r.invoices[5].paid).toBeUndefined();
  });
  it('reports exactly 4 issues', () => {
    expect(r.issues).toHaveLength(4);
    expect(r.issues[0]).toMatchObject({ line: 12, action: 'skipped' });
    expect(r.issues[0].message).toContain('Duplicate of line 2');
    expect(r.issues[1]).toMatchObject({ line: 13, field: 'issued', action: 'skipped' });
    expect(r.issues[2]).toMatchObject({ line: 14, field: 'amount', action: 'skipped' });
    expect(r.issues[3]).toMatchObject({ line: 15, field: 'paid', action: 'skipped', message: 'Paid date is before issue date.' });
  });
});

describe('parseAmount', () => {
  it('handles formats', () => {
    expect(parseAmount('1,234.56').value).toBeCloseTo(1234.56, 4);
    expect(parseAmount('1.234,56').value).toBeCloseTo(1234.56, 4);
    expect(parseAmount('€1 200')).toEqual({ value: 1200, symbolCurrency: 'EUR' });
    expect(parseAmount('1,50').value).toBe(1.5);
    expect(parseAmount('12,345').value).toBe(12345);
    expect(parseAmount('(300)').value).toBe(-300);
    expect(parseAmount('abc').value).toBeNull();
    expect(parseAmount('USD 99.50')).toEqual({ value: 99.5, symbolCurrency: 'USD' });
  });
});

describe('importer edge cases', () => {
  it('missing due column assumes terms', () => {
    const r = importCsv('client,amount,issued\nX,100,2026-01-01\n', S, TODAY);
    const inv = r.invoices[0];
    expect(inv.issued).toBe(20454);
    expect(inv.due).toBe(20484);
    expect(inv.due).toBe(toDay(2026, 1, 31));
    expect(r.issues.filter((i) => i.action === 'adjusted')).toHaveLength(1);
    expect(r.issues.some((i) => i.line === 0 && /assumed USD/.test(i.message))).toBe(true);
  });
  it('future paid date becomes open', () => {
    const r = importCsv('client,amount,issued,due,paid\nX,100,2026-01-01,2026-01-31,2026-03-05\n', S, TODAY);
    expect(r.invoices[0].paid).toBeUndefined();
    expect(r.issues.filter((i) => i.action === 'adjusted' && i.field === 'paid')).toHaveLength(1);
  });
  it('missing client column is fatal', () => {
    const r = importCsv('amount,issued\n100,2026-01-01\n', S, TODAY);
    expect(r.fatal).toMatch(/Client/);
    expect(r.invoices).toEqual([]);
  });
  it('ambiguous dates flagged and override applies', () => {
    const csv = 'client,amount,issued,due\nX,100,03/04/2026,13/04/2026\n';
    const a = importCsv(csv, S, TODAY);
    expect(a.dateOrderAmbiguous).toBe(false); // 13 disambiguates the due column
    const csv2 = 'client,amount,issued\nX,100,03/04/2026\n';
    const b = importCsv(csv2, S, TODAY);
    expect(b.dateOrderAmbiguous).toBe(true);
    const c = importCsv(csv2, { ...S, dateOrderOverride: 'MDY' }, TODAY);
    expect(c.invoices[0].issued).toBe(toDay(2026, 3, 4));
  });
  it('quoted newline keeps physical line numbers', () => {
    const r = importCsv('client,amount,issued\n"A\nB",100,2026-01-01\nC,abc,2026-01-01\n', S, TODAY);
    expect(r.issues.find((i) => i.action === 'skipped')!.line).toBe(4);
  });
});
