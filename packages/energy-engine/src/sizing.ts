import { asResult, makeResult } from './internal';
import type { LoadProfileResult } from './profile';
import type { EngineResult, Sourced } from './types';

/** Continuous inverter rating needed, in kW and kVA. */
export interface InverterRequirement {
  readonly continuousKw: number;
  readonly apparentKva: number;
}

/** Battery capacity needed, in kWh. */
export interface BatterySize {
  readonly usableKwh: number;
  readonly nominalKwh: number;
}

/** Seasonal peak sun hours per day: low (worst season), base, high (best season). */
export interface SeasonalPeakSunHours {
  readonly low: number;
  readonly base: number;
  readonly high: number;
}

function mapValue<A, B>(value: A | null, fn: (v: A) => B): B | null {
  return value === null ? null : fn(value);
}

/**
 * Continuous inverter requirement in kW and kVA.
 *
 * Formula: `continuousKw = peakW × (1 + margin) ÷ 1000`; `apparentKva = continuousKw ÷ powerFactor`.
 * Surge or starting current is never assumed; the result always carries the warning
 * "needs equipment-specific check".
 *
 * @param peakW - Coincident peak in W, as a plain number or the result of `coincidentPeakW`.
 * @param powerFactor - Load power factor in (0, 1].
 * @param margin - Design margin as a fraction ≥ 0 (0.25 means 25% headroom).
 * @returns Result with kW and kVA, unrounded.
 * @throws RangeError if `powerFactor` is outside (0, 1] or `margin` is negative.
 */
export function inverterRequirement(
  peakW: number | EngineResult<number>,
  powerFactor: number,
  margin: number
): EngineResult<InverterRequirement> {
  if (!(powerFactor > 0 && powerFactor <= 1)) {
    throw new RangeError('powerFactor must be in (0, 1]');
  }
  if (!(Number.isFinite(margin) && margin >= 0)) {
    throw new RangeError('margin must be a finite number ≥ 0');
  }
  const peak = asResult(peakW, 'W', 'peakW');
  const size = (w: number): InverterRequirement => {
    const continuousKw = (w * (1 + margin)) / 1000;
    return { continuousKw, apparentKva: continuousKw / powerFactor };
  };
  return makeResult<InverterRequirement>({
    low: mapValue(peak.low, size),
    base: mapValue(peak.base, size),
    high: mapValue(peak.high, size),
    unit: 'kW and kVA',
    assumptions: [
      `Continuous kW = peak W × (1 + margin) ÷ 1000, with margin ${margin}.`,
      `Apparent kVA = continuous kW ÷ power factor, with power factor ${powerFactor}.`,
      ...peak.assumptions,
    ],
    warnings: [
      'Surge and motor starting current are not assumed: needs equipment-specific check.',
      ...peak.warnings,
    ],
    inputsCompleteness: peak.inputsCompleteness,
  });
}

/**
 * Battery capacity for a backup window.
 *
 * Formula: `loadKwh = Σ W[k] × intervalMinutes ÷ 60 ÷ 1000` over the whole profile;
 * `usableKwh = loadKwh ÷ (inverterEff × batteryEff)`;
 * `nominalKwh = usableKwh ÷ (dod − reserveSoc)`.
 * The backup window is every interval in the supplied profile. `reserveSoc` is a fraction of
 * nominal capacity kept unused, so the share of nominal available for backup is `dod − reserveSoc`.
 * Discharge power is not checked and a warning says it must be.
 *
 * @param backupProfile - Result of `loadProfile` for the loads and window to back up.
 * @param dod - Depth of discharge as a fraction in (0, 1].
 * @param inverterEff - Inverter efficiency in (0, 1].
 * @param batteryEff - Battery round-trip or discharge efficiency in (0, 1].
 * @param reserveSoc - Reserve state of charge as a fraction in [0, dod).
 * @returns Result with usable and nominal kWh, unrounded.
 * @throws RangeError if any parameter is outside its range.
 */
export function batterySizing(
  backupProfile: LoadProfileResult,
  dod: number,
  inverterEff: number,
  batteryEff: number,
  reserveSoc: number
): EngineResult<BatterySize> {
  if (!(dod > 0 && dod <= 1)) throw new RangeError('dod must be in (0, 1]');
  if (!(inverterEff > 0 && inverterEff <= 1)) throw new RangeError('inverterEff must be in (0, 1]');
  if (!(batteryEff > 0 && batteryEff <= 1)) throw new RangeError('batteryEff must be in (0, 1]');
  if (!(reserveSoc >= 0 && reserveSoc < dod)) {
    throw new RangeError('reserveSoc must be in [0, dod)');
  }
  const intervalMinutes = backupProfile.intervalMinutes;
  const size = (series: readonly number[]): BatterySize => {
    let wattHours = 0;
    for (const w of series) wattHours += (w * intervalMinutes) / 60;
    const usableKwh = wattHours / 1000 / (inverterEff * batteryEff);
    return { usableKwh, nominalKwh: usableKwh / (dod - reserveSoc) };
  };
  const windowHours = ((backupProfile.base?.length ?? 0) * intervalMinutes) / 60;
  return makeResult<BatterySize>({
    low: mapValue(backupProfile.low, size),
    base: mapValue(backupProfile.base, size),
    high: mapValue(backupProfile.high, size),
    unit: 'kWh',
    assumptions: [
      `Backup window is every interval of the supplied profile (${windowHours} h).`,
      `Usable kWh = load kWh ÷ (inverter efficiency ${inverterEff} × battery efficiency ${batteryEff}).`,
      `Nominal kWh = usable kWh ÷ (depth of discharge ${dod} − reserve SOC ${reserveSoc}).`,
      ...backupProfile.assumptions,
    ],
    warnings: [
      'Discharge power must be checked: the battery and inverter must deliver the peak load, which this energy sizing does not verify.',
      ...backupProfile.warnings,
    ],
    inputsCompleteness: backupProfile.inputsCompleteness,
  });
}

/**
 * PV array size from a daily energy balance.
 *
 * Formula: `kWp = dailyKwh ÷ (peakSunHours × performanceRatio)`.
 * Seasonal pairing: `low` kWp uses low energy with the best-season sun hours,
 * `high` kWp uses high energy with the worst-season sun hours, and `base` uses the base values.
 *
 * @param dailyKwh - Daily energy in kWh, as a plain number or a prior result.
 * @param peakSunHours - Sourced low/base/high peak sun hours per day, all above 0 and in order.
 * @param performanceRatio - Overall system performance ratio in (0, 1].
 * @returns Result in kWp, unrounded.
 * @throws RangeError if sun hours or the performance ratio are invalid.
 */
export function pvSizingKwp(
  dailyKwh: number | EngineResult<number>,
  peakSunHours: Sourced<SeasonalPeakSunHours, 'h/day'>,
  performanceRatio: number
): EngineResult<number> {
  const { low: sunLow, base: sunBase, high: sunHigh } = peakSunHours.value;
  const sunValid =
    [sunLow, sunBase, sunHigh].every((v) => Number.isFinite(v) && v > 0) &&
    sunLow <= sunBase &&
    sunBase <= sunHigh;
  if (!sunValid) {
    throw new RangeError('peakSunHours must be finite, above 0 and ordered low ≤ base ≤ high');
  }
  if (!(performanceRatio > 0 && performanceRatio <= 1)) {
    throw new RangeError('performanceRatio must be in (0, 1]');
  }
  const daily = asResult(dailyKwh, 'kWh/day', 'dailyKwh');
  return makeResult<number>({
    low: mapValue(daily.low, (e) => e / (sunHigh * performanceRatio)),
    base: mapValue(daily.base, (e) => e / (sunBase * performanceRatio)),
    high: mapValue(daily.high, (e) => e / (sunLow * performanceRatio)),
    unit: 'kWp',
    assumptions: [
      `kWp = daily kWh ÷ (peak sun hours × performance ratio ${performanceRatio}).`,
      `Peak sun hours from "${peakSunHours.source}" (confidence ${peakSunHours.confidence}): low ${sunLow}, base ${sunBase}, high ${sunHigh} h/day.`,
      'Low kWp pairs low energy with the best-season sun; high kWp pairs high energy with the worst-season sun.',
      ...daily.assumptions,
    ],
    warnings: [
      'Energy balance only: roof area, orientation, shading, tilt, battery charging losses and inverter limits are not considered.',
      ...daily.warnings,
    ],
    inputsCompleteness: daily.inputsCompleteness,
  });
}
