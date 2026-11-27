import type { DateOrder, DayNum, FieldKey, ImportIssue, Invoice, ParseResult, Settings } from '../types';
import { parseCsv } from './csv';
import { detectDateOrder, parseDate } from './dates';

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 5000;

export const FIELD_ORDER: FieldKey[] = ['invoiceId', 'client', 'contact', 'email', 'amount', 'currency', 'issued', 'due', 'paid'];

export const ALIASES: Record<FieldKey, string[]> = {
  client: ['client', 'clientname', 'customer', 'customername', 'company', 'billto', 'payer', 'account'],
  amount: ['amount', 'total', 'amountdue', 'invoiceamount', 'totalamount', 'grandtotal', 'value', 'sum'],
  issued: ['issued', 'issuedate', 'issuedon', 'dateissued', 'invoicedate', 'date', 'created', 'createdat'],
  due: ['due', 'duedate', 'dueon', 'datedue', 'paymentdue'],
  paid: ['paid', 'paiddate', 'paidon', 'datepaid', 'paymentdate', 'settled', 'settledon', 'receiveddate', 'datereceived'],
  currency: ['currency', 'ccy', 'cur', 'currencycode'],
  invoiceId: ['invoiceid', 'invoice', 'invoiceno', 'invoicenumber', 'number', 'id', 'ref', 'reference'],
  email: ['email', 'clientemail', 'contactemail', 'billingemail'],
  contact: ['contact', 'contactname', 'attention', 'attn'],
};

export const FIELD_LABEL: Record<FieldKey, string> = {
  invoiceId: 'Invoice ID',
  client: 'Client',
  contact: 'Contact',
  email: 'Email',
  amount: 'Amount',
  currency: 'Currency',
  issued: 'Issue date',
  due: 'Due date',
  paid: 'Paid date',
};

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

const SYMBOLS: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR' };

export function parseAmount(raw: string): { value: number | null; symbolCurrency?: string } {
  const s = raw.trim();
  let symbolCurrency: string | undefined;
  for (const ch of s) {
    if (SYMBOLS[ch]) {
      symbolCurrency = SYMBOLS[ch];
      break;
    }
  }
  if (!symbolCurrency) {
    const m = s.match(/^([A-Za-z]{3})(?![A-Za-z])|(?<![A-Za-z])([A-Za-z]{3})$/);
    if (m) symbolCurrency = (m[1] ?? m[2]).toUpperCase();
  }
  const negative = /^\(.*\)$/.test(s);
  let t = s.replace(/[^0-9.,-]/g, '');
  if (!/\d/.test(t)) return { value: null, symbolCurrency };
  const hasC = t.includes(',');
  const hasD = t.includes('.');
  if (hasC && hasD) {
    if (t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.');
    else t = t.replace(/,/g, '');
  } else if (hasC) {
    const parts = t.split(',');
    if (parts.length === 2 && /^\d{1,2}$/.test(parts[1])) t = parts[0] + '.' + parts[1];
    else t = t.replace(/,/g, '');
  } else if (hasD) {
    if (t.split('.').length > 2) t = t.replace(/\./g, '');
  }
  let v = Number(t);
  if (Number.isNaN(v)) return { value: null, symbolCurrency };
  if (negative) v = -Math.abs(v);
  return { value: v, symbolCurrency };
}

function emptyResult(over: Partial<ParseResult>): ParseResult {
  return {
    invoices: [],
    issues: [],
    mapping: {},
    headers: [],
    delimiter: ',',
    dateOrder: 'DMY',
    dateOrderAmbiguous: false,
    totalRows: 0,
    ...over,
  };
}

type ImportSettings = Pick<Settings, 'defaultTermsDays' | 'dateOrderOverride'>;

export function importCsv(text: string, settings: ImportSettings, today: DayNum): ParseResult {
  if (text.length > MAX_BYTES) return emptyResult({ fatal: 'File too large (max 5 MB / 5,000 rows).' });
  const { rows, delimiter, lines } = parseCsv(text);
  if (rows.length === 0) return emptyResult({ delimiter, fatal: 'The file is empty.' });
  const headers = rows[0].map((h) => h.trim());
  const dataRows = rows.slice(1);
  if (dataRows.length > MAX_ROWS) return emptyResult({ headers, delimiter, fatal: 'File too large (max 5 MB / 5,000 rows).' });

  const mapping: Partial<Record<FieldKey, number>> = {};
  const used = new Set<number>();
  const normHeaders = headers.map(norm);
  for (const f of FIELD_ORDER) {
    const idx = normHeaders.findIndex((h, i) => !used.has(i) && ALIASES[f].includes(h));
    if (idx >= 0) {
      mapping[f] = idx;
      used.add(idx);
    }
  }
  for (const [f, label] of [['client', 'Client'], ['amount', 'Amount'], ['issued', 'Issue date']] as [FieldKey, string][]) {
    if (mapping[f] === undefined) {
      return emptyResult({
        headers,
        delimiter,
        mapping,
        totalRows: dataRows.length,
        fatal: `Couldn't find a column for ${label}. Rename the header to one of: ${ALIASES[f].join(', ')}.`,
      });
    }
  }

  const cell = (r: string[], f: FieldKey): string => {
    const i = mapping[f];
    return i === undefined ? '' : (r[i] ?? '').trim();
  };

  // Date order detection over all date columns
  const samples: string[] = [];
  for (const r of dataRows) for (const f of ['issued', 'due', 'paid'] as FieldKey[]) {
    const v = cell(r, f);
    if (v) samples.push(v);
  }
  const det = detectDateOrder(samples);
  const order: DateOrder = settings.dateOrderOverride === 'auto' ? det.order : settings.dateOrderOverride;
  const ambiguous = settings.dateOrderOverride === 'auto' ? det.ambiguous : false;

  const issues: ImportIssue[] = [];
  const invoices: Invoice[] = [];
  const seen = new Map<string, number>();
  let assumedUsd = false;

  dataRows.forEach((r, idx) => {
    const line = lines[idx + 1] ?? idx + 2;
    const skip = (message: string, field?: FieldKey) => issues.push({ line, field, message, action: 'skipped' });
    const adj = (message: string, field?: FieldKey) => issues.push({ line, field, message, action: 'adjusted' });

    const client = cell(r, 'client').replace(/\s+/g, ' ');
    if (!client) return skip('Missing client name.', 'client');

    const rawAmt = cell(r, 'amount');
    const amt = parseAmount(rawAmt);
    if (amt.value === null) return skip(`Amount '${rawAmt}' is not a number.`, 'amount');
    if (amt.value <= 0) return skip('Zero or negative amount (credit notes are not supported).', 'amount');

    const rawIssued = cell(r, 'issued');
    const issued = parseDate(rawIssued, order);
    if (issued === null) return skip(`Issue date '${rawIssued}' is not a valid date.`, 'issued');

    let due: DayNum;
    const rawDue = cell(r, 'due');
    let dueAdjusted: string | null = null;
    if (!rawDue) {
      due = issued + settings.defaultTermsDays;
      dueAdjusted = `No due date; assumed ${settings.defaultTermsDays}-day terms.`;
    } else {
      const d = parseDate(rawDue, order);
      if (d === null) return skip(`Due date '${rawDue}' is not a valid date.`, 'due');
      due = d;
      if (due < issued) {
        due = issued;
        dueAdjusted = 'Due date before issue date; set to issue date.';
      }
    }

    let paid: DayNum | undefined;
    const rawPaid = cell(r, 'paid');
    let paidAdjusted = false;
    if (rawPaid) {
      const p = parseDate(rawPaid, order);
      if (p === null) return skip(`Paid date '${rawPaid}' is not a valid date.`, 'paid');
      if (p < issued) return skip('Paid date is before issue date.', 'paid');
      if (p > today) paidAdjusted = true;
      else paid = p;
    }

    const rawId = cell(r, 'invoiceId');
    const id = rawId || `ROW-${line}`;
    const clientKey = client.toLowerCase();
    let currency = cell(r, 'currency').toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      currency = amt.symbolCurrency ?? '';
      if (!/^[A-Z]{3}$/.test(currency)) {
        currency = 'USD';
        assumedUsd = true;
      }
    }
    const dupKey = rawId
      ? `${clientKey}|${id.toLowerCase()}`
      : `gen|${clientKey}|${amt.value}|${currency}|${issued}|${due}|${paid ?? ''}`;
    const prev = seen.get(dupKey);
    if (prev !== undefined) return skip(`Duplicate of line ${prev}.`);
    seen.set(dupKey, line);

    if (dueAdjusted) adj(dueAdjusted, 'due');
    if (paidAdjusted) adj('Paid date is in the future; treated as open.', 'paid');
    if (issued > today) issues.push({ line, field: 'issued', message: 'Issue date is after today; excluded from risk and forecast.', action: 'note' });

    const email = cell(r, 'email');
    const contact = cell(r, 'contact');
    invoices.push({
      id,
      client,
      clientKey,
      contact: contact || undefined,
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined,
      amount: amt.value,
      currency,
      issued,
      due,
      paid,
      line,
    });
  });

  if (assumedUsd) {
    issues.unshift({
      line: 0,
      message: mapping.currency === undefined ? 'No currency column; assumed USD.' : 'Some rows have no valid currency; assumed USD.',
      action: 'note',
    });
  }

  return {
    invoices,
    issues,
    mapping,
    headers,
    delimiter,
    dateOrder: order,
    dateOrderAmbiguous: ambiguous,
    totalRows: dataRows.length,
    fatal: invoices.length === 0 ? 'No usable invoices were found. Check the report below.' : undefined,
  };
}
