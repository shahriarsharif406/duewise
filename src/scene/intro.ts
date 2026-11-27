/** Intro timeline + easing (pure, unit-testable). Times in milliseconds. */

export const INTRO_MS = 2600;

export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
export const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
export const easeOutBack = (t: number): number => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
export const easeOutExpo = (t: number): number => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0..1 progress of the camera dolly (0-2600 ms, easeInOutCubic). */
export function cameraProgress(t: number): number {
  return easeInOutCubic(clamp01(t / INTRO_MS));
}

/** Hourglass appear scale 0.85 -> 1, expo-out over 700 ms, staggered 70 ms per index. */
export function appearScale(t: number, index: number): number {
  const p = easeOutExpo(clamp01((t - index * 70) / 700));
  return lerp(0.85, 1, p);
}

/** Bottom pile scale.y 0.001 -> 1 during 600-2400 ms. */
export function bottomPileScale(t: number): number {
  const p = easeOutCubic(clamp01((t - 600) / 1800));
  return Math.max(0.001, p);
}

/** Top pile scale.y from `from` (1.6, clamped by caller) -> 1 during 600-2400 ms. */
export function topPileScale(t: number, from = 1.6): number {
  const p = easeOutCubic(clamp01((t - 600) / 1800));
  return lerp(from, 1, p);
}

/** Extra y height (units) of coin k above its rest position: 0.6 -> 0, 1800-2600 ms, stagger 80 ms. */
export function coinDropOffset(t: number, k: number): number {
  const p = clamp01((t - (1800 + k * 80)) / 480);
  if (p <= 0) return 0.6;
  return 0.6 * (1 - easeOutBack(p));
}

export function coinVisible(t: number, k: number): boolean {
  return t >= 1800 + k * 80;
}

/** Idle camera sway (x offset) after the intro. */
export function swayX(tMs: number): number {
  return 0.15 * Math.sin((2 * Math.PI * tMs) / 12000);
}

/** Falling coin (dropped at `startMs`): height offset above rest with two small bounces. */
export function coinFall(t: number, startMs: number, drop = 1.1): { y: number; visible: boolean } {
  const dur = 700;
  const p = (t - startMs) / dur;
  if (p <= 0) return { y: drop, visible: false };
  if (p >= 1) return { y: 0, visible: true };
  if (p < 0.6) {
    const u = p / 0.6;
    return { y: drop * (1 - u * u), visible: true };
  }
  if (p < 0.82) return { y: 0.05 * Math.sin((Math.PI * (p - 0.6)) / 0.22), visible: true };
  return { y: 0.016 * Math.sin((Math.PI * (p - 0.82)) / 0.18), visible: true };
}

/** All coins are settled after this many ms. */
export const SETTLE_MS = 3500;
