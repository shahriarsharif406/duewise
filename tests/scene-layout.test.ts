import { describe, expect, it } from 'vitest';
import { cameraPose, introStartPose, layoutSlots, truncateName, visibleCount } from '../src/scene/layout';
import {
  appearScale,
  bottomPileScale,
  cameraProgress,
  coinDropOffset,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  topPileScale,
} from '../src/scene/intro';
import { glassRadius, sandLevels } from '../src/scene/hourglass';

describe('scene layout', () => {
  it('caps at 8 and centres the desktop arc', () => {
    expect(visibleCount(12)).toBe(8);
    const s = layoutSlots(5, false);
    expect(s).toHaveLength(5);
    expect(s[2].x).toBeCloseTo(0, 6);
    expect(s[0].x).toBeCloseTo(-2.6, 6);
    expect(s[0].z).toBeCloseTo(-0.16 * 4, 6);
    expect(s[4].x).toBeCloseTo(2.6, 6);
  });
  it('mobile uses rows of 3 behind each other', () => {
    const s = layoutSlots(8, true);
    expect(s).toHaveLength(8);
    expect(s[0].z).toBeCloseTo(0, 9);
    expect(s[3].z).toBeLessThan(0);
    expect(s[6].z).toBeLessThan(s[3].z);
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
    expect(bottomPileScale(0)).toBe(0.001);
    expect(bottomPileScale(2400)).toBeCloseTo(1, 9);
    expect(topPileScale(0)).toBeCloseTo(1.6, 9);
    expect(topPileScale(2400)).toBeCloseTo(1, 9);
    expect(coinDropOffset(1800, 0)).toBeCloseTo(0.6, 6);
    expect(coinDropOffset(2600, 0)).toBeCloseTo(0, 6);
  });
});

describe('hourglass profile', () => {
  it('has the neck radius at y=0 and the max radius inside the bulbs', () => {
    expect(glassRadius(0)).toBeCloseTo(0.045, 9);
    expect(glassRadius(0.39)).toBeGreaterThan(0.34);
    expect(glassRadius(0.39)).toBeLessThanOrEqual(0.36 + 1e-9);
  });
  it('sand levels follow open share', () => {
    expect(sandLevels(0, 0).lt).toBe(0);
    expect(sandLevels(0, 0).lb).toBeCloseTo(0.85, 9);
    expect(sandLevels(1, 3).lt).toBeCloseTo(0.85, 9);
    expect(sandLevels(0.5, 2).lb).toBeCloseTo(0.5, 9);
  });
});
