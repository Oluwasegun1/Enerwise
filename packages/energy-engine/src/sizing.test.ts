import { describe, expect, it } from 'vitest';
import { loadProfile, coincidentPeakW } from './profile';
import { batterySizing, inverterRequirement, pvSizingKwp } from './sizing';
import { H, makeAppliance, sourced, vectorAppliances } from './test-fixtures';

describe('inverterRequirement', () => {
  it('1112.5 W, pf 0.8, margin 25% → 1.390625 kW and 1.73828125 kVA', () => {
    const r = inverterRequirement(coincidentPeakW(loadProfile(vectorAppliances())), 0.8, 0.25);
    expect(r.base?.continuousKw).toBeCloseTo(1.390625, 10);
    expect(r.base?.apparentKva).toBeCloseTo(1.73828125, 10);
    expect(r.low?.continuousKw).toBeLessThan(r.base?.continuousKw ?? 0);
  });
  it('flags surge as needing an equipment-specific check, never assuming it', () => {
    const r = inverterRequirement(1000, 1, 0);
    expect(r.warnings.join(' ')).toContain('needs equipment-specific check');
    expect(r.base).toEqual({ continuousKw: 1, apparentKva: 1 });
    expect(r.requiresProfessionalReview).toBe(true);
  });
  it('propagates a missing peak and rejects bad parameters', () => {
    const noPeak = coincidentPeakW(
      loadProfile([makeAppliance({ name: 'X', ratedPowerW: null, blocks: [[0, H]] })])
    );
    expect(inverterRequirement(noPeak, 0.8, 0.2).base).toBeNull();
    expect(() => inverterRequirement(1000, 0, 0.2)).toThrow(RangeError);
    expect(() => inverterRequirement(1000, 1.1, 0.2)).toThrow(RangeError);
    expect(() => inverterRequirement(1000, 0.8, -0.1)).toThrow(RangeError);
    expect(() => inverterRequirement(-5, 0.8, 0.1)).toThrow(RangeError);
  });
});

describe('batterySizing', () => {
  const profile = loadProfile([
    makeAppliance({ name: 'Critical', ratedPowerW: 500, blocks: [[0, 4 * H]] }),
  ]);

  it('2 kWh load, efficiencies 0.8 × 0.5, DoD 0.8, reserve 0.3 → 5 kWh usable, 10 kWh nominal', () => {
    const r = batterySizing(profile, 0.8, 0.8, 0.5, 0.3);
    expect(r.base?.usableKwh).toBeCloseTo(5, 10);
    expect(r.base?.nominalKwh).toBeCloseTo(10, 10);
  });
  it('realistic efficiencies: 2 ÷ 0.9025 = 2.216 usable, ÷ 0.7 = 3.166 nominal', () => {
    const r = batterySizing(profile, 0.8, 0.95, 0.95, 0.1);
    expect(r.base?.usableKwh).toBeCloseTo(2.2160665, 6);
    expect(r.base?.nominalKwh).toBeCloseTo(3.1658093, 6);
  });
  it('always warns that discharge power must be checked', () => {
    expect(batterySizing(profile, 0.8, 0.95, 0.95, 0.1).warnings.join(' ')).toContain(
      'Discharge power must be checked'
    );
  });
  it('rejects out-of-range parameters', () => {
    expect(() => batterySizing(profile, 0, 0.9, 0.9, 0)).toThrow(RangeError);
    expect(() => batterySizing(profile, 0.8, 0, 0.9, 0)).toThrow(RangeError);
    expect(() => batterySizing(profile, 0.8, 0.9, 1.2, 0)).toThrow(RangeError);
    expect(() => batterySizing(profile, 0.8, 0.9, 0.9, 0.8)).toThrow(RangeError);
  });
});

describe('pvSizingKwp', () => {
  const sun = sourced({ low: 4, base: 5, high: 6 }, 'h/day', 'medium');

  it('6 kWh/day ÷ (5 h × 0.75) = 1.6 kWp, seasonal range 1.333 to 2.0', () => {
    const r = pvSizingKwp(6, sun, 0.75);
    expect(r.base).toBeCloseTo(1.6, 10);
    expect(r.low).toBeCloseTo(6 / (6 * 0.75), 10);
    expect(r.high).toBeCloseTo(2, 10);
  });
  it('orders low ≤ base ≤ high and carries upstream uncertainty', () => {
    const energy = {
      low: 5.719,
      base: 6.02,
      high: 6.321,
      unit: 'kWh/day',
      assumptions: [],
      warnings: [],
      inputsCompleteness: 1,
      calculationVersion: '0.2.0',
      requiresProfessionalReview: true as const,
    };
    const r = pvSizingKwp(energy, sun, 0.75);
    expect(r.base).toBeCloseTo(6.02 / 3.75, 10);
    expect(r.low).toBeCloseTo(5.719 / 4.5, 10);
    expect(r.high).toBeCloseTo(6.321 / 3, 10);
    expect((r.low as number) <= (r.base as number)).toBe(true);
    expect((r.base as number) <= (r.high as number)).toBe(true);
  });
  it('labels the sun-hour source and warns it is an energy balance only', () => {
    const r = pvSizingKwp(6, sun, 0.75);
    expect(r.assumptions.join(' ')).toContain('test_vector');
    expect(r.warnings.join(' ')).toContain('Energy balance only');
  });
  it('rejects invalid sun hours and performance ratio', () => {
    expect(() => pvSizingKwp(6, sourced({ low: 0, base: 5, high: 6 }, 'h/day'), 0.75)).toThrow(
      RangeError
    );
    expect(() => pvSizingKwp(6, sourced({ low: 6, base: 5, high: 4 }, 'h/day'), 0.75)).toThrow(
      RangeError
    );
    expect(() => pvSizingKwp(6, sun, 0)).toThrow(RangeError);
    expect(() => pvSizingKwp(6, sun, 1.2)).toThrow(RangeError);
  });
});
