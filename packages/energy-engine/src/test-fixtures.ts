import type { Appliance, Confidence, Sourced } from './types';

/** Minutes per hour, so test schedules read as hours: `[18 * H, 21 * H]`. */
export const H = 60;

/** Builds a sourced value for tests. */
export function sourced<T, U extends string>(
  value: T,
  unit: U,
  confidence: Confidence = 'high'
): Sourced<T, U> {
  return { value, unit, source: 'test_vector', confidence };
}

export interface ApplianceSpec {
  readonly name: string;
  readonly quantity?: number;
  /** Omit or pass null to simulate a missing rating. */
  readonly ratedPowerW?: number | null;
  readonly blocks: readonly (readonly [number, number])[];
  readonly duty?: number;
  readonly confidence?: Confidence;
  readonly dutyRange?: { readonly low: number; readonly high: number };
}

/** Builds an appliance for tests from a compact spec. */
export function makeAppliance(spec: ApplianceSpec): Appliance {
  const confidence = spec.confidence ?? 'high';
  const base = {
    id: spec.name.toLowerCase().replace(/\s+/g, '-'),
    name: spec.name,
    quantity: sourced(spec.quantity ?? 1, 'count', confidence),
    timeBlocks: sourced(
      spec.blocks.map(([startMinute, endMinute]) => ({ startMinute, endMinute })),
      'minute-of-day',
      confidence
    ),
    dutyFactor: sourced(spec.duty ?? 1, 'fraction', confidence),
  };
  return {
    ...base,
    ...(spec.ratedPowerW === undefined || spec.ratedPowerW === null
      ? {}
      : { ratedPowerW: sourced(spec.ratedPowerW, 'W', confidence) }),
    ...(spec.dutyRange ? { dutyFactorRange: spec.dutyRange } : {}),
  };
}

/** The five-appliance household from the design example. Base total 6.02 kWh/day, 1360 W. */
export function vectorAppliances(): Appliance[] {
  return [
    makeAppliance({ name: 'Air conditioner', ratedPowerW: 900, blocks: [[18 * H, 21 * H]] }),
    makeAppliance({ name: 'Refrigerator', ratedPowerW: 150, blocks: [[0, 24 * H]], duty: 0.35 }),
    makeAppliance({ name: 'Television', ratedPowerW: 100, blocks: [[18 * H, 23 * H]] }),
    makeAppliance({ name: 'Fans', quantity: 2, ratedPowerW: 75, blocks: [[21 * H, 5 * H]] }),
    makeAppliance({ name: 'LED lamps', quantity: 6, ratedPowerW: 10, blocks: [[18 * H, 24 * H]] }),
  ];
}
