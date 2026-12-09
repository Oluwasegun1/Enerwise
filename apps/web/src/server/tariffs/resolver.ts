import type { TariffVerificationStatus } from '@enerwise/contracts';
import type { TariffPeriodResolutionSnapshot, TariffSliceSnapshot } from '../db/schema';

export interface TariffVersionRecord {
  readonly id: string;
  readonly version: number;
  readonly rateKoboPerKwh: number | null;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly sourceUrl: string | null;
  readonly verificationStatus: TariffVerificationStatus;
}

export interface TariffPeriodResolution extends TariffPeriodResolutionSnapshot {
  readonly primarySnapshotId: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseUtcDate(isoDate: string): number {
  const parts = isoDate.split('-').map(Number);
  const y = parts[0];
  const m = parts[1];
  const d = parts[2];
  if (!y || !m || !d) {
    throw new RangeError(`Invalid YYYY-MM-DD date: ${isoDate}`);
  }
  return Date.UTC(y, m - 1, d);
}

function formatUtcDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Pure day-by-day tariff resolver across an inclusive billing period [periodStart, periodEnd].
 * - Never invents a rate.
 * - Distinguishes verified (single or mid-period pro-rata split), unverified placeholder,
 *   expired tariff, and missing tariff.
 * - Expects rates for a single (disco, band, customerClass) slot; version precedence is
 *   highest `version` whose `effectiveFrom <= day` (tie-broken by latest `effectiveFrom`).
 */
export function resolveTariffForPeriod(params: {
  rates: readonly TariffVersionRecord[];
  periodStart: string;
  periodEnd: string;
  contextLabel: string;
}): TariffPeriodResolution {
  const { rates, periodStart, periodEnd, contextLabel } = params;
  const startMs = parseUtcDate(periodStart);
  const endMs = parseUtcDate(periodEnd);
  if (endMs < startMs) {
    throw new RangeError('periodEnd cannot be earlier than periodStart');
  }

  const totalDays = Math.round((endMs - startMs) / DAY_MS) + 1;

  if (rates.length === 0) {
    return {
      status: 'missing',
      message: `Missing tariff: no tariff is configured for ${contextLabel}.`,
      totalDays,
      weightedRateKoboPerKwh: null,
      primarySnapshotId: null,
      slices: [],
    };
  }

  // Newest version first so newer tariff orders supersede earlier open-ended rows cleanly
  const sorted = [...rates].sort((a, b) => {
    if (b.version !== a.version) return b.version - a.version;
    return b.effectiveFrom.localeCompare(a.effectiveFrom);
  });

  const earliestEffectiveFrom = sorted.reduce(
    (min, r) => (r.effectiveFrom < min ? r.effectiveFrom : min),
    sorted[0]!.effectiveFrom
  );

  const mutableSlices: {
    tariffRateId: string;
    version: number;
    rateKoboPerKwh: number;
    startDate: string;
    endDate: string;
    days: number;
    sourceUrl: string | null;
  }[] = [];

  for (let offset = 0; offset < totalDays; offset += 1) {
    const dayIso = formatUtcDate(startMs + offset * DAY_MS);
    const latestStarted = sorted.find((r) => r.effectiveFrom <= dayIso);

    if (!latestStarted) {
      return {
        status: 'missing',
        message: `Missing tariff: no tariff rate was effective on ${dayIso} for ${contextLabel} (earliest on file starts ${earliestEffectiveFrom}).`,
        totalDays,
        weightedRateKoboPerKwh: null,
        primarySnapshotId: null,
        slices: [],
      };
    }

    if (latestStarted.effectiveTo !== null && latestStarted.effectiveTo < dayIso) {
      return {
        status: 'expired',
        message: `Expired tariff: tariff v${latestStarted.version} for ${contextLabel} expired on ${latestStarted.effectiveTo}; enter a current verified rate.`,
        totalDays,
        weightedRateKoboPerKwh: null,
        primarySnapshotId: latestStarted.id,
        slices: [],
      };
    }

    if (
      latestStarted.verificationStatus === 'unverified' ||
      latestStarted.rateKoboPerKwh === null
    ) {
      return {
        status: 'unverified',
        message: `Unverified tariff: ${contextLabel} currently has an unverified placeholder with no confirmed rate.`,
        totalDays,
        weightedRateKoboPerKwh: null,
        primarySnapshotId: latestStarted.id,
        slices: [],
      };
    }

    const prev = mutableSlices[mutableSlices.length - 1];
    if (prev && prev.tariffRateId === latestStarted.id) {
      prev.endDate = dayIso;
      prev.days += 1;
    } else {
      mutableSlices.push({
        tariffRateId: latestStarted.id,
        version: latestStarted.version,
        rateKoboPerKwh: latestStarted.rateKoboPerKwh,
        startDate: dayIso,
        endDate: dayIso,
        days: 1,
        sourceUrl: latestStarted.sourceUrl,
      });
    }
  }

  let weightedNumerator = 0;
  for (const slice of mutableSlices) {
    weightedNumerator += slice.days * slice.rateKoboPerKwh;
  }
  const weightedRateKoboPerKwh = weightedNumerator / totalDays;
  const lastSlice = mutableSlices[mutableSlices.length - 1] ?? null;

  const slices: TariffSliceSnapshot[] = mutableSlices.map((s) => ({ ...s }));
  const rateNaira = (weightedRateKoboPerKwh / 100).toFixed(2);
  const message =
    slices.length === 1
      ? `Verified tariff v${slices[0]!.version} applied: ₦${rateNaira}/kWh for ${contextLabel}.`
      : `Mid-period tariff change applied across ${slices.length} verified versions (${slices
          .map((s) => `v${s.version}: ${s.days}d`)
          .join(' + ')}): time-weighted ₦${rateNaira}/kWh.`;

  return {
    status: 'verified',
    message,
    totalDays,
    weightedRateKoboPerKwh,
    primarySnapshotId: lastSlice?.tariffRateId ?? null,
    slices,
  };
}

/**
 * Evaluates expected tariff energy charge in integer kobo when both kWh and a verified tariff exist.
 */
export function calculateExpectedTariffChargeKobo(
  kwh: number | null | undefined,
  resolution: TariffPeriodResolutionSnapshot | null | undefined
): { chargeKobo: number | null; reason: string | null } {
  if (kwh === null || kwh === undefined || kwh <= 0) {
    return { chargeKobo: null, reason: 'kWh not entered' };
  }
  if (
    !resolution ||
    resolution.status !== 'verified' ||
    resolution.weightedRateKoboPerKwh === null
  ) {
    return {
      chargeKobo: null,
      reason: resolution?.message ?? 'No verified tariff available for billing period',
    };
  }
  return {
    chargeKobo: Math.round(kwh * resolution.weightedRateKoboPerKwh),
    reason: null,
  };
}
