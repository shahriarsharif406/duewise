import {
  CanvasTexture,
  Color,
  LatheGeometry,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
  BufferAttribute,
} from 'three';
import { mulberry32 } from './textures';

/** Coin tower helpers: pure maths (unit-testable) + procedural geometry / canvas textures. */

export const COIN_R = 0.38;
export const COIN_T = 0.08;
export const MIN_COINS = 5;
export const MAX_COINS = 30;
export const DOME_R = 0.48;

/** Number of coins in a tower: share of open amount, with a visible minimum. */
export function coinCountFor(openShare: number, openCount: number): number {
  const s = Math.min(1, Math.max(0, Number.isFinite(openShare) ? openShare : 0));
  if (openCount <= 0 || s <= 0) return MIN_COINS;
  return Math.max(MIN_COINS, Math.min(MAX_COINS, Math.round(MIN_COINS + s * (MAX_COINS - MIN_COINS))));
}

export function towerHeight(coins: number): number {
  return coins * COIN_T;
}

/** Lateness 0..1 recovered from the UI's sand colour (gold #E9B949 -> coral #F0643C, green channel). */
export function latenessFromSand(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const g = parseInt(m[1].slice(2, 4), 16);
  return Math.min(1, Math.max(0, (0xb9 - g) / (0xb9 - 0x64)));
}

const GOLD = new Color('#FFC933');
const COPPER = new Color('#F28B45');
const CORAL = new Color('#EA5B4B');
const SILVER = new Color('#DCE3EC');

/** Gold -> warm copper -> coral bronze with lateness; silver when there is too little data. */
export function coinTint(t: number, frosted: boolean): Color {
  if (frosted) return SILVER.clone();
  const c = new Color();
  if (t < 0.5) c.copy(GOLD).lerp(COPPER, t / 0.5);
  else c.copy(COPPER).lerp(CORAL, (t - 0.5) / 0.5);
  return c;
}

export function isFrosted(conf: string): boolean {
  return conf === 'insufficient' || conf === 'none';
}

/** Coin with bevelled rim. Cap UVs are planar (for the engraved bump), rim UVs sit in a flat corner. */
export function buildCoinGeometry(): LatheGeometry {
  const R = COIN_R, h = COIN_T / 2, b = 0.012;
  const pts: Vector2[] = [new Vector2(0, -h), new Vector2(R - b - 0.012, -h), new Vector2(R - b, -h)];
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2);
    pts.push(new Vector2(R - b + Math.sin(a) * b, -h + b - Math.cos(a) * b));
  }
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2);
    pts.push(new Vector2(R - b + Math.cos(a) * b, h - b + Math.sin(a) * b));
  }
  pts.push(new Vector2(R - b - 0.012, h), new Vector2(0, h));
  const g = new LatheGeometry(pts, 56);
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (Math.abs(y) > h - 1e-4 && Math.hypot(x, z) < R - b + 1e-4) uv.setXY(i, 0.5 + x / (2 * R) * 0.96, 0.5 + z / (2 * R) * 0.96);
    else uv.setXY(i, 0.002, 0.002);
  }
  uv.needsUpdate = true;
  return g;
}

function cv(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  return { c, g };
}

/** Engraved concentric rings + beaded border + star mark, as a bump map (mid-grey = flat). */
export function createCoinBumpTexture(aniso: number): CanvasTexture {
  const S = 512;
  const { c, g } = cv(S, S);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  const cx = S / 2, R = S / 2 * 0.96;
  const ring = (r: number, w: number, v: string): void => {
    g.strokeStyle = v; g.lineWidth = w; g.beginPath(); g.arc(cx, cx, r, 0, Math.PI * 2); g.stroke();
  };
  ring(R * 0.93, 9, '#E6E6E6');
  ring(R * 0.84, 4, '#3A3A3A');
  ring(R * 0.62, 5, '#E0E0E0');
  ring(R * 0.34, 4, '#404040');
  g.fillStyle = '#EDEDED';
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    g.beginPath(); g.arc(cx + Math.cos(a) * R * 0.74, cx + Math.sin(a) * R * 0.74, 4, 0, Math.PI * 2); g.fill();
  }
  // centre star
  g.fillStyle = '#F2F2F2';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? R * 0.26 : R * 0.11;
    g.lineTo(cx + Math.cos(a) * r, cx + Math.sin(a) * r);
  }
  g.closePath(); g.fill();
  // fine scratch noise
  const rnd = mulberry32(41);
  for (let i = 0; i < 300; i++) {
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
    g.lineWidth = 1;
    const x = rnd() * S, y = rnd() * S;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 40); g.stroke();
  }
  const t = new CanvasTexture(c);
  t.anisotropy = aniso;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Brass tag plate: engraved value ("+48d") and a small caption. */
export function createTagTexture(value: string, caption: string, accent: string, aniso: number): CanvasTexture {
  const W = 1024, H = 512;
  const { c, g } = cv(W, H);
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#F7DC8E');
  grad.addColorStop(0.35, '#E3B650');
  grad.addColorStop(0.7, '#D7A23E');
  grad.addColorStop(1, '#B98524');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const rnd = mulberry32(77);
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(110,60,8,0.08)';
    g.lineWidth = 1 + rnd();
    const y = rnd() * H;
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (rnd() - 0.5) * 5); g.stroke();
  }
  // bevelled frame: dark outer, bright inner edge
  g.strokeStyle = 'rgba(95,52,6,0.85)'; g.lineWidth = 12; g.strokeRect(26, 26, W - 52, H - 52);
  g.strokeStyle = 'rgba(255,246,205,0.85)'; g.lineWidth = 4; g.strokeRect(40, 40, W - 80, H - 80);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const fam = '"Manrope Variable", Manrope, system-ui, "Segoe UI", Arial, sans-serif';
  const emboss = (txt: string, x: number, y: number, font: string, fill: string): void => {
    g.font = font;
    g.fillStyle = 'rgba(255,247,215,0.85)'; g.fillText(txt, x + 2.5, y + 3); // highlight below-right = pressed in
    g.fillStyle = 'rgba(60,30,2,0.55)'; g.fillText(txt, x - 1.5, y - 1.5);
    g.fillStyle = fill; g.fillText(txt, x, y);
  };
  emboss(value, W / 2, H * 0.44, '800 250px ' + fam, '#3B1F05');
  emboss(caption.toUpperCase(), W / 2, H * 0.80, '800 64px ' + fam, '#4F2A05');
  g.fillStyle = accent;
  g.strokeStyle = 'rgba(70,35,4,0.85)'; g.lineWidth = 6;
  g.beginPath(); g.arc(92, 92, 20, 0, Math.PI * 2); g.fill(); g.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = aniso;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function tagText(c: { medianDaysLate?: number | null; medianDaysToPay: number | null; confidence: string }): { value: string; caption: string } {
  if (isFrosted(c.confidence)) return { value: 'n/a', caption: 'too little data' };
  if (c.medianDaysLate !== undefined && c.medianDaysLate !== null) {
    const d = Math.round(c.medianDaysLate);
    return { value: d > 0 ? `+${d}d` : d < 0 ? `${d}d` : 'on time', caption: d > 0 ? 'avg days late' : 'vs due date' };
  }
  if (c.medianDaysToPay === null) return { value: 'n/a', caption: 'no paid yet' };
  return { value: `${Math.round(c.medianDaysToPay)}d`, caption: 'pays in ~' };
}

/** Cream invoice paper: faint ruled lines and a header block. */
export function createPaperTexture(aniso: number): CanvasTexture {
  const { c, g } = cv(256, 256);
  g.fillStyle = '#FFF6DE';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#E8B04B';
  g.fillRect(20, 22, 90, 16);
  g.fillStyle = 'rgba(70,60,50,0.38)';
  for (let i = 0; i < 9; i++) g.fillRect(20, 62 + i * 18, i % 3 === 2 ? 130 : 216, 4);
  g.fillStyle = 'rgba(70,60,50,0.55)';
  g.fillRect(150, 214, 86, 6);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = aniso;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** Soft big contact shadow with a core. */
export function createCoinShadowTexture(): CanvasTexture {
  const { c, g } = cv(128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(50,25,8,0.7)');
  gr.addColorStop(0.45, 'rgba(50,25,8,0.38)');
  gr.addColorStop(1, 'rgba(50,25,8,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
