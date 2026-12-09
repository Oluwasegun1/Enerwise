import { UpsertEnergyProfileInputSchema } from '@enerwise/contracts';
import { eq } from 'drizzle-orm';
import type { AuthenticatedActor } from '../auth/sessions';
import type { AppDatabase } from '../db/client';
import { discos, properties, propertyEnergyProfiles } from '../db/schema';
import { NotFoundError, ValidationError } from '../errors';
import type { TariffPeriodResolution } from '../tariffs/resolver';
import { getPropertyForActor, updatePropertyForActor } from './property-service';
import { lagosCalendarDate, resolveSlotTariffForPeriod, type DiscoRecord } from './tariff-service';

export type EnergyProfileRecord = typeof propertyEnergyProfiles.$inferSelect;

export interface EnergyProfileWithTariffStatus {
  readonly profile: EnergyProfileRecord | null;
  readonly disco: DiscoRecord | null;
  readonly currentTariffStatus: TariffPeriodResolution | null;
  readonly referenceDate: string;
}

export async function getEnergyProfileForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  propertyId: string,
  options?: { referenceDate?: string }
): Promise<EnergyProfileWithTariffStatus> {
  const property = await getPropertyForActor(db, actor, propertyId);
  const referenceDate = options?.referenceDate ?? lagosCalendarDate();

  const rows = await db
    .select({
      profile: propertyEnergyProfiles,
      disco: discos,
    })
    .from(propertyEnergyProfiles)
    .innerJoin(discos, eq(propertyEnergyProfiles.discoId, discos.id))
    .where(eq(propertyEnergyProfiles.propertyId, property.id))
    .limit(1);

  const match = rows[0];
  if (!match) {
    return {
      profile: null,
      disco: null,
      currentTariffStatus: null,
      referenceDate,
    };
  }

  const currentTariffStatus = await resolveSlotTariffForPeriod(db, {
    discoId: match.profile.discoId,
    band: match.profile.band,
    customerClass: match.profile.customerClass,
    periodStart: referenceDate,
    periodEnd: referenceDate,
  });

  return {
    profile: match.profile,
    disco: match.disco,
    currentTariffStatus,
    referenceDate,
  };
}

export async function upsertEnergyProfileForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  propertyId: string,
  rawInput: unknown,
  options?: { referenceDate?: string }
): Promise<EnergyProfileWithTariffStatus> {
  // Verify caller has write permission on the property
  const existingProperty = await getPropertyForActor(db, actor, propertyId);
  // Enforce write permission explicitly via property update check or org access
  await updatePropertyForActor(db, actor, propertyId, {
    timezone: existingProperty.timezone,
  });

  const parsed = UpsertEnergyProfileInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid energy profile input');
  }

  const [disco] = await db.select().from(discos).where(eq(discos.id, parsed.data.discoId)).limit(1);

  if (!disco) {
    throw new NotFoundError('Distribution company not found');
  }

  const [saved] = await db
    .insert(propertyEnergyProfiles)
    .values({
      propertyId: existingProperty.id,
      discoId: parsed.data.discoId,
      band: parsed.data.band,
      customerClass: parsed.data.customerClass,
      meterType: parsed.data.meterType,
      billingFrequency: parsed.data.billingFrequency,
      averageSupplyHoursPerDay: parsed.data.averageSupplyHoursPerDay,
      generatorUse: parsed.data.generatorUse,
    })
    .onConflictDoUpdate({
      target: propertyEnergyProfiles.propertyId,
      set: {
        discoId: parsed.data.discoId,
        band: parsed.data.band,
        customerClass: parsed.data.customerClass,
        meterType: parsed.data.meterType,
        billingFrequency: parsed.data.billingFrequency,
        averageSupplyHoursPerDay: parsed.data.averageSupplyHoursPerDay,
        generatorUse: parsed.data.generatorUse,
      },
    })
    .returning();

  if (!saved) {
    throw new Error('Failed to save energy profile');
  }

  await db
    .update(properties)
    .set({
      gridAvailability: {
        ...existingProperty.gridAvailability,
        disco: disco.name,
        tariffBand: parsed.data.band,
        averageHoursPerDay: parsed.data.averageSupplyHoursPerDay,
      },
    })
    .where(eq(properties.id, existingProperty.id));

  const referenceDate = options?.referenceDate ?? lagosCalendarDate();
  const currentTariffStatus = await resolveSlotTariffForPeriod(db, {
    discoId: saved.discoId,
    band: saved.band,
    customerClass: saved.customerClass,
    periodStart: referenceDate,
    periodEnd: referenceDate,
  });

  return {
    profile: saved,
    disco,
    currentTariffStatus,
    referenceDate,
  };
}
