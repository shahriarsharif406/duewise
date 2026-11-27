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


const mix = (a: string, b: string, t: number): string => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

/** Flat SVG coin tower + invoice stack (used in lite view and on the landing page). Contains no text. */
export function coinStackSvg(o: HourglassOpts, cls = ''): string {
  const frosted = o.confidence === 'insufficient' || o.confidence === 'none';
  // lateness recovered from the sand colour (gold -> coral, green channel)
  const g = parseInt(o.sand.slice(3, 5), 16);
  const t = Math.min(1, Math.max(0, (0xb9 - g) / (0xb9 - 0x64)));
  const base = frosted ? '#DCE3EC' : t < 0.5 ? mix('#FFC933', '#F28B45', t / 0.5) : mix('#F28B45', '#EA5B4B', (t - 0.5) / 0.5);
  const n = o.openCount <= 0 ? 3 : Math.max(3, Math.min(22, Math.round(3 + o.openShare * 19)));
  const cw = 34, ch = 7.2, cx = 46, ground = 146;
  let coins = '';
  for (let k = 0; k < n; k++) {
    const y = ground - (k + 1) * ch;
    const jx = ((k * 37) % 5) - 2;
    const shade = mix(base, '#7A4A10', 0.1 + ((k * 7) % 4) * 0.03);
    coins += `<rect x="${cx - cw / 2 + jx * 0.5}" y="${y + 3.4}" width="${cw}" height="${ch - 1}" rx="2.4" fill="${shade}"/>` +
      `<ellipse cx="${cx + jx * 0.5}" cy="${y + 3.4}" rx="${cw / 2}" ry="3.6" fill="${base}" stroke="${mix(base, '#6B3E0A', 0.45)}" stroke-width="0.7"/>` +
      `<ellipse cx="${cx + jx * 0.5 - 4}" cy="${y + 2.6}" rx="9" ry="1.1" fill="rgba(255,255,255,0.5)"/>`;
  }
  const topY = ground - n * ch;
  const dome = frosted
    ? `<path d="M${cx - 24} ${ground + 2} L${cx - 24} ${topY - 6} Q${cx - 24} ${topY - 26} ${cx} ${topY - 26} Q${cx + 24} ${topY - 26} ${cx + 24} ${topY - 6} L${cx + 24} ${ground + 2} Z" fill="rgba(255,255,255,0.32)" stroke="rgba(255,255,255,0.9)" stroke-width="1.6"/>`
    : '';
  return `<svg class="hg ${cls}" viewBox="0 0 130 164" width="130" height="164" aria-hidden="true" focusable="false">
  <ellipse cx="${cx}" cy="${ground + 2}" rx="34" ry="5" fill="rgba(60,35,15,0.3)"/>
  <ellipse cx="108" cy="${ground}" rx="18" ry="5" fill="rgba(60,35,15,0.25)"/>
  <rect x="92" y="${ground - 7}" width="30" height="7" rx="1.5" fill="#FFF3D6" stroke="#D9B06A" stroke-width="0.8"/>
  <rect x="94" y="${ground - 10}" width="28" height="4" rx="1.5" fill="#FFF8E6" stroke="#D9B06A" stroke-width="0.8"/>
  <path d="M100 ${ground - 10} q8 -9 16 0 Z" fill="#E3A93A" stroke="#8A5A10" stroke-width="0.7"/>
  ${coins}
  ${dome}
  <rect x="${cx - 16}" y="${ground + 4}" width="32" height="10" rx="2" fill="#E9BE5C" stroke="#8A5A10" stroke-width="1"/>
  <rect x="${cx - 9}" y="${ground + 7.5}" width="18" height="2.4" rx="1.2" fill="#6B3C08" opacity="0.7"/>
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
