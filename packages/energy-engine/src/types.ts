import type { Confidence } from '@enerwise/contracts';

export type { Confidence };

/** A value that carries its unit, where it came from and how far it can be trusted. */
export interface Sourced<T, U extends string = string> {
  readonly value: T;
  readonly unit: U;
  readonly source: string;
  readonly confidence: Confidence;
}

/**
 * A period of operation in minutes of the local property day (Africa/Lagos).
 * `startMinute` is in [0, 1440), `endMinute` in (0, 1440]. If `endMinute < startMinute`
 * the block wraps past midnight. Use `endMinute = 1440` for "until midnight".
 */
export interface TimeBlock {
  readonly startMinute: number;
  readonly endMinute: number;
}

/** An appliance as entered by the user or an assessor. Rated power may be missing. */
export interface Appliance {
  readonly id: string;
  readonly name: string;
  readonly quantity: Sourced<number, 'count'>;
  /** Canonical watts. Absent means unknown; the engine never substitutes a default. */
  readonly ratedPowerW?: Sourced<number, 'W'>;
  readonly timeBlocks: Sourced<readonly TimeBlock[], 'minute-of-day'>;
  /** Average share of rated power drawn while on, in [0, 1]. */
  readonly dutyFactor: Sourced<number, 'fraction'>;
  /** Optional explicit uncertainty on the duty factor: 0 ≤ low ≤ dutyFactor ≤ high ≤ 1. */
  readonly dutyFactorRange?: { readonly low: number; readonly high: number };
}

/**
 * Shape shared by every engine result. Values are never rounded in the engine.
 * `null` means "could not be computed from the inputs", never a guess.
 */
export interface EngineResult<T> {
  readonly low: T | null;
  readonly base: T | null;
  readonly high: T | null;
  readonly unit: string;
  readonly assumptions: readonly string[];
  readonly warnings: readonly string[];
  /** Share of required inputs that were present and valid, in [0, 1]. */
  readonly inputsCompleteness: number;
  readonly calculationVersion: string;
  readonly requiresProfessionalReview: true;
}
