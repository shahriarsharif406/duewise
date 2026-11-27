import type { DateOrder, DayNum } from '../types';

export function toDay(y: number, m: number, d: number): DayNum | null {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) return null;
  const t = Date.UTC(y, m - 1, d);
  const chk = new Date(t);
  if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== m - 1 || chk.getUTCDate() !== d) return null;
  return Math.round(t / 86400000);
}

export function fromDay(n: DayNum): { y: number; m: number; d: number } {
  const dt = new Date(n * 86400000);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

export function isoOf(n: DayNum): string {
  const { y, m, d } = fromDay(n);
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function todayLocal(): DayNum {
  const now = new Date();
  return toDay(now.getFullYear(), now.getMonth() + 1, now.getDate()) as DayNum;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function monthIdx(s: string): number {
  const i = MONTHS.indexOf(s.toLowerCase().slice(0, 3));
  return i < 0 ? -1 : i + 1;
}

function stripTime(raw: string): string {
  let s = raw.trim();
  const t = s.indexOf('T');
  if (t > 0 && /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}T/.test(s)) return s.slice(0, t);
  const m = s.match(/^(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4})\s+\d{1,2}:\d{2}/);
  if (m) s = m[1];
  return s;
}

const RE_YMD = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/;
const RE_AB = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/;
const RE_D_MON = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/;
const RE_MON_D = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/;

/** Returns [A, B] if the value is a form-2 date (A/B/YYYY), else null. */
export function slashParts(raw: string): [number, number] | null {
  const m = stripTime(raw).match(RE_AB);
  if (!m) return null;
  return [Number(m[1]), Number(m[2])];
}

export function parseDate(raw: string, order: DateOrder = 'DMY'): DayNum | null {
  const s = stripTime(raw);
  if (!s) return null;
  let m = s.match(RE_YMD);
  if (m) return toDay(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(RE_AB);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    let y = Number(m[3]);
    if (m[3].length === 2) y += 2000;
    return order === 'DMY' ? toDay(y, b, a) : toDay(y, a, b);
  }
  m = s.match(RE_D_MON);
  if (m) {
    const mo = monthIdx(m[2]);
    return mo < 0 ? null : toDay(Number(m[3]), mo, Number(m[1]));
  }
  m = s.match(RE_MON_D);
  if (m) {
    const mo = monthIdx(m[1]);
    return mo < 0 ? null : toDay(Number(m[3]), mo, Number(m[2]));
  }
  return null;
}

export function detectDateOrder(samples: string[]): { order: DateOrder; ambiguous: boolean } {
  let any = false;
  let dmy = false;
  let mdy = false;
  for (const s of samples) {
    const p = slashParts(s);
    if (!p) continue;
    any = true;
    if (p[0] > 12) dmy = true;
    else if (p[1] > 12) mdy = true;
  }
  if (dmy) return { order: 'DMY', ambiguous: false };
  if (mdy) return { order: 'MDY', ambiguous: false };
  return { order: 'DMY', ambiguous: any };
}
