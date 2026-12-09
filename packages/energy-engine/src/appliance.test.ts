import { describe, expect, it } from 'vitest';
import { connectedLoadW, dailyEnergyKwh, totalDailyEnergyKwh } from './appliance';
import { ENERGY_ENGINE_VERSION } from './version';
import { H, makeAppliance, vectorAppliances } from './test-fixtures';

const [ac, fridge, tv, fans, led] = vectorAppliances();
if (!ac || !fridge || !tv || !fans || !led) throw new Error('fixture missing');

describe('dailyEnergyKwh hand-checked vectors', () => {
  it('air conditioner: 900 W × 1 × 3 h = 2.70 kWh', () => {
    expect(dailyEnergyKwh(ac).base).toBeCloseTo(2.7, 10);
  });
  it('refrigerator: 150 W × 24 h × 0.35 = 1.26 kWh', () => {
    expect(dailyEnergyKwh(fridge).base).toBeCloseTo(1.26, 10);
  });
  it('television: 100 W × 5 h = 0.50 kWh', () => {
    expect(dailyEnergyKwh(tv).base).toBeCloseTo(0.5, 10);
  });
  it('fans: 75 W × 2 × 8 h (21:00 to 05:00, wraps midnight) = 1.20 kWh', () => {
    expect(dailyEnergyKwh(fans).base).toBeCloseTo(1.2, 10);
  });
  it('LED lamps: 10 W × 6 × 6 h = 0.36 kWh', () => {
    expect(dailyEnergyKwh(led).base).toBeCloseTo(0.36, 10);
  });
  it('base total is 6.02 kWh/day', () => {
    const total = totalDailyEnergyKwh(vectorAppliances());
    expect(total.base).toBeCloseTo(6.02, 10);
    expect(total.inputsCompleteness).toBe(1);
  });
  it('connected load is 1360 W (1.36 kW)', () => {
    expect(connectedLoadW(vectorAppliances()).base).toBeCloseTo(1360, 10);
  });
});

describe('result shape and ranges', () => {
  it('stamps version, review flag and assumptions on every result', () => {
    const r = dailyEnergyKwh(ac);
    expect(r.calculationVersion).toBe(ENERGY_ENGINE_VERSION);
    expect(r.requiresProfessionalReview).toBe(true);
    expect(r.assumptions.length).toBeGreaterThan(0);
  });
  it('high confidence gives a ±5% band, low confidence ±30%', () => {
    const high = dailyEnergyKwh(ac);
    expect(high.low).toBeCloseTo(2.7 * 0.95, 10);
    expect(high.high).toBeCloseTo(2.7 * 1.05, 10);
    const low = dailyEnergyKwh(
      makeAppliance({ name: 'AC', ratedPowerW: 900, blocks: [[0, 3 * H]], confidence: 'low' })
    );
    expect(low.low).toBeCloseTo(2.7 * 0.7, 10);
    expect(low.high).toBeCloseTo(2.7 * 1.3, 10);
  });
  it('uses a supplied duty-factor range instead of the band', () => {
    const r = dailyEnergyKwh(
      makeAppliance({
        name: 'Fridge',
        ratedPowerW: 150,
        blocks: [[0, 24 * H]],
        duty: 0.35,
        dutyRange: { low: 0.3, high: 0.45 },
      })
    );
    expect(r.low).toBeCloseTo((150 * 24 * 0.3) / 1000, 10);
    expect(r.base).toBeCloseTo(1.26, 10);
    expect(r.high).toBeCloseTo((150 * 24 * 0.45) / 1000, 10);
  });
  it('ignores an invalid duty range with a warning', () => {
    const r = dailyEnergyKwh(
      makeAppliance({
        name: 'X',
        ratedPowerW: 100,
        blocks: [[0, H]],
        duty: 0.5,
        dutyRange: { low: 0.6, high: 0.9 },
      })
    );
    expect(r.warnings.join(' ')).toContain('dutyFactorRange ignored');
    expect(r.low).toBeCloseTo(0.1 * 0.5 * 0.95, 10);
  });
});

describe('edge cases', () => {
  it('zero appliances: 0 with a warning and zero completeness', () => {
    const total = totalDailyEnergyKwh([]);
    expect([total.low, total.base, total.high]).toEqual([0, 0, 0]);
    expect(total.warnings.join(' ')).toContain('No appliances');
    expect(total.inputsCompleteness).toBe(0);
    expect(connectedLoadW([]).base).toBe(0);
  });
  it('one appliance: total equals the single result', () => {
    const total = totalDailyEnergyKwh([ac]);
    expect(total.base).toBeCloseTo(dailyEnergyKwh(ac).base as number, 12);
  });
  it('fractional hours: 100 W for 2 h 15 min = 0.225 kWh', () => {
    const r = dailyEnergyKwh(
      makeAppliance({ name: 'Pump', ratedPowerW: 100, blocks: [[600, 735]] })
    );
    expect(r.base).toBeCloseTo(0.225, 10);
  });
  it('24 hour operation: 100 W for 24 h = 2.4 kWh', () => {
    const r = dailyEnergyKwh(
      makeAppliance({ name: 'Router', ratedPowerW: 100, blocks: [[0, 24 * H]] })
    );
    expect(r.base).toBeCloseTo(2.4, 10);
  });
  it('overlapping blocks of one appliance are not double counted', () => {
    const r = dailyEnergyKwh(
      makeAppliance({
        name: 'Heater',
        ratedPowerW: 1000,
        blocks: [
          [0, 2 * H],
          [H, 3 * H],
        ],
      })
    );
    expect(r.base).toBeCloseTo(3, 10);
  });
  it('non-overlapping blocks add their hours', () => {
    const r = dailyEnergyKwh(
      makeAppliance({
        name: 'Heater',
        ratedPowerW: 1000,
        blocks: [
          [0, H],
          [5 * H, 7 * H],
        ],
      })
    );
    expect(r.base).toBeCloseTo(3, 10);
  });
});

describe('missing or invalid inputs return a warning, not a guess', () => {
  const noRating = makeAppliance({ name: 'Mystery pump', ratedPowerW: null, blocks: [[0, 2 * H]] });
  it('missing rating: null values, warning, 0.75 completeness', () => {
    const r = dailyEnergyKwh(noRating);
    expect([r.low, r.base, r.high]).toEqual([null, null, null]);
    expect(r.warnings.join(' ')).toContain('rated power');
    expect(r.inputsCompleteness).toBe(0.75);
  });
  it('total excludes it, warns, and lowers completeness', () => {
    const total = totalDailyEnergyKwh([tv, noRating]);
    expect(total.base).toBeCloseTo(0.5, 10);
    expect(total.warnings.join(' ')).toContain('Mystery pump');
    expect(total.inputsCompleteness).toBeCloseTo(0.875, 10);
  });
  it('total is null when no appliance can be computed', () => {
    expect(totalDailyEnergyKwh([noRating]).base).toBeNull();
  });
  it('connected load excludes it with a warning', () => {
    const r = connectedLoadW([tv, noRating]);
    expect(r.base).toBeCloseTo(100, 10);
    expect(r.inputsCompleteness).toBe(0.5);
    expect(r.warnings.join(' ')).toContain('rated power');
  });
  it('negative rating, duty above 1 and invalid blocks are rejected', () => {
    expect(
      dailyEnergyKwh(makeAppliance({ name: 'A', ratedPowerW: -5, blocks: [[0, H]] })).base
    ).toBeNull();
    expect(
      dailyEnergyKwh(makeAppliance({ name: 'B', ratedPowerW: 5, blocks: [[0, H]], duty: 1.5 })).base
    ).toBeNull();
    expect(
      dailyEnergyKwh(makeAppliance({ name: 'C', ratedPowerW: 5, blocks: [[60, 60]] })).base
    ).toBeNull();
    expect(
      dailyEnergyKwh(makeAppliance({ name: 'D', ratedPowerW: 5, blocks: [] })).base
    ).toBeNull();
  });
});
