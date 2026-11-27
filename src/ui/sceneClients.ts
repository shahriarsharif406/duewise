import type { Analysis, ClientStats } from '../types';

export interface SceneClientData {
  key: string;
  name: string;
  sandColor: string;
  openShare: number;
  openCount: number;
  overdueCount: number;
  confidence: ClientStats['confidence'];
  medianDaysToPay: number | null;
  medianDaysLate: number | null;
}

const GOLD = [0xe9, 0xb9, 0x49];
const CORAL = [0xf0, 0x64, 0x3c];

/** Sand colour: golden = on time, coral = late. Little data stays near-golden. */
export function sandColor(c: ClientStats): string {
  const t =
    c.medianDaysLate === null || c.confidence === 'none' || c.confidence === 'insufficient'
      ? 0.15
      : Math.min(1, Math.max(0, c.medianDaysLate / 20));
  const ch = GOLD.map((g, i) => Math.round(g + (CORAL[i] - g) * t));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** Top 8 clients by open amount (analysis.clients is already sorted that way). */
export function buildSceneClients(an: Analysis): SceneClientData[] {
  return an.clients.slice(0, 8).map((c) => ({
    key: c.key,
    name: c.name,
    sandColor: sandColor(c),
    openShare: c.openShare,
    openCount: c.nOpen,
    overdueCount: c.nOverdue,
    confidence: c.confidence,
    medianDaysToPay: c.medianDaysToPay,
    medianDaysLate: c.medianDaysLate,
  }));
}
