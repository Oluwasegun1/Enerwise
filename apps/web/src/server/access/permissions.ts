import type { MembershipRole } from '@enerwise/contracts';
import { and, eq } from 'drizzle-orm';
import type { AuthenticatedActor } from '../auth/sessions';
import type { AppDatabase } from '../db/client';
import { memberships, organisations } from '../db/schema';
import { ForbiddenError, NotFoundError } from '../errors';

export type AccessLevel = 'read' | 'write';

const WRITE_ROLES: ReadonlySet<MembershipRole> = new Set<MembershipRole>([
  'owner',
  'administrator',
]);

const READ_ROLES: ReadonlySet<MembershipRole> = new Set<MembershipRole>([
  'owner',
  'administrator',
  'member',
  'installer',
  'reviewer',
  'support',
]);

export function roleAllowsAccess(role: MembershipRole, level: AccessLevel): boolean {
  if (level === 'write') {
    return WRITE_ROLES.has(role);
  }
  return READ_ROLES.has(role);
}

export function requirePlatformAdmin(actor: AuthenticatedActor): void {
  if (!actor.isPlatformAdmin) {
    throw new ForbiddenError(
      'Platform administrator privileges are required to manage DisCo tariff rates'
    );
  }
}

/**
 * Enforces organisation membership and role on the server.
 * Non-members receive NotFoundError (404) so another tenant's resource existence is never leaked.
 * Members lacking write permission receive ForbiddenError (403).
 */
export async function requireOrganisationAccess(
  db: AppDatabase,
  actor: AuthenticatedActor,
  organisationId: string,
  level: AccessLevel
): Promise<{
  organisation: typeof organisations.$inferSelect;
  membership: typeof memberships.$inferSelect;
}> {
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(organisationId)) {
    throw new NotFoundError('Organisation not found');
  }

  const rows = await db
    .select({
      organisation: organisations,
      membership: memberships,
    })
    .from(memberships)
    .innerJoin(organisations, eq(memberships.organisationId, organisations.id))
    .where(
      and(eq(memberships.userId, actor.userId), eq(memberships.organisationId, organisationId))
    )
    .limit(1);

  const match = rows[0];
  if (!match) {
    throw new NotFoundError('Organisation not found');
  }

  if (!roleAllowsAccess(match.membership.role, level)) {
    throw new ForbiddenError('Insufficient role permissions for this organisation');
  }

  return match;
}
