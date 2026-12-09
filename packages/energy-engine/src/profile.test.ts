import { describe, expect, it } from 'vitest';
import { coincidentPeakW, loadProfile } from './profile';
import { H, makeAppliance, vectorAppliances } from './test-fixtures';

describe('loadProfile', () => {
  it('has 96 slots by default and 24 at 60 minutes', () => {
    expect(loadProfile(vectorAppliances()).base).toHaveLength(96);
    expect(loadProfile(vectorAppliances(), 60).base).toHaveLength(24);
  });

  it('matches the hand-checked household profile', () => {
    const p = loadProfile(vectorAppliances());
    const base = p.base ?? [];
    expect(base[0]).toBeCloseTo(202.5, 10); // 00:00 fridge 52.5 + fans 150
    expect(base[20]).toBeCloseTo(52.5, 10); // 05:00 fridge only
    expect(base[72]).toBeCloseTo(1112.5, 10); // 18:00 fridge + AC 900 + TV 100 + LED 60
    expect(base[84]).toBeCloseTo(362.5, 10); // 21:00 fridge + TV + LED + fans
    expect(base[92]).toBeCloseTo(262.5, 10); // 23:00 fridge + LED + fans
  });

  it('integrates to the daily energy: 6020 Wh', () => {
    const base = loadProfile(vectorAppliances()).base ?? [];
    const wattHours = base.reduce((sum, w) => sum + (w * 15) / 60, 0);
    expect(wattHours).toBeCloseTo(6020, 8);
  });

  it('overlapping schedules add up', () => {
    const p = loadProfile([
      makeAppliance({ name: 'A', ratedPowerW: 100, blocks: [[18 * H, 19 * H]] }),
      makeAppliance({ name: 'B', ratedPowerW: 100, blocks: [[18 * H, 19 * H]] }),
    ]);
    expect(p.base?.[72]).toBeCloseTo(200, 10);
    expect(p.base?.[75]).toBeCloseTo(200, 10);
    expect(p.base?.[76]).toBeCloseTo(0, 10);
  });

  it('non-overlapping schedules never stack', () => {
    const p = loadProfile([
      makeAppliance({ name: 'A', ratedPowerW: 100, blocks: [[6 * H, 7 * H]] }),
      makeAppliance({ name: 'B', ratedPowerW: 100, blocks: [[7 * H, 8 * H]] }),
    ]);
    expect(Math.max(...(p.base ?? []))).toBeCloseTo(100, 10);
  });

  it('counts a part-interval at its share', () => {
    const p = loadProfile([makeAppliance({ name: 'A', ratedPowerW: 300, blocks: [[10, 20]] })]);
    expect(p.base?.[0]).toBeCloseTo((300 * 5) / 15, 10);
    expect(p.base?.[1]).toBeCloseTo((300 * 5) / 15, 10);
  });

  it('rejects an interval that does not divide the day', () => {
    expect(() => loadProfile([], 7)).toThrow(RangeError);
    expect(() => loadProfile([], 0)).toThrow(RangeError);
    expect(() => loadProfile([], 2.5)).toThrow(RangeError);
  });

  it('zero appliances gives zeros; a missing rating is excluded with a warning', () => {
    expect(loadProfile([]).base?.every((w) => w === 0)).toBe(true);
    const p = loadProfile([
      makeAppliance({ name: 'Mystery', ratedPowerW: null, blocks: [[0, H]] }),
    ]);
    expect(p.base).toBeNull();
    expect(p.warnings.join(' ')).toContain('Mystery');
  });
});

describe('coincidentPeakW', () => {
  it('finds 1112.5 W at 18:00', () => {
    const peak = coincidentPeakW(loadProfile(vectorAppliances()));
    expect(peak.base).toBeCloseTo(1112.5, 10);
    expect(peak.peakIntervalIndex).toBe(72);
    expect(peak.peakStartMinute).toBe(1080);
    expect(peak.low).toBeLessThan(peak.base as number);
    expect(peak.high).toBeGreaterThan(peak.base as number);
    expect(peak.warnings.join(' ')).toContain('interval average');
    expect(peak.requiresProfessionalReview).toBe(true);
  });
  it('is null without a profile and 0 for no appliances', () => {
    const none = coincidentPeakW(
      loadProfile([makeAppliance({ name: 'X', ratedPowerW: null, blocks: [[0, H]] })])
    );
    expect(none.base).toBeNull();
    expect(coincidentPeakW(loadProfile([])).base).toBe(0);
  });
});
