import { describe, expect, it } from 'vitest';
import { buildMonthlyJournalSummaries, evaluateEntryEffectiveUnitCost } from '../journal/summary';
import {
  calculateExpectedTariffChargeKobo,
  resolveTariffForPeriod,
  type TariffVersionRecord,
} from './resolver';

const CONTEXT = 'Ikeja Electric Band A (residential)';

describe('Versioned tariff period resolver', () => {
  it('applies a mid-billing-period rate change pro-rata by calendar days', () => {
    // June 2026 has 30 days:
    // - 1 Jun to 15 Jun (15 days): v2 @ 20,000 kobo/kWh (₦200/kWh)
    // - 16 Jun to 30 Jun (15 days): v3 @ 25,000 kobo/kWh (₦250/kWh)
    // Weighted rate = (15 * 20,000 + 15 * 25,000) / 30 = 22,500 kobo/kWh (₦225/kWh)
    const rates: TariffVersionRecord[] = [
      {
        id: '00000000-0000-4000-8000-000000000001',
        version: 1,
        rateKoboPerKwh: null,
        effectiveFrom: '2026-01-01',
        effectiveTo: null,
        sourceUrl: null,
        verificationStatus: 'unverified',
      },
      {
        id: '00000000-0000-4000-8000-000000000002',
        version: 2,
        rateKoboPerKwh: 20_000,
        effectiveFrom: '2026-04-01',
        effectiveTo: null,
        sourceUrl: 'https://nerc.gov.ng/order-2026-q2',
        verificationStatus: 'verified',
      },
      {
        id: '00000000-0000-4000-8000-000000000003',
        version: 3,
        rateKoboPerKwh: 25_000,
        effectiveFrom: '2026-06-16',
        effectiveTo: null,
        sourceUrl: 'https://nerc.gov.ng/order-2026-midyear',
        verificationStatus: 'verified',
      },
    ];

    const res = resolveTariffForPeriod({
      rates,
      periodStart: '2026-06-01',
      periodEnd: '2026-06-30',
      contextLabel: CONTEXT,
    });

    expect(res.status).toBe('verified');
    expect(res.totalDays).toBe(30);
    expect(res.weightedRateKoboPerKwh).toBe(22_500);
    expect(res.slices).toEqual([
      {
        tariffRateId: '00000000-0000-4000-8000-000000000002',
        version: 2,
        rateKoboPerKwh: 20_000,
        startDate: '2026-06-01',
        endDate: '2026-06-15',
        days: 15,
        sourceUrl: 'https://nerc.gov.ng/order-2026-q2',
      },
      {
        tariffRateId: '00000000-0000-4000-8000-000000000003',
        version: 3,
        rateKoboPerKwh: 25_000,
        startDate: '2026-06-16',
        endDate: '2026-06-30',
        days: 15,
        sourceUrl: 'https://nerc.gov.ng/order-2026-midyear',
      },
    ]);
    expect(res.message).toContain('Mid-period tariff change applied');

    // 100 kWh across this period -> 2,250,000 kobo (₦22,500)
    expect(calculateExpectedTariffChargeKobo(100, res)).toEqual({
      chargeKobo: 2_250_000,
      reason: null,
    });
  });

  it('reports an expired tariff clearly without falling back to an earlier unverified placeholder', () => {
    const rates: TariffVersionRecord[] = [
      {
        id: '00000000-0000-4000-8000-000000000001',
        version: 1,
        rateKoboPerKwh: null,
        effectiveFrom: '2026-01-01',
        effectiveTo: null,
        sourceUrl: null,
        verificationStatus: 'unverified',
      },
      {
        id: '00000000-0000-4000-8000-000000000002',
        version: 2,
        rateKoboPerKwh: 20_950,
        effectiveFrom: '2026-02-01',
        effectiveTo: '2026-05-31',
        sourceUrl: 'https://nerc.gov.ng/order-feb-may',
        verificationStatus: 'verified',
      },
    ];

    const res = resolveTariffForPeriod({
      rates,
      periodStart: '2026-06-01',
      periodEnd: '2026-06-30',
      contextLabel: CONTEXT,
    });

    expect(res.status).toBe('expired');
    expect(res.weightedRateKoboPerKwh).toBeNull();
    expect(res.message).toContain('Expired tariff');
    expect(res.message).toContain('2026-05-31');
  });

  it('reports a missing tariff clearly when no rate exists or period predates all versions', () => {
    const emptyRes = resolveTariffForPeriod({
      rates: [],
      periodStart: '2026-06-01',
      periodEnd: '2026-06-30',
      contextLabel: CONTEXT,
    });
    expect(emptyRes.status).toBe('missing');
    expect(emptyRes.weightedRateKoboPerKwh).toBeNull();
    expect(emptyRes.message).toContain('Missing tariff');

    const predateRes = resolveTariffForPeriod({
      rates: [
        {
          id: '00000000-0000-4000-8000-000000000002',
          version: 1,
          rateKoboPerKwh: 20_950,
          effectiveFrom: '2026-03-01',
          effectiveTo: null,
          sourceUrl: 'https://nerc.gov.ng/order',
          verificationStatus: 'verified',
        },
      ],
      periodStart: '2026-02-01',
      periodEnd: '2026-02-28',
      contextLabel: CONTEXT,
    });
    expect(predateRes.status).toBe('missing');
    expect(predateRes.message).toContain('Missing tariff');
  });

  it('reports an unverified placeholder clearly with null rate', () => {
    const res = resolveTariffForPeriod({
      rates: [
        {
          id: '00000000-0000-4000-8000-000000000001',
          version: 1,
          rateKoboPerKwh: null,
          effectiveFrom: '2026-01-01',
          effectiveTo: null,
          sourceUrl: null,
          verificationStatus: 'unverified',
        },
      ],
      periodStart: '2026-06-01',
      periodEnd: '2026-06-30',
      contextLabel: CONTEXT,
    });

    expect(res.status).toBe('unverified');
    expect(res.weightedRateKoboPerKwh).toBeNull();
    expect(res.message).toContain('Unverified tariff');
  });
});

describe('Effective unit cost and monthly journal summaries', () => {
  it('computes effective cost per kWh only when kWh is known, otherwise returns unavailable with reason', () => {
    expect(evaluateEntryEffectiveUnitCost({ amountKobo: 2_095_000, kwh: null })).toEqual({
      state: 'unavailable',
      numericValue: null,
      unavailableReason: 'kWh not entered on this transaction',
    });

    expect(evaluateEntryEffectiveUnitCost({ amountKobo: 2_095_000, kwh: 100 })).toEqual({
      state: 'measured',
      numericValue: 20_950,
    });
  });

  it('marks monthly effective grid unit cost unavailable if any bill/token in that month lacks kWh', () => {
    const partialMonth = buildMonthlyJournalSummaries({
      gridEntries: [
        {
          id: '1',
          transactionType: 'token',
          amountKobo: 2_000_000,
          kwh: 100,
          periodStart: '2026-06-02',
          periodEnd: '2026-06-10',
        },
        {
          id: '2',
          transactionType: 'token',
          amountKobo: 1_500_000,
          kwh: null,
          periodStart: '2026-06-18',
          periodEnd: '2026-06-28',
        },
      ],
      generatorEntries: [
        {
          id: 'g1',
          expenseDate: '2026-06-12',
          fuelType: 'diesel',
          litres: 50,
          amountKobo: 6_750_000,
          runtimeHours: 25,
        },
      ],
    });

    expect(partialMonth).toHaveLength(1);
    const june = partialMonth[0]!;
    expect(june.gridSpendKobo.numericValue).toBe(3_500_000);
    expect(june.effectiveGridCostKoboPerKwh.state).toBe('unavailable');
    expect(june.effectiveGridCostKoboPerKwh.unavailableReason).toContain('kWh missing on 1 of 2');
    expect(june.generatorCostKoboPerHour).toEqual({
      state: 'measured',
      numericValue: 270_000,
    });
    expect(june.combinedSpendKobo.numericValue).toBe(10_250_000);
  });
});
