import type { Confidence } from '../types';

const H = 0.72;
const RN = 0.045;
const RM = 0.36;
const S = 66 / H; // px per model unit
const CX = 48;
const CY = 80;

const rad = (y: number) => RN + (RM - RN) * Math.pow(Math.sin(Math.PI * 0.92 * (Math.abs(y) / H)), 0.75);
const px = (v: number) => Math.round(v * 10) / 10;

function glassPath(): string {
  const pts: string[] = [];
  const left: string[] = [];
  for (let i = 0; i <= 48; i++) {
    const y = H - (2 * H * i) / 48;
    left.push([CX - rad(y) * S, CY - y * S].map(px).join(','));
  }
  const right = [...left].reverse().map((p) => {
    const [x, y] = p.split(',').map(Number);
    return `${px(2 * CX - x)},${y}`;
  });
  pts.push(...left, ...right);
  return pts.join(' ');
}

function pile(yBase: number, yTop: number, apex: number): string {
  const steps = 12;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = yBase + ((yTop - yBase) * i) / steps;
    const r = 0.93 * rad(y) * S;
    const sy = px(CY - y * S);
    left.push(`${px(CX - r)},${sy}`);
    right.push(`${px(CX + r)},${sy}`);
  }
  return `${px(CX)},${px(CY - yBase * S)} ${left.join(' ')} ${px(CX)},${px(CY - apex * S)} ${right.reverse().join(' ')}`;
}

export interface HourglassOpts {
  sand: string;
  openShare: number;
  openCount: number;
  overdueCount?: number;
  confidence: Confidence;
}

const FOG: Record<Confidence, number> = { ok: 0.16, low: 0.3, insufficient: 0.62, none: 0.62 };

/** Flat SVG hourglass (used in lite view and on the landing page). Contains no text. */
export function hourglassSvg(o: HourglassOpts, cls = ''): string {
  const Lb = 0.15 + 0.7 * (1 - o.openShare);
  const yb = -H + Lb * H;
  const bottom = pile(-0.97 * H, yb, yb + 0.04);
  let top = '';
  if (o.openCount > 0) {
    const Lt = 0.15 + 0.7 * o.openShare;
    const yt = 0.02 + Lt * H * 0.9;
    top = `<polygon class="hg-sand" points="${pile(0.02, yt, yt - 0.05)}" fill="${o.sand}"/>`;
  }
  const capW = 0.46 * 2 * S;
  const capX = px(CX - capW / 2);
  const coinN = Math.min(o.openCount, 5);
  const over = Math.min(o.overdueCount ?? 0, coinN);
  let coins = '';
  for (let k = 0; k < coinN; k++) {
    const fill = k < over ? '#E36B4F' : '#D9A441';
    coins += `<ellipse cx="108" cy="${150 - k * 5}" rx="12" ry="4" fill="${fill}" stroke="#7A4A2A" stroke-width="0.8"/>`;
  }
  return `<svg class="hg ${cls}" viewBox="0 0 130 164" width="130" height="164" aria-hidden="true" focusable="false">
  <ellipse cx="${CX}" cy="158" rx="40" ry="4" fill="rgba(60,35,15,0.28)"/>
  <rect x="${px(CX - 36.7)}" y="12" width="2.6" height="140" rx="1.3" fill="#C8963E"/>
  <rect x="${px(CX + 34.1)}" y="12" width="2.6" height="140" rx="1.3" fill="#C8963E"/>
  <polygon points="${glassPath()}" fill="rgba(255,255,255,${FOG[o.confidence]})" stroke="rgba(255,255,255,0.85)" stroke-width="1.6" stroke-linejoin="round"/>
  <polygon class="hg-sand" points="${bottom}" fill="${o.sand}"/>
  ${top}
  <rect x="${capX}" y="6" width="${px(capW)}" height="8" rx="3" fill="#7A4A2A"/>
  <rect x="${capX}" y="146" width="${px(capW)}" height="8" rx="3" fill="#7A4A2A"/>
  ${coins}
</svg>`;
}

/** Brand glyph (small). */
export function brandIcon(size = 28): string {
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true" focusable="false">
  <rect x="5" y="2" width="22" height="3.5" rx="1.5" fill="#FFB020"/>
  <rect x="5" y="26.5" width="22" height="3.5" rx="1.5" fill="#FFB020"/>
  <path d="M8 5.5 C8 12 15 14 16 16 C17 14 24 12 24 5.5 Z" fill="rgba(255,255,255,0.35)" stroke="#FFF6E6" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M8 26.5 C8 20 15 18 16 16 C17 18 24 20 24 26.5 Z" fill="rgba(255,255,255,0.35)" stroke="#FFF6E6" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M10.2 26.5 C10.5 22 14 20.5 16 19 C18 20.5 21.5 22 21.8 26.5 Z" fill="#E9B949"/>
  <path d="M14.4 8 C15 9.8 15.6 10.5 16 11 C16.4 10.5 17 9.8 17.6 8 Z" fill="#E9B949"/>
</svg>`;
}
