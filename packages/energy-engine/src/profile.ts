import { isComputable, makeResult, resolveAppliance } from './internal';
import { MINUTES_PER_DAY } from './units';
import type { Appliance, EngineResult } from './types';

/** A 24-hour load profile: average total watts for each interval, starting at 00:00 local. */
export interface LoadProfileResult extends EngineResult<readonly number[]> {
  readonly intervalMinutes: number;
}

/** The highest interval of a load profile, with where it falls in the day. */
export interface CoincidentPeakResult extends EngineResult<number> {
  /** Index of the first interval that holds the base peak, or null if there is no profile. */
  readonly peakIntervalIndex: number | null;
  /** Minutes after local midnight at which that interval starts. */
  readonly peakStartMinute: number | null;
}

/**
 * Total load per interval across 24 hours, so overlapping schedules add up.
 *
 * Formula: for interval `k` covering `[k·i, (k+1)·i)` minutes,
 * `W[k] = Σ quantity × ratedPowerW × dutyFactor × (minutes the appliance runs inside k ÷ i)`.
 * This is the duty-weighted average draw in each interval. A block that covers part of an
 * interval counts for that fraction. Appliances with missing inputs are excluded with a warning.
 *
 * @param appliances - Appliances with time blocks.
 * @param intervalMinutes - Interval length; must be a positive whole number dividing 1440. Default 15.
 * @returns Profile of `1440 ÷ intervalMinutes` values in W, unrounded.
 * @throws RangeError if `intervalMinutes` is not a positive whole divisor of 1440.
 */
export function loadProfile(
  appliances: readonly Appliance[],
  intervalMinutes = 15
): LoadProfileResult {
  if (
    !Number.isInteger(intervalMinutes) ||
    intervalMinutes <= 0 ||
    MINUTES_PER_DAY % intervalMinutes !== 0
  ) {
    throw new RangeError('intervalMinutes must be a positive whole number that divides 1440');
  }
  const slots = MINUTES_PER_DAY / intervalMinutes;
  const assumptions = [
    `Each value is the duty-weighted average total draw over a ${intervalMinutes}-minute interval: Σ quantity × rated power × duty factor × share of the interval the appliance is on.`,
    'Time blocks are minutes of the local day (Africa/Lagos); overlapping schedules add up.',
    'Low and high use a supplied duty-factor range, otherwise a confidence band around base (high ±5%, medium ±15%, low ±30%).',
  ];
  const low = new Array<number>(slots).fill(0);
  const base = new Array<number>(slots).fill(0);
  const high = new Array<number>(slots).fill(0);
  const warnings: string[] = [];

  if (appliances.length === 0) {
    return {
      ...makeResult<readonly number[]>({
        low,
        base,
        high,
        unit: 'W per interval',
        assumptions,
        warnings: ['No appliances supplied; the profile is all zeros.'],
        inputsCompleteness: 0,
      }),
      intervalMinutes,
    };
  }

  let computed = 0;
  let completeness = 0;
  for (const appliance of appliances) {
    const r = resolveAppliance(appliance);
    completeness += r.completeness;
    warnings.push(...r.warnings);
    if (!isComputable(r)) {
      warnings.push(
        `${r.name}: ${r.missing.join(', ')} missing or invalid; excluded from the result and no value was guessed`
      );
      continue;
    }
    computed += 1;
    const wLow = r.quantity * r.ratedPowerW * r.dutyLow;
    const wBase = r.quantity * r.ratedPowerW * r.dutyBase;
    const wHigh = r.quantity * r.ratedPowerW * r.dutyHigh;
    for (const [s, e] of r.intervals) {
      const first = Math.floor(s / intervalMinutes);
      const last = Math.min(slots - 1, Math.ceil(e / intervalMinutes) - 1);
      for (let k = first; k <= last; k += 1) {
        const slotStart = k * intervalMinutes;
        const overlap = Math.min(e, slotStart + intervalMinutes) - Math.max(s, slotStart);
        if (overlap > 0) {
          const share = overlap / intervalMinutes;
          low[k] = (low[k] ?? 0) + wLow * share;
          base[k] = (base[k] ?? 0) + wBase * share;
          high[k] = (high[k] ?? 0) + wHigh * share;
        }
      }
    }
  }

  const any = computed > 0;
  return {
    ...makeResult<readonly number[]>({
      low: any ? low : null,
      base: any ? base : null,
      high: any ? high : null,
      unit: 'W per interval',
      assumptions,
      warnings,
      inputsCompleteness: completeness / appliances.length,
    }),
    intervalMinutes,
  };
}

function maxOf(series: readonly number[] | null): number | null {
  if (series === null || series.length === 0) return null;
  let max = series[0] ?? 0;
  for (const w of series) if (w > max) max = w;
  return max;
}

/**
 * Highest total load of a profile, the coincident peak.
 *
 * Formula: `peak = max over k of W[k]`, taken separately for low, base and high.
 * Because the profile holds duty-weighted averages, this is not an instantaneous peak:
 * several appliances drawing full rated power together can exceed it, so a warning says so.
 *
 * @param profile - Result of {@link loadProfile}.
 * @returns Result in W, unrounded, plus where the base peak starts.
 */
export function coincidentPeakW(profile: LoadProfileResult): CoincidentPeakResult {
  const low = maxOf(profile.low);
  const base = maxOf(profile.base);
  const high = maxOf(profile.high);
  let peakIntervalIndex: number | null = null;
  if (profile.base !== null && base !== null) {
    peakIntervalIndex = profile.base.findIndex((w) => w === base);
  }
  return {
    ...makeResult<number>({
      low,
      base,
      high,
      unit: 'W',
      assumptions: [
        'Coincident peak = the highest interval of the load profile (duty-weighted average draw).',
        ...profile.assumptions,
      ],
      warnings: [
        'The peak is an interval average. Starting surges and appliances drawing full rated power together can be higher; compare with connected load and check with equipment-specific data.',
        ...profile.warnings,
      ],
      inputsCompleteness: profile.inputsCompleteness,
    }),
    peakIntervalIndex,
    peakStartMinute:
      peakIntervalIndex === null ? null : peakIntervalIndex * profile.intervalMinutes,
  };
}
