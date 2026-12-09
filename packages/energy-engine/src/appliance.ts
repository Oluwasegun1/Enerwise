import {
  bandFraction,
  isComputable,
  makeResult,
  resolveAppliance,
  type ComputableResolved,
} from './internal';
import type { Appliance, EngineResult } from './types';

const ENERGY_ASSUMPTIONS: readonly string[] = [
  'Energy per day = quantity × rated power (W) × hours from time blocks × duty factor ÷ 1000.',
  "Hours are the union of an appliance's time blocks, so overlapping blocks are not double counted.",
  'Time blocks are minutes of the local day (Africa/Lagos); a block ending before it starts wraps past midnight.',
  'Low and high use a supplied duty-factor range, otherwise a confidence band around base (high ±5%, medium ±15%, low ±30%) from the lowest input confidence. The band is not clamped.',
];

function energyKwh(r: ComputableResolved, duty: number): number {
  return (r.quantity * r.ratedPowerW * r.hours * duty) / 1000;
}

function excludedWarning(name: string, missing: readonly string[]): string {
  return `${name}: ${missing.join(', ')} missing or invalid; excluded from the result and no value was guessed`;
}

/**
 * Daily energy of one appliance in kWh.
 *
 * Formula: `kWh/day = quantity × ratedPowerW × hours × dutyFactor ÷ 1000`, where
 * `hours` is the union of the appliance's time blocks (minutes covered ÷ 60).
 * Low/base/high apply the duty-factor range, or a confidence band when none is given.
 * A missing or invalid input returns `null` values and a warning, never a default.
 *
 * @param appliance - Appliance with sourced quantity, rating, time blocks and duty factor.
 * @returns Result in kWh/day, unrounded.
 */
export function dailyEnergyKwh(appliance: Appliance): EngineResult<number> {
  const r = resolveAppliance(appliance);
  if (!isComputable(r)) {
    return makeResult<number>({
      low: null,
      base: null,
      high: null,
      unit: 'kWh/day',
      assumptions: ENERGY_ASSUMPTIONS,
      warnings: [...r.warnings, excludedWarning(r.name, r.missing)],
      inputsCompleteness: r.completeness,
    });
  }
  return makeResult<number>({
    low: energyKwh(r, r.dutyLow),
    base: energyKwh(r, r.dutyBase),
    high: energyKwh(r, r.dutyHigh),
    unit: 'kWh/day',
    assumptions: ENERGY_ASSUMPTIONS,
    warnings: r.warnings,
    inputsCompleteness: r.completeness,
  });
}

/**
 * Total daily energy of many appliances in kWh.
 *
 * Formula: `Σ dailyEnergyKwh(appliance)` over appliances whose inputs are complete.
 * Appliances with missing inputs are excluded with a warning, so the total is partial
 * and `inputsCompleteness` is below 1. Zero appliances gives 0 with a warning.
 *
 * @param appliances - Appliances to add up.
 * @returns Result in kWh/day, unrounded.
 */
export function totalDailyEnergyKwh(appliances: readonly Appliance[]): EngineResult<number> {
  if (appliances.length === 0) {
    return makeResult<number>({
      low: 0,
      base: 0,
      high: 0,
      unit: 'kWh/day',
      assumptions: ENERGY_ASSUMPTIONS,
      warnings: ['No appliances supplied; total is 0 kWh/day.'],
      inputsCompleteness: 0,
    });
  }
  let low = 0;
  let base = 0;
  let high = 0;
  let computed = 0;
  let completeness = 0;
  const warnings: string[] = [];
  for (const appliance of appliances) {
    const r = resolveAppliance(appliance);
    completeness += r.completeness;
    warnings.push(...r.warnings);
    if (isComputable(r)) {
      low += energyKwh(r, r.dutyLow);
      base += energyKwh(r, r.dutyBase);
      high += energyKwh(r, r.dutyHigh);
      computed += 1;
    } else {
      warnings.push(excludedWarning(r.name, r.missing));
    }
  }
  const any = computed > 0;
  return makeResult<number>({
    low: any ? low : null,
    base: any ? base : null,
    high: any ? high : null,
    unit: 'kWh/day',
    assumptions: ENERGY_ASSUMPTIONS,
    warnings,
    inputsCompleteness: completeness / appliances.length,
  });
}

/**
 * Connected load in watts: the sum of rated power of everything that could run at once.
 *
 * Formula: `W = Σ quantity × ratedPowerW`. Duty factor and schedules are not applied,
 * so this is an upper bound on draw, not the expected peak. Low/high apply a confidence
 * band (high ±5%, medium ±15%, low ±30%) from the lowest of quantity and rating confidence.
 * Appliances without a valid quantity and rating are excluded with a warning.
 *
 * @param appliances - Appliances to add up.
 * @returns Result in W, unrounded.
 */
export function connectedLoadW(appliances: readonly Appliance[]): EngineResult<number> {
  const assumptions = [
    'Connected load = Σ quantity × rated power (W); duty factor and schedules are not applied.',
    'Low and high use a confidence band (high ±5%, medium ±15%, low ±30%) from the lowest of quantity and rating confidence.',
  ];
  if (appliances.length === 0) {
    return makeResult<number>({
      low: 0,
      base: 0,
      high: 0,
      unit: 'W',
      assumptions,
      warnings: ['No appliances supplied; connected load is 0 W.'],
      inputsCompleteness: 0,
    });
  }
  let low = 0;
  let base = 0;
  let high = 0;
  let computed = 0;
  const warnings: string[] = [];
  for (const appliance of appliances) {
    const r = resolveAppliance(appliance);
    if (r.quantity !== null && r.ratedPowerW !== null) {
      const watts = r.quantity * r.ratedPowerW;
      const b = bandFraction(r.powerConfidence);
      low += watts * (1 - b);
      base += watts;
      high += watts * (1 + b);
      computed += 1;
    } else {
      const needed = r.missing.filter((m) => m === 'quantity' || m === 'rated power');
      warnings.push(excludedWarning(r.name, needed));
    }
  }
  const any = computed > 0;
  return makeResult<number>({
    low: any ? low : null,
    base: any ? base : null,
    high: any ? high : null,
    unit: 'W',
    assumptions,
    warnings,
    inputsCompleteness: computed / appliances.length,
  });
}
