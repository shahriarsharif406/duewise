import {
  BufferGeometry,
  Color,
  LatheGeometry,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Texture,
  Vector2,
  CylinderGeometry,
  TorusGeometry,
} from 'three';
import type { Confidence } from '../types';

/** Dimensions in decimetre-ish units. Glass half-height, neck radius, max radius. */
export const H = 0.72;
export const RN = 0.045;
export const RM = 0.36;
/** Local y of the glass centre inside an hourglass group (desk at y = 0). */
export const GLASS_Y = 0.79;
export const CAP_BOTTOM_Y = 0.035;
export const CAP_TOP_Y = 1.545;
export const POST_ANGLES = [Math.PI / 6, (5 * Math.PI) / 6, (3 * Math.PI) / 2];
export const POST_RADIUS = 0.4;

/** r(y) = rn + (rm - rn) * sin(pi*0.92*|y|/H)^0.75 */
export function glassRadius(y: number): number {
  const a = Math.min(1, Math.abs(y) / H);
  return RN + (RM - RN) * Math.pow(Math.max(0, Math.sin(Math.PI * 0.92 * a)), 0.75);
}

/** Sand sits slightly inside the glass wall. */
export function innerRadius(y: number): number {
  return 0.93 * glassRadius(y);
}

/**
 * Glass profile, bottom to top, 121 samples clustered towards the neck and the ends
 * (spec: >= 49 samples, y = 0 included) so the neck and shoulders stay perfectly smooth.
 */
export function glassProfile(samplesPerHalf = 60): Vector2[] {
  const pts: Vector2[] = [];
  for (let i = -samplesPerHalf; i <= samplesPerHalf; i++) {
    const t = i / samplesPerHalf;
    const y = H * Math.sign(t) * Math.pow(Math.abs(t), 1.35);
    pts.push(new Vector2(glassRadius(y), y));
  }
  return pts;
}

export function buildGlassGeometry(): BufferGeometry {
  return new LatheGeometry(glassProfile(), 64);
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export interface SandLevels {
  /** fraction of H, bottom pile (0.15..0.85) */
  lb: number;
  /** fraction of H, top pile (0.15..0.85); 0 means no top pile */
  lt: number;
  /** glass-local y of the bottom pile wall top (before the mound) */
  yb: number;
  /** glass-local y of the top pile surface rim (before the crater) */
  yt: number;
}

export const BOTTOM_BASE_Y = -0.97 * H;
export const TOP_BASE_Y = 0.02;

export function sandLevels(openShare: number, openCount: number): SandLevels {
  const share = clamp(Number.isFinite(openShare) ? openShare : 0, 0, 1);
  const lb = 0.15 + 0.7 * (1 - share);
  const lt = openCount > 0 ? 0.15 + 0.7 * share : 0;
  const yb = -H + lb * H;
  const yt = TOP_BASE_Y + lt * H * 0.9;
  return { lb, lt, yb, yt };
}

/**
 * Bottom pile. Geometry origin = pile base, so scale.y animates anchored at the base.
 * Returns geometry plus the glass-local y of the base and of the mound apex.
 */
export function buildBottomSand(share: number, openCount: number): { geometry: BufferGeometry; baseY: number; apexY: number } {
  const { yb } = sandLevels(share, openCount);
  const base = BOTTOM_BASE_Y;
  const pts: Vector2[] = [new Vector2(0, 0)];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const y = base + ((yb - base) * i) / steps;
    pts.push(new Vector2(innerRadius(y), y - base));
  }
  const rim = innerRadius(yb);
  const hM = Math.min(0.17, 0.46 * rim);
  const dome = 8;
  for (let j = 1; j <= dome; j++) {
    const th = (j / dome) * (Math.PI / 2);
    pts.push(new Vector2(rim * Math.cos(th), yb - base + hM * Math.sin(th)));
  }
  return { geometry: new LatheGeometry(pts, 48), baseY: base, apexY: yb + hM };
}

/** Top pile with a crater in the middle; origin = pile base (the neck). */
export function buildTopSand(share: number, openCount: number): { geometry: BufferGeometry; baseY: number; topY: number } | null {
  const { lt, yt } = sandLevels(share, openCount);
  if (lt <= 0) return null;
  const base = TOP_BASE_Y;
  const pts: Vector2[] = [new Vector2(0, 0)];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const y = base + ((yt - base) * i) / steps;
    pts.push(new Vector2(innerRadius(y), y - base));
  }
  const rim = innerRadius(yt);
  const depth = Math.min(0.1, 0.32 * rim);
  const crater = 8;
  for (let j = 1; j <= crater; j++) {
    const t = j / crater;
    // surface slopes down to the centre and flattens on the axis
    pts.push(new Vector2(rim * (1 - t), yt - base - depth * t * (2 - t)));
  }
  return { geometry: new LatheGeometry(pts, 48), baseY: base, topY: yt };
}

const ROUGHNESS: Record<Confidence, number> = { ok: 0.04, low: 0.2, insufficient: 0.5, none: 0.5 };

export function glassRoughness(c: Confidence): number {
  return ROUGHNESS[c];
}

export function createGlassMaterial(c: Confidence): MeshPhysicalMaterial {
  const frosted = c === 'insufficient' || c === 'none';
  return new MeshPhysicalMaterial({
    color: frosted ? '#F1FAF8' : '#FFFFFF',
    transmission: 1,
    thickness: 0.12,
    ior: 1.5,
    roughness: glassRoughness(c),
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    attenuationColor: new Color('#DDF7F2'),
    attenuationDistance: 2.5,
    specularIntensity: 1,
    envMapIntensity: 1.1,
  });
}

export function createSandMaterial(color: string, grain: Texture): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    roughness: 0.95,
    metalness: 0,
    map: grain,
    bumpMap: grain,
    bumpScale: 0.6,
  });
}

/** Walnut cap: chamfered disc, planar UVs so grain runs across the top and streaks down the rim. */
export function buildCapGeometry(): BufferGeometry {
  const h = 0.035;
  const r = 0.46;
  const bev = 0.012;
  const pts = [
    new Vector2(0, -h),
    new Vector2(r - bev, -h),
    new Vector2(r, -h + bev),
    new Vector2(r, h - bev),
    new Vector2(r - bev, h),
    new Vector2(0, h),
  ];
  const g = new LatheGeometry(pts, 72);
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 1.1 + 0.5, pos.getZ(i) * 1.1 + 0.5);
  }
  uv.needsUpdate = true;
  return g;
}

export function buildPostGeometry(): BufferGeometry {
  return new CylinderGeometry(0.022, 0.022, 1.44, 20);
}

/** Brass binding collar around the neck. */
export function buildNeckRingGeometry(): BufferGeometry {
  const g = new TorusGeometry(0.06, 0.014, 14, 40);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Coin with a raised rim, ~0.22 across and 0.022 thick (origin at centre). */
export function buildCoinGeometry(): BufferGeometry {
  const pts = [
    new Vector2(0, -0.011),
    new Vector2(0.103, -0.011),
    new Vector2(0.11, -0.0085),
    new Vector2(0.11, 0.0085),
    new Vector2(0.103, 0.011),
    new Vector2(0.089, 0.011),
    new Vector2(0.086, 0.0078),
    new Vector2(0, 0.0078),
  ];
  return new LatheGeometry(pts, 40);
}
