import { describe, expect, it } from 'vitest';
import {
  CreateGeneratorExpenseInputSchema,
  CreateGridTransactionInputSchema,
  CreateVerifiedTariffRateInputSchema,
  UpsertEnergyProfileInputSchema,
} from './tariffs-and-journal';

describe('Tariffs and journal contracts', () => {
  it('validates verified tariff rate inputs and rejects reversed effective dates', () => {
    const valid = CreateVerifiedTariffRateInputSchema.parse({
      discoId: '11111111-2222-4333-8444-555555555555',
      band: 'A',
      customerClass: 'residential',
      rateKoboPerKwh: 20_950,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-06-30',
      sourceUrl: 'https://nerc.gov.ng/tariff-order-2026',
    });
    expect(valid.rateKoboPerKwh).toBe(20_950);

    expect(() =>
      CreateVerifiedTariffRateInputSchema.parse({
        discoId: '11111111-2222-4333-8444-555555555555',
        band: 'A',
        customerClass: 'residential',
        rateKoboPerKwh: 20_950,
        effectiveFrom: '2026-07-01',
        effectiveTo: '2026-06-30',
        sourceUrl: 'https://nerc.gov.ng/tariff-order-2026',
      })
    ).toThrow();
  });

  it('validates energy profile, grid transactions (optional kWh), and generator expenses', () => {
    expect(
      UpsertEnergyProfileInputSchema.parse({
        discoId: '11111111-2222-4333-8444-555555555555',
        band: 'B',
        customerClass: 'residential',
        meterType: 'prepaid',
        billingFrequency: 'per_token',
        averageSupplyHoursPerDay: 16,
        generatorUse: 'backup',
      }).meterType
    ).toBe('prepaid');

    const tokenWithoutKwh = CreateGridTransactionInputSchema.parse({
      transactionType: 'token',
      amountKobo: 2_500_000,
      periodStart: '2026-06-01',
      periodEnd: '2026-06-15',
    });
    expect(tokenWithoutKwh.kwh).toBeUndefined();
    expect(tokenWithoutKwh.currency).toBe('NGN');

    const negativeAdjustment = CreateGridTransactionInputSchema.parse({
      transactionType: 'adjustment',
      amountKobo: -500_000,
      periodStart: '2026-06-01',
      periodEnd: '2026-06-30',
    });
    expect(negativeAdjustment.amountKobo).toBe(-500_000);

    const diesel = CreateGeneratorExpenseInputSchema.parse({
      expenseDate: '2026-06-10',
      fuelType: 'diesel',
      litres: 50,
      unitPriceKobo: 135_000,
      amountKobo: 6_750_000,
      runtimeHours: 28.5,
    });
    expect(diesel.amountKobo).toBe(6_750_000);
  });
});
