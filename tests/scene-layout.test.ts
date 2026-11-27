import { describe, expect, it } from 'vitest';
import { cameraPose, introStartPose, layoutSlots, truncateName, visibleCount } from '../src/scene/layout';
import {
  appearScale,
  cameraProgress,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
} from '../src/scene/intro';
import { coinCountFor, coinTint, latenessFromSand, MAX_COINS, MIN_COINS } from '../src/scene/coins';
import { coinFall } from '../src/scene/intro';

describe('scene layout', () => {
  it('caps at 8 and centres the desktop arc', () => {
    expect(visibleCount(12)).toBe(8);
    const s = layoutSlots(5, false);
    expect(s).toHaveLength(5);
    expect(s[2].x).toBeCloseTo(0, 6);
    expect(s[0].x).toBeCloseTo(-2.3, 6);
    expect(s[0].z).toBeCloseTo(-0.16 * 4, 6);
    expect(s[4].x).toBeCloseTo(2.3, 6);
  });
  it('mobile uses two rows', () => {
    const s = layoutSlots(8, true);
    expect(s).toHaveLength(8);
    expect(s[0].z).toBeCloseTo(0, 9);
    expect(s[3].z).toBeCloseTo(0, 9);
    expect(s[4].z).toBeLessThan(0);
    expect(s[7].z).toBeCloseTo(s[4].z, 9);
  });
  it('pulls the camera back for wide layouts and never goes below the spec baseline', () => {
    const a = cameraPose(3, false, 1.6);
    expect(a.position[2]).toBeGreaterThanOrEqual(5.6 - 1e-9);
    const b = cameraPose(8, false, 1.6);
    expect(b.position[2]).toBeGreaterThan(a.position[2]);
    const m = cameraPose(6, true, 0.84);
    expect(m.fov).toBe(50);
    expect(introStartPose(a).position[2]).toBeGreaterThan(a.position[2]);
  });
  it('truncates names', () => {
    expect(truncateName('Short')).toBe('Short');
    expect(truncateName('Zenith Foods International', 18)).toHaveLength(18);
  });
});

describe('intro easing', () => {
  it('has the spec endpoints', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBeCloseTo(1, 9);
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875, 9);
    expect(easeOutBack(1)).toBeCloseTo(1, 9);
    expect(Math.max(...[0.6, 0.7, 0.8, 0.9].map(easeOutBack))).toBeGreaterThan(1);
  });
  it('timeline values', () => {
    expect(cameraProgress(2600)).toBeCloseTo(1, 9);
    expect(appearScale(0, 0)).toBeCloseTo(0.85, 6);
    expect(appearScale(5000, 7)).toBeCloseTo(1, 3);
  });
});

describe('coin towers', () => {
  it('height follows open share with a visible minimum', () => {
    expect(coinCountFor(0, 0)).toBe(MIN_COINS);
    expect(coinCountFor(1, 4)).toBe(MAX_COINS);
    expect(coinCountFor(0.5, 2)).toBeGreaterThan(coinCountFor(0.2, 2));
  });
  it('lateness recovery and tint', () => {
    expect(latenessFromSand('#E9B949')).toBeCloseTo(0, 6);
    expect(latenessFromSand('#F0643C')).toBeCloseTo(1, 6);
    expect(coinTint(0, false).r).toBeGreaterThan(coinTint(1, false).g);
  });
  it('coin fall settles', () => {
    expect(coinFall(0, 100).visible).toBe(false);
    expect(coinFall(100 + 700, 100).y).toBe(0);
  });
});
