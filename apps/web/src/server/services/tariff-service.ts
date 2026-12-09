import {
  CreateVerifiedTariffRateInputSchema,
  type CustomerClass,
  type StrictTariffBand,
} from '@enerwise/contracts';
import { and, asc, desc, eq, max } from 'drizzle-orm';
import { requirePlatformAdmin } from '../access/permissions';
import type { AuthenticatedActor } from '../auth/sessions';
import type { AppDatabase } from '../db/client';
import { discos, propertyEnergyProfiles, tariffRates } from '../db/schema';
import { NotFoundError, ValidationError } from '../errors';
import { resolveTariffForPeriod, type TariffPeriodResolution } from '../tariffs/resolver';

export type DiscoRecord = typeof discos.$inferSelect;
export type TariffRateRecord = typeof tariffRates.$inferSelect;

export interface TariffRateWithDisco extends TariffRateRecord {
  readonly discoName: string;
  readonly discoCode: string;
  readonly discoShortName: string;
}

/**
 * Formats a UTC instant into YYYY-MM-DD in Africa/Lagos (UTC+1).
 */
export function lagosCalendarDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  if (!y || !m || !d) {
    return now.toISOString().slice(0, 10);
  }
  return `${y}-${m}-${d}`;
}

export async function listDiscos(db: AppDatabase): Promise<DiscoRecord[]> {
  return db.select().from(discos).orderBy(asc(discos.name));
}

export async function listTariffRates(
  db: AppDatabase,
  filter?: {
    discoId?: string;
    band?: StrictTariffBand;
    customerClass?: CustomerClass;
  }
): Promise<TariffRateWithDisco[]> {
  const conditions = [];
  if (filter?.discoId) {
    conditions.push(eq(tariffRates.discoId, filter.discoId));
  }
  if (filter?.band) {
    conditions.push(eq(tariffRates.band, filter.band));
  }
  if (filter?.customerClass) {
    conditions.push(eq(tariffRates.customerClass, filter.customerClass));
  }

  const rows = await db
    .select({
      rate: tariffRates,
      discoName: discos.name,
      discoCode: discos.code,
      discoShortName: discos.shortName,
    })
    .from(tariffRates)
    .innerJoin(discos, eq(tariffRates.discoId, discos.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      asc(discos.name),
      asc(tariffRates.band),
      asc(tariffRates.customerClass),
      desc(tariffRates.version)
    );

  return rows.map((r) => ({
    ...r.rate,
    discoName: r.discoName,
    discoCode: r.discoCode,
    discoShortName: r.discoShortName,
  }));
}

/**
 * Appends a new immutable verified tariff rate version. Never updates or deletes prior versions.
 */
export async function appendVerifiedTariffRate(
  db: AppDatabase,
  actor: AuthenticatedActor,
  rawInput: unknown,
  options?: { now?: Date }
): Promise<TariffRateRecord> {
  requirePlatformAdmin(actor);

  const parsed = CreateVerifiedTariffRateInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid tariff rate input');
  }

  const now = options?.now ?? new Date();

  return db.transaction(async (tx) => {
    const [disco] = await tx
      .select()
      .from(discos)
      .where(eq(discos.id, parsed.data.discoId))
      .limit(1);

    if (!disco) {
      throw new NotFoundError('Distribution company not found');
    }

    const [maxRow] = await tx
      .select({ maxVersion: max(tariffRates.version) })
      .from(tariffRates)
      .where(
        and(
          eq(tariffRates.discoId, parsed.data.discoId),
          eq(tariffRates.band, parsed.data.band),
          eq(tariffRates.customerClass, parsed.data.customerClass)
        )
      );

    const nextVersion = (maxRow?.maxVersion ?? 0) + 1;

    const [created] = await tx
      .insert(tariffRates)
      .values({
        discoId: parsed.data.discoId,
        band: parsed.data.band,
        customerClass: parsed.data.customerClass,
        rateKoboPerKwh: parsed.data.rateKoboPerKwh,
        currency: 'NGN',
        effectiveFrom: parsed.data.effectiveFrom,
        effectiveTo: parsed.data.effectiveTo ?? null,
        sourceUrl: parsed.data.sourceUrl,
        verificationStatus: 'verified',
        lastReviewed: now,
        version: nextVersion,
        createdByUserId: actor.userId,
      })
      .returning();

    if (!created) {
      throw new Error('Failed to insert verified tariff version');
    }

    return created;
  });
}

export async function resolveSlotTariffForPeriod(
  db: AppDatabase,
  params: {
    discoId: string;
    band: StrictTariffBand;
    customerClass: CustomerClass;
    periodStart: string;
    periodEnd: string;
  }
): Promise<TariffPeriodResolution> {
  const [disco] = await db.select().from(discos).where(eq(discos.id, params.discoId)).limit(1);

  const discoLabel = disco?.name ?? 'Unknown DisCo';
  const contextLabel = `${discoLabel} Band ${params.band} (${params.customerClass})`;

  const slotRates = await db
    .select()
    .from(tariffRates)
    .where(
      and(
        eq(tariffRates.discoId, params.discoId),
        eq(tariffRates.band, params.band),
        eq(tariffRates.customerClass, params.customerClass)
      )
    );

  return resolveTariffForPeriod({
    rates: slotRates,
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    contextLabel,
  });
}

export async function resolvePropertyTariffForPeriod(
  db: AppDatabase,
  propertyId: string,
  periodStart: string,
  periodEnd: string
): Promise<TariffPeriodResolution> {
  const [profile] = await db
    .select()
    .from(propertyEnergyProfiles)
    .where(eq(propertyEnergyProfiles.propertyId, propertyId))
    .limit(1);

  if (!profile) {
    return {
      status: 'no_profile',
      message:
        'No energy profile configured on this property yet; save DisCo and tariff band to link tariff snapshots.',
      totalDays: 0,
      weightedRateKoboPerKwh: null,
      primarySnapshotId: null,
      slices: [],
    };
  }

  return resolveSlotTariffForPeriod(db, {
    discoId: profile.discoId,
    band: profile.band,
    customerClass: profile.customerClass,
    periodStart,
    periodEnd,
  });
}
