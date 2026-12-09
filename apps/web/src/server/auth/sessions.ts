import { and, eq, isNull } from 'drizzle-orm';
import type { AppDatabase } from '../db/client';
import { sessions, users } from '../db/schema';

export const DEFAULT_SESSION_IDLE_DAYS = 7;
export const DEFAULT_SESSION_ABSOLUTE_DAYS = 30;

export const SESSION_POLICY_ASSUMPTIONS = {
  idleTimeoutDays: DEFAULT_SESSION_IDLE_DAYS,
  absoluteTimeoutDays: DEFAULT_SESSION_ABSOLUTE_DAYS,
  note: 'Default session expiry policy assumption (7 days idle, 30 days absolute); enforced server-side against the sessions table on every authenticated request.',
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AuthenticatedActor {
  readonly userId: string;
  readonly sessionId: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly displayName: string;
  readonly isPlatformAdmin: boolean;
}

export async function createDbSession(
  db: AppDatabase,
  userId: string,
  options?: { now?: Date; userAgent?: string | null }
): Promise<{ sessionId: string; idleExpiresAt: Date; absoluteExpiresAt: Date }> {
  const now = options?.now ?? new Date();
  const idleExpiresAt = new Date(now.getTime() + DEFAULT_SESSION_IDLE_DAYS * DAY_MS);
  const absoluteExpiresAt = new Date(now.getTime() + DEFAULT_SESSION_ABSOLUTE_DAYS * DAY_MS);

  const [created] = await db
    .insert(sessions)
    .values({
      userId,
      lastActiveAt: now,
      idleExpiresAt,
      absoluteExpiresAt,
      userAgent: options?.userAgent ?? null,
    })
    .returning({
      sessionId: sessions.id,
      idleExpiresAt: sessions.idleExpiresAt,
      absoluteExpiresAt: sessions.absoluteExpiresAt,
    });

  if (!created) {
    throw new Error('Failed to create database session');
  }
  return created;
}

/**
 * Validates that a session exists in Postgres, has not been revoked, and has passed
 * neither its idle nor absolute expiry. Slides idle expiry forward on valid activity.
 */
export async function validateAndTouchSession(
  db: AppDatabase,
  sessionId: string,
  now: Date = new Date()
): Promise<AuthenticatedActor | null> {
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(sessionId)) {
    return null;
  }

  const rows = await db
    .select({
      sessionId: sessions.id,
      idleExpiresAt: sessions.idleExpiresAt,
      absoluteExpiresAt: sessions.absoluteExpiresAt,
      revokedAt: sessions.revokedAt,
      userId: users.id,
      email: users.email,
      phone: users.phone,
      displayName: users.displayName,
      isPlatformAdmin: users.isPlatformAdmin,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return null;
  }

  if (
    now.getTime() >= row.idleExpiresAt.getTime() ||
    now.getTime() >= row.absoluteExpiresAt.getTime()
  ) {
    return null;
  }

  const nextIdle = new Date(
    Math.min(row.absoluteExpiresAt.getTime(), now.getTime() + DEFAULT_SESSION_IDLE_DAYS * DAY_MS)
  );

  await db
    .update(sessions)
    .set({
      lastActiveAt: now,
      idleExpiresAt: nextIdle,
    })
    .where(eq(sessions.id, row.sessionId));

  return {
    userId: row.userId,
    sessionId: row.sessionId,
    email: row.email,
    phone: row.phone,
    displayName: row.displayName,
    isPlatformAdmin: row.isPlatformAdmin,
  };
}

export async function revokeSession(
  db: AppDatabase,
  sessionId: string,
  now: Date = new Date()
): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: now })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
}

export async function revokeAllUserSessions(
  db: AppDatabase,
  userId: string,
  now: Date = new Date()
): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: now })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}
