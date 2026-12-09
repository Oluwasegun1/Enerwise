import { z } from 'zod';

/**
 * The five trust-first data states enforced across the platform.
 */
export const DataStateSchema = z.enum(['measured', 'estimated', 'stale', 'gap', 'unavailable']);
export type DataState = z.infer<typeof DataStateSchema>;

export const ConfidenceSchema = z.enum(['low', 'medium', 'high']);
export type Confidence = z.infer<typeof ConfidenceSchema>;

/**
 * Money is stored strictly as integer minor units (kobo for NGN) + ISO 4217 currency code.
 */
export const MoneyKoboSchema = z.object({
  amountKobo: z.number().int(),
  currency: z.string().length(3).toUpperCase().default('NGN'),
});
export type MoneyKobo = z.infer<typeof MoneyKoboSchema>;

export function createMoneyKobo(amountKobo: number, currency = 'NGN'): MoneyKobo {
  return MoneyKoboSchema.parse({ amountKobo, currency });
}

export const NumericRangeSchema = z
  .object({
    low: z.number(),
    base: z.number(),
    high: z.number(),
  })
  .refine((r) => r.low <= r.base && r.base <= r.high, {
    message: 'Range must satisfy low <= base <= high',
  });
export type NumericRange = z.infer<typeof NumericRangeSchema>;

/**
 * Every calculation output carries its value or range, assumptions, source,
 * confidence, data state, and calculationVersion.
 */
export const CalculationOutputSchema = z.object({
  dataState: DataStateSchema,
  value: z.number().optional(),
  range: NumericRangeSchema.optional(),
  unit: z.string().min(1),
  assumptions: z.array(z.string().min(1)),
  source: z.string().min(1),
  confidence: ConfidenceSchema,
  calculationVersion: z.string().regex(/^\d+\.\d+\.\d+$/, 'Must be semver (e.g. 0.1.0)'),
});
export type CalculationOutput = z.infer<typeof CalculationOutputSchema>;

export * from './identity';
export * from './tariffs-and-journal';
