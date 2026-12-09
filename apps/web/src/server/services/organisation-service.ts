import {
  CreateOrganisationInputSchema,
  type MembershipRole,
  UpdateOrganisationInputSchema,
} from '@enerwise/contracts';
import { asc, eq } from 'drizzle-orm';
import { requireOrganisationAccess } from '../access/permissions';
import type { AuthenticatedActor } from '../auth/sessions';
import type { AppDatabase } from '../db/client';
import { memberships, organisations } from '../db/schema';
import { ValidationError } from '../errors';

export interface OrganisationWithRole {
  readonly id: string;
  readonly name: string;
  readonly type: (typeof organisations.$inferSelect)['type'];
  readonly role: MembershipRole;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export async function listUserOrganisations(
  db: AppDatabase,
  actor: AuthenticatedActor
): Promise<OrganisationWithRole[]> {
  const rows = await db
    .select({
      organisation: organisations,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(organisations, eq(memberships.organisationId, organisations.id))
    .where(eq(memberships.userId, actor.userId))
    .orderBy(asc(organisations.createdAt));

  return rows.map((r) => ({
    id: r.organisation.id,
    name: r.organisation.name,
    type: r.organisation.type,
    role: r.role,
    createdAt: r.organisation.createdAt,
    updatedAt: r.organisation.updatedAt,
  }));
}

export async function createOrganisation(
  db: AppDatabase,
  actor: AuthenticatedActor,
  rawInput: unknown
): Promise<OrganisationWithRole> {
  const parsed = CreateOrganisationInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid organisation details');
  }

  return db.transaction(async (tx) => {
    const [org] = await tx
      .insert(organisations)
      .values({
        name: parsed.data.name,
        type: parsed.data.type,
      })
      .returning();

    if (!org) {
      throw new Error('Failed to create organisation');
    }

    await tx.insert(memberships).values({
      userId: actor.userId,
      organisationId: org.id,
      role: 'owner',
    });

    return {
      id: org.id,
      name: org.name,
      type: org.type,
      role: 'owner' as const,
      createdAt: org.createdAt,
      updatedAt: org.updatedAt,
    };
  });
}

export async function getOrganisationForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  organisationId: string
): Promise<OrganisationWithRole> {
  const { organisation, membership } = await requireOrganisationAccess(
    db,
    actor,
    organisationId,
    'read'
  );

  return {
    id: organisation.id,
    name: organisation.name,
    type: organisation.type,
    role: membership.role,
    createdAt: organisation.createdAt,
    updatedAt: organisation.updatedAt,
  };
}

export async function updateOrganisationForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  organisationId: string,
  rawInput: unknown
): Promise<OrganisationWithRole> {
  const { membership } = await requireOrganisationAccess(db, actor, organisationId, 'write');

  const parsed = UpdateOrganisationInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid organisation update');
  }

  const [updated] = await db
    .update(organisations)
    .set({
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.type !== undefined ? { type: parsed.data.type } : {}),
    })
    .where(eq(organisations.id, organisationId))
    .returning();

  if (!updated) {
    throw new Error('Failed to update organisation');
  }

  return {
    id: updated.id,
    name: updated.name,
    type: updated.type,
    role: membership.role,
    createdAt: updated.createdAt,
    updatedAt: updated.updatedAt,
  };
}
