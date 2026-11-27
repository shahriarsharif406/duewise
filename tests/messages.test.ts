import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { importCsv } from '../src/engine/importer';
import { buildLadder, currentStage, CORE, SUBJECT } from '../src/engine/messages';
import { fmtDate, fmtMoney } from '../src/engine/format';

const tiny = readFileSync(new URL('./fixtures/tiny.csv', import.meta.url), 'utf8');
const S0 = { defaultTermsDays: 30, dateOrderOverride: 'auto' as const };
const TODAY = 20513;
const inv = importCsv(tiny, S0, TODAY).invoices;
const byId = (id: string) => inv.find((i) => i.id === id)!;
const settings = (over: Partial<{ locale: string; paymentInstructions: string }> = {}) => ({
  senderName: 'Sam Rivera',
  paymentInstructions: '',
  locale: 'en-US',
  ...over,
});
const norm = (s: string) => s.replace(/\s/g, ' ');

describe('currentStage', () => {
  it('maps offsets', () => {
    expect(currentStage(-5)).toBeNull();
    expect(currentStage(-2)).toBe('headsUp');
    expect(currentStage(0)).toBe('dueDay');
    expect(currentStage(3)).toBe('polite');
    expect(currentStage(8)).toBe('firm');
    expect(currentStage(21)).toBe('firm');
    expect(currentStage(22)).toBe('final');
  });
});

describe('format', () => {
  it('money and dates', () => {
    expect(fmtMoney(1000, 'USD', 'en-US')).toBe('$1,000.00');
    expect(fmtMoney(500, 'EUR', 'en-GB')).toBe('€500.00');
    expect(norm(fmtMoney(500, 'EUR', 'de-DE'))).toBe('500,00 €');
    expect(fmtDate(20524, 'en-US')).toBe('Mar 12, 2026');
    expect(fmtDate(20524, 'en-GB')).toBe('12 Mar 2026');
  });
});

describe('ladder', () => {
  it('B-3 neutral en-GB', () => {
    const l = buildLadder(byId('B-3'), 'neutral', settings({ locale: 'en-GB' }), TODAY);
    expect(l.currentStage).toBe('final');
    expect(l.steps.map((s) => s.status)).toEqual(['past', 'past', 'past', 'past', 'current']);
    const f = l.steps[4];
    expect(f.subject).toBe('Final reminder: invoice B-3 (€500.00)');
    expect(f.body).toBe(
      'Hello Beta GmbH team,\n\nFinal reminder: invoice B-3 for €500.00 is 26 days overdue (due 3 Feb 2026). Please pay or reply with a confirmed payment date by 6 Mar 2026.\n\nKind regards,\nSam Rivera',
    );
  });
  it('A-6 friendly en-US', () => {
    const l = buildLadder(byId('A-6'), 'friendly', settings(), TODAY);
    expect(l.currentStage).toBeNull();
    expect(l.steps[0].sendDate).toBe(20523);
    expect(l.steps[0].status).toBe('upcoming');
    expect(l.steps[0].body).toBe(
      "Hi Acme Studio team,\n\nJust a quick heads-up that invoice A-6 for $1,000.00 is due on Mar 12, 2026. If it's already scheduled, thank you — please ignore this note.\n\nThanks so much,\nSam Rivera",
    );
    expect(l.steps[2].subject).toBe('Invoice A-6 is 3 days overdue');
  });
  it('payment instructions', () => {
    const l = buildLadder(byId('A-6'), 'neutral', settings({ paymentInstructions: 'Pay via bank transfer to the account on the invoice.' }), TODAY);
    expect(l.steps[1].body).toContain('\n\nPayment details: Pay via bank transfer to the account on the invoice.\n\n');
  });
  it('no legal or fee wording', () => {
    const texts: string[] = [];
    for (const st of Object.values(CORE)) texts.push(...Object.values(st));
    texts.push(...Object.values(SUBJECT));
    expect(Object.values(CORE).flatMap((s) => Object.values(s))).toHaveLength(15);
    for (const t of texts) expect(t).not.toMatch(/legal|lawyer|court|collection|interest|fee|penalt/i);
  });
  it('mailto', () => {
    const i = { ...byId('A-6'), email: 'a@b.example' };
    const l = buildLadder(i, 'neutral', settings(), TODAY);
    const href = l.mailtoHref(l.steps[0]);
    expect(href.startsWith('mailto:a%40b.example?subject=')).toBe(true);
    expect(href).toContain('%0A');
  });
});
