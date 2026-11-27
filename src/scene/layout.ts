/** Pure layout + camera-pose helpers (no three import, unit-testable). */

export const MAX_CLIENTS = 8;
export const MOBILE_MAX_WIDTH = 640;
export const GROUP_SPACING = 1.15;
export const MOBILE_ROW_GAP = 1.75;

export interface Slot { x: number; z: number }
export type Vec3 = [number, number, number];

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  fov: number;
  distance: number;
}

export function isMobileWidth(widthPx: number): boolean {
  return widthPx <= MOBILE_MAX_WIDTH;
}

export function visibleCount(n: number): number {
  return Math.max(0, Math.min(MAX_CLIENTS, Math.floor(n)));
}

export function layoutSlots(count: number, mobile: boolean): Slot[] {
  const n = visibleCount(count);
  const out: Slot[] = [];
  if (mobile) {
    // two rows (3 per row up to 6 clients, 4 per row for 7-8); back row nudged so its towers peek between the front ones
    const cols = n <= 3 ? n : Math.ceil(n / 2);
    const pitch = cols >= 4 ? 1.12 : 1.28;
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const inRow = Math.min(cols, n - row * cols);
      const stagger = n > 3 && inRow === cols ? (row % 2 === 0 ? -0.14 : 0.14) : 0;
      out.push({ x: (col - (inRow - 1) / 2) * pitch + stagger, z: -row * MOBILE_ROW_GAP });
    }
    return out;
  }
  for (let i = 0; i < n; i++) {
    const d = i - (n - 1) / 2;
    out.push({ x: d * GROUP_SPACING, z: -0.16 * d * d });
  }
  return out;
}

export function layoutExtent(slots: Slot[]): { minX: number; maxX: number; minZ: number; maxZ: number } {
  if (slots.length === 0) return { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of slots) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z);
  }
  return { minX, maxX, minZ, maxZ };
}

/**
 * Final camera pose. Spec baseline (desktop (0,1.7,5.6+max(0,N-5)*0.45), mobile (0,2.1,7.4))
 * is kept as the minimum; the camera is pulled back further when the aspect ratio would
 * otherwise crop the outer towers.
 */
export function cameraPose(count: number, mobile: boolean, aspect: number): CameraPose {
  const n = Math.max(1, visibleCount(count));
  const slots = layoutSlots(n, mobile);
  const ext = layoutExtent(slots);
  const fov = mobile ? 50 : 35;
  const tanH = Math.tan((fov * Math.PI) / 360) * Math.max(0.3, aspect);
  // use ~86% of the width so the outer pieces keep a margin (side panels overlap the edges)
  const usable = tanH * 1.0;
  const halfW = Math.max(Math.abs(ext.minX) + 0.6, Math.abs(ext.maxX) + 0.9);
  if (mobile) {
    const rows = n > 3 ? 2 : 1;
    const el = ((rows > 1 ? 30 : 17) * Math.PI) / 180;
    const target: Vec3 = [0, 0.62, (ext.minZ + ext.maxZ) / 2];
    const halfWm = Math.max(Math.abs(ext.minX) + 0.55, Math.abs(ext.maxX) + 0.8);
    const fitW = halfWm / usable + (ext.maxZ - target[2]);
    const extentH = 1.5 * Math.cos(el) + (ext.maxZ - ext.minZ) * Math.sin(el) + 0.6;
    const fitH = extentH / (2 * Math.tan((fov * Math.PI) / 360) * 0.84);
    const d = Math.max(5.2, fitW, fitH);
    const pos: Vec3 = [0, target[1] + d * Math.sin(el), target[2] + d * Math.cos(el)];
    return { position: pos, target, fov, distance: d };
  }
  const target: Vec3 = [0, 0.5, 0];
  const specZ = 5.6 + Math.max(0, n - 5) * 0.45;
  const fitZ = ext.minZ + halfW / usable; // ends sit furthest back on the arc
  const z = Math.max(specZ, fitZ);
  // keep the same viewing elevation as the spec pose when pulling back
  const k = z / 5.6;
  const pos: Vec3 = [0, 0.55 + 1.7 * k, z];
  const d = Math.hypot(pos[1] - target[1], pos[2] - target[2]);
  return { position: pos, target, fov, distance: d };
}

/** Where the intro dolly starts, relative to the final pose (spec: (0,3.2,9.5) vs (0,1.7,5.6)). */
export function introStartPose(final: CameraPose): { position: Vec3; target: Vec3 } {
  return {
    position: [final.position[0], final.position[1] + 1.5, final.position[2] + 3.9],
    target: [final.target[0], final.target[1] + 0.15, final.target[2]],
  };
}

export function truncateName(name: string, max = 18): string {
  const s = name.trim();
  if (s.length <= max) return s;
  return s.slice(0, Math.max(1, max - 1)).trimEnd() + '…';
}
