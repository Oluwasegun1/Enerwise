import { describe, expect, it } from 'vitest';
import {
  CalculationOutputSchema,
  createMoneyKobo,
  DataStateSchema,
  MoneyKoboSchema,
  NumericRangeSchema,
} from './index';

describe('Platform contracts (Zod schemas)', () => {
  it('accepts all five canonical data states and rejects unknown ones', () => {
    for (const state of ['measured', 'estimated', 'stale', 'gap', 'unavailable']) {
      expect(DataStateSchema.parse(state)).toBe(state);
    }
    expect(() => DataStateSchema.parse('inferred')).toThrow();
  });

  it('requires integer kobo for money values', () => {
    expect(createMoneyKobo(18_000_000, 'ngn')).toEqual({
      amountKobo: 18_000_000,
      currency: 'NGN',
    });
    expect(() => MoneyKoboSchema.parse({ amountKobo: 12.5, currency: 'NGN' })).toThrow();
  });

  it('enforces low <= base <= high on numeric ranges', () => {
    expect(NumericRangeSchema.parse({ low: 4.8, base: 6.0, high: 6.4 })).toEqual({
      low: 4.8,
      base: 6.0,
      high: 6.4,
    });
    expect(() => NumericRangeSchema.parse({ low: 7.0, base: 6.0, high: 6.4 })).toThrow();
  });

  it('validates a complete calculation output with semver calculationVersion', () => {
    const parsed = CalculationOutputSchema.parse({
      dataState: 'estimated',
      range: { low: 4.8, base: 6.0, high: 6.4 },
      unit: 'kWh/day',
      assumptions: ['User estimates, nameplates not yet supplied'],
      source: 'user_input',
      confidence: 'low',
      calculationVersion: '0.1.0',
    });
    expect(parsed.calculationVersion).toBe('0.1.0');
  });
});
