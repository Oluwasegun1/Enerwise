import { CUSTOMER_CLASSES, STRICT_TARIFF_BANDS } from '@enerwise/contracts';
import { eq, inArray } from 'drizzle-orm';
import type { AppDatabase } from './client';
import { discos, tariffRates, users } from './schema';

export interface SeedDiscoDefinition {
  readonly code: string;
  readonly name: string;
  readonly shortName: string;
  readonly statesServed: string[];
}

export const NIGERIAN_DISCOS: readonly SeedDiscoDefinition[] = [
  {
    code: 'ikeja-electric',
    name: 'Ikeja Electric',
    shortName: 'IE',
    statesServed: ['Lagos (North)'],
  },
  {
    code: 'eko-electric',
    name: 'Eko Electricity Distribution Company',
    shortName: 'EKEDC',
    statesServed: ['Lagos (South)'],
  },
  {
    code: 'abuja-electric',
    name: 'Abuja Electricity Distribution Company',
    shortName: 'AEDC',
    statesServed: ['FCT', 'Kogi', 'Nasarawa', 'Niger'],
  },
  {
    code: 'ibadan-electric',
    name: 'Ibadan Electricity Distribution Company',
    shortName: 'IBEDC',
    statesServed: ['Oyo', 'Ogun', 'Osun', 'Kwara'],
  },
  {
    code: 'benin-electric',
    name: 'Benin Electricity Distribution Company',
    shortName: 'BEDC',
    statesServed: ['Edo', 'Delta', 'Ondo', 'Ekiti'],
  },
  {
    code: 'enugu-electric',
    name: 'Enugu Electricity Distribution Company',
    shortName: 'EEDC',
    statesServed: ['Enugu', 'Anambra', 'Imo', 'Abia', 'Ebonyi'],
  },
  {
    code: 'port-harcourt-electric',
    name: 'Port Harcourt Electricity Distribution Company',
    shortName: 'PHED',
    statesServed: ['Rivers', 'Bayelsa', 'Cross River', 'Akwa Ibom'],
  },
  {
    code: 'kano-electric',
    name: 'Kano Electricity Distribution Company',
    shortName: 'KEDCO',
    statesServed: ['Kano', 'Katsina', 'Jigawa'],
  },
  {
    code: 'kaduna-electric',
    name: 'Kaduna Electricity Distribution Company',
    shortName: 'KAEDCO',
    statesServed: ['Kaduna', 'Sokoto', 'Kebbi', 'Zamfara'],
  },
  {
    code: 'jos-electric',
    name: 'Jos Electricity Distribution Company',
    shortName: 'JED',
    statesServed: ['Plateau', 'Bauchi', 'Benue', 'Gombe'],
  },
  {
    code: 'yola-electric',
    name: 'Yola Electricity Distribution Company',
    shortName: 'YEDC',
    statesServed: ['Adamawa', 'Borno', 'Taraba', 'Yobe'],
  },
];

/**
 * Idempotently seeds Nigerian DisCos and unverified placeholder tariff rows.
 * Never invents tariff numbers (`rateKoboPerKwh` is null on all unverified placeholders)
 * and never overwrites existing tariff_rates rows.
 */
export async function seedDiscosAndPlaceholderTariffs(
  db: AppDatabase,
  options?: { placeholderEffectiveFrom?: string; adminEmails?: readonly string[] }
): Promise<{ discosCount: number; insertedPlaceholders: number }> {
  const effectiveFrom = options?.placeholderEffectiveFrom ?? '2026-01-01';

  for (const def of NIGERIAN_DISCOS) {
    await db
      .insert(discos)
      .values({
        code: def.code,
        name: def.name,
        shortName: def.shortName,
        statesServed: def.statesServed,
      })
      .onConflictDoNothing({ target: discos.code });
  }

  const allDiscos = await db.select().from(discos);
  const existingTariffs = await db
    .select({
      discoId: tariffRates.discoId,
      band: tariffRates.band,
      customerClass: tariffRates.customerClass,
    })
    .from(tariffRates);

  const existingKeys = new Set(
    existingTariffs.map((r) => `${r.discoId}:${r.band}:${r.customerClass}`)
  );

  const toInsert: (typeof tariffRates.$inferInsert)[] = [];
  for (const disco of allDiscos) {
    for (const band of STRICT_TARIFF_BANDS) {
      for (const customerClass of CUSTOMER_CLASSES) {
        const key = `${disco.id}:${band}:${customerClass}`;
        if (!existingKeys.has(key)) {
          toInsert.push({
            discoId: disco.id,
            band,
            customerClass,
            rateKoboPerKwh: null,
            currency: 'NGN',
            effectiveFrom,
            effectiveTo: null,
            sourceUrl: null,
            verificationStatus: 'unverified',
            lastReviewed: null,
            version: 1,
            createdByUserId: null,
          });
        }
      }
    }
  }

  if (toInsert.length > 0) {
    await db.insert(tariffRates).values(toInsert).onConflictDoNothing();
  }

  const adminEmails =
    options?.adminEmails ??
    (process.env.PLATFORM_ADMIN_EMAILS ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  if (adminEmails.length > 0) {
    await db
      .update(users)
      .set({ isPlatformAdmin: true })
      .where(inArray(users.email, [...adminEmails]));
  }

  return {
    discosCount: allDiscos.length,
    insertedPlaceholders: toInsert.length,
  };
}

export async function findDiscoByCode(db: AppDatabase, code: string) {
  const [row] = await db.select().from(discos).where(eq(discos.code, code)).limit(1);
  return row ?? null;
}
