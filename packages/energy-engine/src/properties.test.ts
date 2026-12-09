import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { connectedLoadW, totalDailyEnergyKwh } from './appliance';
import { coincidentPeakW, loadProfile } from './profile';
import { kvaToVa, kwhToWh, kwToW, vaToKva, whToKwh, wToKw } from './units';
import { makeAppliance } from './test-fixtures';
import type { Confidence } from './types';

const applianceArb = fc
  .record({
    quantity: fc.integer({ min: 0, max: 10 }),
    ratedPowerW: fc.integer({ min: 0, max: 5000 }),
    duty: fc.double({ min: 0, max: 1, noNaN: true }),
    start: fc.integer({ min: 0, max: 1439 }),
    end: fc.integer({ min: 1, max: 1440 }),
    confidence: fc.constantFrom<Confidence>('low', 'medium', 'high'),
  })
  .filter((r) => r.start !== r.end)
  .map((r) =>
    makeAppliance({
      name: 'generated',
      quantity: r.quantity,
      ratedPowerW: r.ratedPowerW,
      duty: r.duty,
      blocks: [[r.start, r.end]],
      confidence: r.confidence,
    })
  );

const listArb = fc.array(applianceArb, { maxLength: 8 });

function close(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}

describe('property: loads are never negative', () => {
  it('energy, connected load, profile and peak are all ≥ 0', () => {
    fc.assert(
      fc.property(listArb, (list) => {
        const energy = totalDailyEnergyKwh(list);
        const connected = connectedLoadW(list);
        const profile = loadProfile(list);
        const peak = coincidentPeakW(profile);
        const scalars = [
          energy.low,
          energy.base,
          energy.high,
          connected.low,
          connected.base,
          connected.high,
          peak.low,
          peak.base,
          peak.high,
        ];
        for (const v of scalars) expect(v === null || v >= 0).toBe(true);
        for (const series of [profile.low, profile.base, profile.high]) {
          for (const w of series ?? []) expect(w).toBeGreaterThanOrEqual(0);
        }
      })
    );
  });
});

describe('property: adding an appliance never reduces totals', () => {
  it('total energy and connected load do not fall', () => {
    fc.assert(
      fc.property(listArb, applianceArb, (list, extra) => {
        const before = totalDailyEnergyKwh(list);
        const after = totalDailyEnergyKwh([...list, extra]);
        for (const key of ['low', 'base', 'high'] as const) {
          expect((after[key] ?? 0) >= (before[key] ?? 0)).toBe(true);
        }
        const loadBefore = connectedLoadW(list).base ?? 0;
        const loadAfter = connectedLoadW([...list, extra]).base ?? 0;
        expect(loadAfter >= loadBefore).toBe(true);
      })
    );
  });
});

describe('property: profile agrees with daily energy and connected load', () => {
  it('profile integrates to total energy, and the peak never exceeds connected load', () => {
    fc.assert(
      fc.property(listArb, (list) => {
        const profile = loadProfile(list);
        const wattHours = (profile.base ?? []).reduce((sum, w) => sum + (w * 15) / 60, 0);
        expect(close(wattHours / 1000, totalDailyEnergyKwh(list).base ?? 0)).toBe(true);
        const peak = coincidentPeakW(profile).base ?? 0;
        const connected = connectedLoadW(list).base ?? 0;
        expect(peak <= connected * (1 + 1e-9) + 1e-9).toBe(true);
      })
    );
  });
});

describe('property: unit conversions round-trip', () => {
  const value = fc.double({ min: 0, max: 1e9, noNaN: true });
  it('W↔kW, Wh↔kWh and VA↔kVA return the original value', () => {
    fc.assert(
      fc.property(value, (x) => {
        expect(close(kwToW(wToKw(x)), x)).toBe(true);
        expect(close(wToKw(kwToW(x)), x)).toBe(true);
        expect(close(kwhToWh(whToKwh(x)), x)).toBe(true);
        expect(close(kvaToVa(vaToKva(x)), x)).toBe(true);
      })
    );
  });
  it('known values', () => {
    expect(wToKw(1360)).toBe(1.36);
    expect(kwhToWh(6.02)).toBeCloseTo(6020, 10);
  });
});
