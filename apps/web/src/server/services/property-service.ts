import { CreatePropertyInputSchema, UpdatePropertyInputSchema } from '@enerwise/contracts';
import { asc, eq } from 'drizzle-orm';
import { requireOrganisationAccess, roleAllowsAccess } from '../access/permissions';
import type { AuthenticatedActor } from '../auth/sessions';
import type { AppDatabase } from '../db/client';
import { memberships, properties } from '../db/schema';
import { ForbiddenError, NotFoundError, ValidationError } from '../errors';
import { and } from 'drizzle-orm';

export type PropertyRecord = typeof properties.$inferSelect;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requirePropertyAccess(
  db: AppDatabase,
  actor: AuthenticatedActor,
  propertyId: string,
  level: 'read' | 'write'
): Promise<PropertyRecord> {
  if (!UUID_RE.test(propertyId)) {
    throw new NotFoundError('Property not found');
  }

  const rows = await db
    .select({
      property: properties,
      role: memberships.role,
    })
    .from(properties)
    .innerJoin(
      memberships,
      and(
        eq(memberships.organisationId, properties.organisationId),
        eq(memberships.userId, actor.userId)
      )
    )
    .where(eq(properties.id, propertyId))
    .limit(1);

  const match = rows[0];
  if (!match) {
    throw new NotFoundError('Property not found');
  }

  if (!roleAllowsAccess(match.role, level)) {
    throw new ForbiddenError('Insufficient role permissions for this property');
  }

  return match.property;
}

export async function listPropertiesForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  organisationId: string
): Promise<PropertyRecord[]> {
  await requireOrganisationAccess(db, actor, organisationId, 'read');

  return db
    .select()
    .from(properties)
    .where(eq(properties.organisationId, organisationId))
    .orderBy(asc(properties.createdAt));
}

export async function createPropertyForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  organisationId: string,
  rawInput: unknown
): Promise<PropertyRecord> {
  await requireOrganisationAccess(db, actor, organisationId, 'write');

  const parsed = CreatePropertyInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid property details');
  }

  const [created] = await db
    .insert(properties)
    .values({
      organisationId,
      name: parsed.data.name,
      propertyType: parsed.data.propertyType,
      coarseLocation: parsed.data.coarseLocation,
      timezone: parsed.data.timezone,
      operatingHours: parsed.data.operatingHours,
      gridAvailability: parsed.data.gridAvailability,
      roofNotes: parsed.data.roofNotes ?? null,
    })
    .returning();

  if (!created) {
    throw new Error('Failed to create property');
  }

  return created;
}

export async function getPropertyForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  propertyId: string
): Promise<PropertyRecord> {
  return requirePropertyAccess(db, actor, propertyId, 'read');
}

export async function updatePropertyForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  propertyId: string,
  rawInput: unknown
): Promise<PropertyRecord> {
  await requirePropertyAccess(db, actor, propertyId, 'write');

  const parsed = UpdatePropertyInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid property update');
  }

  const [updated] = await db
    .update(properties)
    .set({
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.propertyType !== undefined ? { propertyType: parsed.data.propertyType } : {}),
      ...(parsed.data.coarseLocation !== undefined
        ? { coarseLocation: parsed.data.coarseLocation }
        : {}),
      ...(parsed.data.timezone !== undefined ? { timezone: parsed.data.timezone } : {}),
      ...(parsed.data.operatingHours !== undefined
        ? { operatingHours: parsed.data.operatingHours }
        : {}),
      ...(parsed.data.gridAvailability !== undefined
        ? { gridAvailability: parsed.data.gridAvailability }
        : {}),
      ...(parsed.data.roofNotes !== undefined ? { roofNotes: parsed.data.roofNotes } : {}),
    })
    .where(eq(properties.id, propertyId))
    .returning();

  if (!updated) {
    throw new Error('Failed to update property');
  }

  return updated;
}

export async function deletePropertyForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  propertyId: string
): Promise<{ deletedId: string }> {
  await requirePropertyAccess(db, actor, propertyId, 'write');

  await db.delete(properties).where(eq(properties.id, propertyId));
  return { deletedId: propertyId };
}
