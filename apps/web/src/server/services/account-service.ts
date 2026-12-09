import fs from 'node:fs/promises';
import path from 'node:path';
import { asc, eq, inArray } from 'drizzle-orm';
import { type AuthenticatedActor, SESSION_POLICY_ASSUMPTIONS } from '../auth/sessions';
import type { AppDatabase } from '../db/client';
import {
  authAttempts,
  authTokens,
  generatorExpenses,
  gridTransactions,
  memberships,
  organisations,
  properties,
  propertyEnergyProfiles,
  receiptFiles,
  sessions,
  tariffRates,
  users,
} from '../db/schema';
import { ConflictError, NotFoundError } from '../errors';
import { getReceiptStorageRoot } from './receipt-service';

export const USER_LINKED_EXPORT_TABLES = [
  'users',
  'sessions',
  'auth_tokens',
  'auth_attempts',
  'memberships',
  'receipt_files',
  'tariff_rates',
] as const;

export interface AccountDataExport {
  readonly exportedAt: string;
  readonly sessionPolicyAssumptions: typeof SESSION_POLICY_ASSUMPTIONS;
  readonly coveredUserTables: readonly string[];
  readonly user: {
    readonly id: string;
    readonly displayName: string;
    readonly email: string | null;
    readonly emailVerifiedAt: string | null;
    readonly phone: string | null;
    readonly phoneVerifiedAt: string | null;
    readonly isPlatformAdmin: boolean;
    readonly createdAt: string;
    readonly updatedAt: string;
  };
  readonly sessions: readonly {
    readonly id: string;
    readonly lastActiveAt: string;
    readonly idleExpiresAt: string;
    readonly absoluteExpiresAt: string;
    readonly revokedAt: string | null;
    readonly userAgent: string | null;
    readonly createdAt: string;
    readonly updatedAt: string;
  }[];
  readonly authTokens: readonly {
    readonly id: string;
    readonly purpose: string;
    readonly identifier: string;
    readonly expiresAt: string;
    readonly usedAt: string | null;
    readonly createdAt: string;
    readonly updatedAt: string;
  }[];
  readonly authAttempts: readonly {
    readonly id: string;
    readonly identifier: string;
    readonly succeeded: boolean;
    readonly createdAt: string;
  }[];
  readonly memberships: readonly {
    readonly id: string;
    readonly organisationId: string;
    readonly role: string;
    readonly createdAt: string;
    readonly updatedAt: string;
  }[];
  readonly uploadedReceipts: readonly {
    readonly id: string;
    readonly organisationId: string;
    readonly originalFilename: string;
    readonly mimeType: string;
    readonly sizeBytes: number;
    readonly sha256Hex: string;
    readonly createdAt: string;
  }[];
  readonly authoredTariffRateIds: readonly string[];
  readonly organisations: readonly {
    readonly id: string;
    readonly name: string;
    readonly type: string;
    readonly role: string;
    readonly createdAt: string;
    readonly updatedAt: string;
    readonly properties: readonly (typeof properties.$inferSelect & {
      readonly energyProfile: typeof propertyEnergyProfiles.$inferSelect | null;
      readonly gridTransactions: readonly (typeof gridTransactions.$inferSelect)[];
      readonly generatorExpenses: readonly (typeof generatorExpenses.$inferSelect)[];
    })[];
  }[];
}

export async function exportAccountDataForActor(
  db: AppDatabase,
  actor: AuthenticatedActor
): Promise<AccountDataExport> {
  const [userRow] = await db.select().from(users).where(eq(users.id, actor.userId)).limit(1);

  if (!userRow) {
    throw new NotFoundError('Account not found');
  }

  const [
    sessionRows,
    tokenRows,
    attemptRows,
    membershipRows,
    uploadedReceiptRows,
    authoredTariffRows,
  ] = await Promise.all([
    db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, actor.userId))
      .orderBy(asc(sessions.createdAt)),
    db
      .select()
      .from(authTokens)
      .where(eq(authTokens.userId, actor.userId))
      .orderBy(asc(authTokens.createdAt)),
    db
      .select()
      .from(authAttempts)
      .where(eq(authAttempts.userId, actor.userId))
      .orderBy(asc(authAttempts.createdAt)),
    db
      .select()
      .from(memberships)
      .where(eq(memberships.userId, actor.userId))
      .orderBy(asc(memberships.createdAt)),
    db
      .select()
      .from(receiptFiles)
      .where(eq(receiptFiles.uploadedByUserId, actor.userId))
      .orderBy(asc(receiptFiles.createdAt)),
    db
      .select({ id: tariffRates.id })
      .from(tariffRates)
      .where(eq(tariffRates.createdByUserId, actor.userId)),
  ]);

  const orgIds = membershipRows.map((m) => m.organisationId);
  const orgRows =
    orgIds.length > 0
      ? await db
          .select()
          .from(organisations)
          .where(inArray(organisations.id, orgIds))
          .orderBy(asc(organisations.createdAt))
      : [];

  const propertyRows =
    orgIds.length > 0
      ? await db
          .select()
          .from(properties)
          .where(inArray(properties.organisationId, orgIds))
          .orderBy(asc(properties.createdAt))
      : [];

  const propIds = propertyRows.map((p) => p.id);
  const [energyProfileRows, gridTxRows, genExpRows] =
    propIds.length > 0
      ? await Promise.all([
          db
            .select()
            .from(propertyEnergyProfiles)
            .where(inArray(propertyEnergyProfiles.propertyId, propIds)),
          db
            .select()
            .from(gridTransactions)
            .where(inArray(gridTransactions.propertyId, propIds))
            .orderBy(asc(gridTransactions.periodStart)),
          db
            .select()
            .from(generatorExpenses)
            .where(inArray(generatorExpenses.propertyId, propIds))
            .orderBy(asc(generatorExpenses.expenseDate)),
        ])
      : [[], [], []];

  const profileByProp = new Map(energyProfileRows.map((ep) => [ep.propertyId, ep]));
  const roleByOrg = new Map(membershipRows.map((m) => [m.organisationId, m.role]));

  return {
    exportedAt: new Date().toISOString(),
    sessionPolicyAssumptions: SESSION_POLICY_ASSUMPTIONS,
    coveredUserTables: USER_LINKED_EXPORT_TABLES,
    user: {
      id: userRow.id,
      displayName: userRow.displayName,
      email: userRow.email,
      emailVerifiedAt: userRow.emailVerifiedAt?.toISOString() ?? null,
      phone: userRow.phone,
      phoneVerifiedAt: userRow.phoneVerifiedAt?.toISOString() ?? null,
      isPlatformAdmin: userRow.isPlatformAdmin,
      createdAt: userRow.createdAt.toISOString(),
      updatedAt: userRow.updatedAt.toISOString(),
    },
    sessions: sessionRows.map((s) => ({
      id: s.id,
      lastActiveAt: s.lastActiveAt.toISOString(),
      idleExpiresAt: s.idleExpiresAt.toISOString(),
      absoluteExpiresAt: s.absoluteExpiresAt.toISOString(),
      revokedAt: s.revokedAt?.toISOString() ?? null,
      userAgent: s.userAgent,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
    authTokens: tokenRows.map((t) => ({
      id: t.id,
      purpose: t.purpose,
      identifier: t.identifier,
      expiresAt: t.expiresAt.toISOString(),
      usedAt: t.usedAt?.toISOString() ?? null,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    })),
    authAttempts: attemptRows.map((a) => ({
      id: a.id,
      identifier: a.identifier,
      succeeded: a.succeeded,
      createdAt: a.createdAt.toISOString(),
    })),
    memberships: membershipRows.map((m) => ({
      id: m.id,
      organisationId: m.organisationId,
      role: m.role,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    })),
    uploadedReceipts: uploadedReceiptRows.map((r) => ({
      id: r.id,
      organisationId: r.organisationId,
      originalFilename: r.originalFilename,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      sha256Hex: r.sha256Hex,
      createdAt: r.createdAt.toISOString(),
    })),
    authoredTariffRateIds: authoredTariffRows.map((r) => r.id),
    organisations: orgRows.map((o) => ({
      id: o.id,
      name: o.name,
      type: o.type,
      role: roleByOrg.get(o.id) ?? 'member',
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      properties: propertyRows
        .filter((p) => p.organisationId === o.id)
        .map((p) => ({
          ...p,
          energyProfile: profileByProp.get(p.id) ?? null,
          gridTransactions: gridTxRows.filter((g) => g.propertyId === p.id),
          generatorExpenses: genExpRows.filter((e) => e.propertyId === p.id),
        })),
    })),
  };
}

/**
 * Deletes a user's account and cascades personal data (sessions, tokens, attempts, memberships).
 * - Single-member organisations are deleted along with their properties, journal entries, and receipt files.
 * - Multi-member organisations where the user is the sole owner block deletion until ownership is transferred.
 */
export async function deleteAccountForActor(
  db: AppDatabase,
  actor: AuthenticatedActor
): Promise<{ deletedUserId: string; deletedOrganisationIds: string[] }> {
  let receiptKeysToRemove: string[] = [];

  const result = await db.transaction(async (tx) => {
    const userMemberships = await tx
      .select()
      .from(memberships)
      .where(eq(memberships.userId, actor.userId));

    const soleMemberOrgIds: string[] = [];

    for (const userMembership of userMemberships) {
      const orgMembers = await tx
        .select()
        .from(memberships)
        .where(eq(memberships.organisationId, userMembership.organisationId));

      if (orgMembers.length <= 1) {
        soleMemberOrgIds.push(userMembership.organisationId);
        continue;
      }

      if (userMembership.role === 'owner') {
        const otherOwners = orgMembers.filter(
          (m) => m.userId !== actor.userId && m.role === 'owner'
        );
        if (otherOwners.length === 0) {
          throw new ConflictError(
            'Transfer ownership of shared organisations with other members before deleting your account.'
          );
        }
      }
    }

    if (soleMemberOrgIds.length > 0) {
      const receiptsToClean = await tx
        .select({ storageKey: receiptFiles.storageKey })
        .from(receiptFiles)
        .where(inArray(receiptFiles.organisationId, soleMemberOrgIds));
      receiptKeysToRemove = receiptsToClean.map((r) => r.storageKey);

      await tx.delete(organisations).where(inArray(organisations.id, soleMemberOrgIds));
    }

    if (actor.email) {
      await tx.delete(authAttempts).where(eq(authAttempts.identifier, actor.email));
    }
    if (actor.phone) {
      await tx.delete(authAttempts).where(eq(authAttempts.identifier, actor.phone));
    }

    await tx.delete(users).where(eq(users.id, actor.userId));

    return {
      deletedUserId: actor.userId,
      deletedOrganisationIds: soleMemberOrgIds,
    };
  });

  const root = getReceiptStorageRoot();
  for (const key of receiptKeysToRemove) {
    await fs.unlink(path.join(root, key)).catch(() => undefined);
  }

  return result;
}
