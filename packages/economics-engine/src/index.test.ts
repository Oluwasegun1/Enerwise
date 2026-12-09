import { describe, expect, it } from 'vitest';
import { createMoneyKobo } from '@enerwise/contracts';
import { sumKobo } from './index';

describe('economics-engine', () => {
  it('sums integer kobo amounts in NGN', () => {
    const gridSpend = createMoneyKobo(5_000_000, 'NGN');
    const dieselSpend = createMoneyKobo(18_000_000, 'NGN');
    expect(sumKobo([gridSpend, dieselSpend])).toEqual({
      amountKobo: 23_000_000,
      currency: 'NGN',
    });
  });
});
