import type { ClientStats, DayNum, Invoice, OpenAssessment, RiskBand } from '../types';
import { quantile } from './stats';

export const M = 3;
export const MIN_SET = 3;

export function assess(inv: Invoice, cs: ClientStats | undefined, pooledLate: number[], today: DayNum): OpenAssessment {
  const ageDays = today - inv.issued;
  const a = today - inv.due;
  if (inv.issued > today) {
    return {
      invoice: inv,
      ageDays,
      daysPastDue: a,
      risk: 0,
      band: 'low',
      basis: 'beyond',
      riskEvidence: { clientN: 0, clientLate: 0, pooledN: 0, pooledLate: 0 },
      expectedP50: inv.due,
      expectedP90: inv.due,
      futureIssue: true,
    };
  }
  const Lc = cs && cs.nPaid >= 3 ? cs.daysLate : [];
  const Sc = Lc.filter((x) => x >= a);
  const Sg = pooledLate.filter((x) => x >= a);
  const kc = Sc.filter((x) => x > 0).length;
  const kg = Sg.filter((x) => x > 0).length;
  const pg = Sg.length > 0 ? kg / Sg.length : 0.5;
  const risk = a > 0 ? 1 : (kc + M * pg) / (Sc.length + M);
  const band: RiskBand = a > 0 ? 'overdue' : risk >= 0.6 ? 'high' : risk >= 0.3 ? 'medium' : 'low';
  let basis: OpenAssessment['basis'];
  let S: number[] = [];
  if (Sc.length >= MIN_SET) {
    basis = 'client';
    S = Sc;
  } else if (Sg.length >= MIN_SET) {
    basis = 'pooled';
    S = Sg;
  } else basis = 'beyond';
  let p50: number;
  let p90: number;
  if (basis !== 'beyond') {
    p50 = inv.due + Math.floor((quantile(S, 0.5) as number) + 0.5);
    p90 = inv.due + Math.ceil(quantile(S, 0.9) as number);
  } else {
    p50 = today + 7;
    p90 = today + 21;
  }
  p50 = Math.max(p50, today);
  p90 = Math.max(p90, today, p50);
  return {
    invoice: inv,
    ageDays,
    daysPastDue: a,
    risk,
    band,
    basis,
    riskEvidence: { clientN: Sc.length, clientLate: kc, pooledN: Sg.length, pooledLate: kg },
    expectedP50: p50,
    expectedP90: p90,
    futureIssue: false,
  };
}
