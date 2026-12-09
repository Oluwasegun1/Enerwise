import { createMoneyKobo, type MoneyKobo } from '@enerwise/contracts';

/**
 * Pure economics calculation engine (no I/O, no randomness, no Date.now).
 * All money values use integer kobo + ISO currency code.
 */
export const ECONOMICS_ENGINE_VERSION = '0.1.0';

/**
 * Placeholder pure function: sums integer kobo amounts in a single currency.
 */
export function sumKobo(items: readonly MoneyKobo[], currency = 'NGN'): MoneyKobo {
  const normalized = currency.toUpperCase();
  let total = 0;
  for (const item of items) {
    if (item.currency.toUpperCase() !== normalized) {
      throw new Error(`Currency mismatch: expected ${normalized}, received ${item.currency}`);
    }
    total += item.amountKobo;
  }
  return createMoneyKobo(total, normalized);
}
