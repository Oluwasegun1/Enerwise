import { ENERGY_ENGINE_VERSION } from './version';
import { MINUTES_PER_DAY } from './units';
import type { Appliance, Confidence, EngineResult, TimeBlock } from './types';

export type Interval = readonly [start: number, end: number];

const CONFIDENCE_BAND: Record<Confidence, number> = { high: 0.05, medium: 0.15, low: 0.3 };
const CONFIDENCE_RANK: Record<Confidence, number> = { low: 0, medium: 1, high: 2 };

/** Relative uncertainty applied around base for a given confidence. */
export function bandFraction(confidence: Confidence): number {
  return CONFIDENCE_BAND[confidence];
}

/** Lowest confidence in a list; `high` for an empty list. */
export function lowestConfidence(list: readonly Confidence[]): Confidence {
  let lowest: Confidence = 'high';
  for (const c of list) {
    if (CONFIDENCE_RANK[c] < CONFIDENCE_RANK[lowest]) lowest = c;
  }
  return lowest;
}

export function isNonNegative(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0;
}

function isFraction(n: unknown): n is number {
  return isNonNegative(n) && n <= 1;
}

/**
 * Validates blocks and returns disjoint, sorted intervals within [0, 1440].
 * Returns null if there are no blocks or any block is invalid (no partial guess).
 */
export function normalizeBlocks(blocks: readonly TimeBlock[]): Interval[] | null {
  if (!Array.isArray(blocks) || blocks.length === 0) return null;
  const raw: [number, number][] = [];
  for (const block of blocks) {
    const s = block.startMinute;
    const e = block.endMinute;
    const valid =
      Number.isFinite(s) &&
      Number.isFinite(e) &&
      s >= 0 &&
      s < MINUTES_PER_DAY &&
      e > 0 &&
      e <= MINUTES_PER_DAY &&
      s !== e;
    if (!valid) return null;
    if (e > s) {
      raw.push([s, e]);
    } else {
      raw.push([s, MINUTES_PER_DAY]);
      raw.push([0, e]);
    }
  }
  raw.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [s, e] of raw) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }
  return merged;
}

/** Total minutes covered by disjoint intervals. */
export function totalMinutes(intervals: readonly Interval[]): number {
  let minutes = 0;
  for (const [s, e] of intervals) minutes += e - s;
  return minutes;
}

export interface Resolved {
  readonly name: string;
  readonly quantity: number | null;
  readonly ratedPowerW: number | null;
  readonly dutyBase: number | null;
  readonly dutyLow: number | null;
  readonly dutyHigh: number | null;
  readonly intervals: Interval[] | null;
  readonly hours: number | null;
  /** Human-readable names of inputs that are missing or invalid. */
  readonly missing: string[];
  /** Extra warnings found while validating (for example an invalid duty range). */
  readonly warnings: string[];
  /** Share of the four required inputs that are valid. */
  readonly completeness: number;
  readonly computable: boolean;
  /** Lowest confidence over the four required inputs. */
  readonly confidence: Confidence;
  /** Lowest confidence over quantity and rated power only. */
  readonly powerConfidence: Confidence;
}

export type ComputableResolved = Resolved & {
  readonly quantity: number;
  readonly ratedPowerW: number;
  readonly dutyBase: number;
  readonly dutyLow: number;
  readonly dutyHigh: number;
  readonly intervals: Interval[];
  readonly hours: number;
};

export function isComputable(r: Resolved): r is ComputableResolved {
  return r.computable;
}

/** Validates one appliance and derives low/base/high duty without guessing missing data. */
export function resolveAppliance(a: Appliance): Resolved {
  const missing: string[] = [];
  const warnings: string[] = [];

  const quantity = isNonNegative(a.quantity.value) ? a.quantity.value : null;
  if (quantity === null) missing.push('quantity');

  const rating =
    a.ratedPowerW !== undefined && isNonNegative(a.ratedPowerW.value) ? a.ratedPowerW.value : null;
  if (rating === null) missing.push('rated power');

  const intervals = normalizeBlocks(a.timeBlocks.value);
  if (intervals === null) missing.push('time blocks');

  const duty = isFraction(a.dutyFactor.value) ? a.dutyFactor.value : null;
  if (duty === null) missing.push('duty factor');

  const confidence = lowestConfidence([
    a.quantity.confidence,
    a.timeBlocks.confidence,
    a.dutyFactor.confidence,
    ...(a.ratedPowerW ? [a.ratedPowerW.confidence] : []),
  ]);
  const powerConfidence = lowestConfidence([
    a.quantity.confidence,
    ...(a.ratedPowerW ? [a.ratedPowerW.confidence] : []),
  ]);

  let dutyLow: number | null = null;
  let dutyHigh: number | null = null;
  if (duty !== null) {
    const b = bandFraction(confidence);
    dutyLow = duty * (1 - b);
    dutyHigh = duty * (1 + b);
    const range = a.dutyFactorRange;
    if (range) {
      if (
        isFraction(range.low) &&
        isFraction(range.high) &&
        range.low <= duty &&
        duty <= range.high
      ) {
        dutyLow = range.low;
        dutyHigh = range.high;
      } else {
        warnings.push(
          `${a.name}: dutyFactorRange ignored (needs 0 ≤ low ≤ duty factor ≤ high ≤ 1); confidence band used`
        );
      }
    }
  }

  const completeness = (4 - missing.length) / 4;
  const hours = intervals === null ? null : totalMinutes(intervals) / 60;

  return {
    name: a.name,
    quantity,
    ratedPowerW: rating,
    dutyBase: duty,
    dutyLow,
    dutyHigh,
    intervals,
    hours,
    missing,
    warnings,
    completeness,
    computable: missing.length === 0,
    confidence,
    powerConfidence,
  };
}

export function makeResult<T>(parts: {
  low: T | null;
  base: T | null;
  high: T | null;
  unit: string;
  assumptions: readonly string[];
  warnings: readonly string[];
  inputsCompleteness: number;
}): EngineResult<T> {
  return {
    ...parts,
    calculationVersion: ENERGY_ENGINE_VERSION,
    requiresProfessionalReview: true,
  };
}

/** Accepts a plain number or a prior result so uncertainty can flow between functions. */
export function asResult(
  value: number | EngineResult<number>,
  unit: string,
  label: string
): EngineResult<number> {
  if (typeof value !== 'number') return value;
  if (!isNonNegative(value)) {
    throw new RangeError(`${label} must be a finite number ≥ 0`);
  }
  return makeResult<number>({
    low: value,
    base: value,
    high: value,
    unit,
    assumptions: [`${label} was supplied as a single value, so no uncertainty range is available.`],
    warnings: [],
    inputsCompleteness: 1,
  });
}
