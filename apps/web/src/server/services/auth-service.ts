import {
  PasswordResetConfirmSchema,
  PasswordResetRequestSchema,
  SignInInputSchema,
  SignUpInputSchema,
} from '@enerwise/contracts';
import { and, count, eq, gte, isNull } from 'drizzle-orm';
import { normalizeEmail, normalizePhoneE164, parseIdentifier } from '../auth/identifiers';
import { hashPassword, verifyPassword } from '../auth/passwords';
import { getNotificationSenders } from '../auth/senders';
import { createDbSession, revokeAllUserSessions } from '../auth/sessions';
import { generateOpaqueToken, hashToken } from '../auth/tokens';
import type { AppDatabase } from '../db/client';
import { authAttempts, authTokens, users } from '../db/schema';
import { ConflictError, TooManyRequestsError, UnauthorizedError, ValidationError } from '../errors';

export const THROTTLE_MAX_FAILURES = 5;
export const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
export const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export interface PublicUserProfile {
  readonly id: string;
  readonly email: string | null;
  readonly emailVerifiedAt: Date | null;
  readonly phone: string | null;
  readonly phoneVerifiedAt: Date | null;
  readonly displayName: string;
  readonly isPlatformAdmin: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

function toPublicUser(row: typeof users.$inferSelect): PublicUserProfile {
  return {
    id: row.id,
    email: row.email,
    emailVerifiedAt: row.emailVerifiedAt,
    phone: row.phone,
    phoneVerifiedAt: row.phoneVerifiedAt,
    displayName: row.displayName,
    isPlatformAdmin: row.isPlatformAdmin,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function isConfiguredPlatformAdminEmail(email: string | null): boolean {
  if (!email) return false;
  const configured = (process.env.PLATFORM_ADMIN_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return configured.includes(email.toLowerCase());
}

export async function signUpUser(
  db: AppDatabase,
  rawInput: unknown,
  options?: { now?: Date }
): Promise<{ user: PublicUserProfile }> {
  const parsed = SignUpInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid sign-up input');
  }

  const now = options?.now ?? new Date();
  const normalizedEmail = parsed.data.email ? normalizeEmail(parsed.data.email) : null;
  const normalizedPhone = parsed.data.phone ? normalizePhoneE164(parsed.data.phone) : null;

  if (!normalizedEmail && !normalizedPhone) {
    throw new ValidationError('Provide at least an email address or a phone number');
  }

  if (normalizedEmail) {
    const existingEmail = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);
    if (existingEmail.length > 0) {
      throw new ConflictError('An account with this email address already exists');
    }
  }

  if (normalizedPhone) {
    const existingPhone = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.phone, normalizedPhone))
      .limit(1);
    if (existingPhone.length > 0) {
      throw new ConflictError('An account with this phone number already exists');
    }
  }

  const passwordHash = await hashPassword(parsed.data.password);

  const [created] = await db
    .insert(users)
    .values({
      displayName: parsed.data.displayName,
      email: normalizedEmail,
      phone: normalizedPhone,
      passwordHash,
      isPlatformAdmin: isConfiguredPlatformAdminEmail(normalizedEmail),
    })
    .returning();

  if (!created) {
    throw new Error('Failed to create user record');
  }

  const senders = getNotificationSenders();
  const verifyExpiresAt = new Date(now.getTime() + VERIFICATION_TOKEN_TTL_MS);

  if (normalizedEmail) {
    const { rawToken, tokenHash } = generateOpaqueToken();
    await db.insert(authTokens).values({
      userId: created.id,
      purpose: 'email_verification',
      identifier: normalizedEmail,
      tokenHash,
      expiresAt: verifyExpiresAt,
    });
    await senders.email.sendEmail({
      to: normalizedEmail,
      subject: 'Verify your Enerwise email address',
      text: `Welcome to Enerwise, ${created.displayName}. Your verification code is: ${rawToken}`,
      metadata: { purpose: 'email_verification', token: rawToken },
    });
  }

  if (normalizedPhone) {
    const { rawToken, tokenHash } = generateOpaqueToken(12);
    await db.insert(authTokens).values({
      userId: created.id,
      purpose: 'phone_verification',
      identifier: normalizedPhone,
      tokenHash,
      expiresAt: verifyExpiresAt,
    });
    await senders.sms.sendSms({
      to: normalizedPhone,
      text: `Enerwise verification token: ${rawToken}`,
      metadata: { purpose: 'phone_verification', token: rawToken },
    });
  }

  return { user: toPublicUser(created) };
}

export async function authenticateUserCredentials(
  db: AppDatabase,
  rawInput: unknown,
  options?: { now?: Date; userAgent?: string | null }
): Promise<{
  user: PublicUserProfile;
  sessionId: string;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
}> {
  const parsed = SignInInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid sign-in input');
  }

  const now = options?.now ?? new Date();
  const identifier = parseIdentifier(parsed.data.identifier);
  const windowStart = new Date(now.getTime() - THROTTLE_WINDOW_MS);

  const [failureCountRow] = await db
    .select({ value: count() })
    .from(authAttempts)
    .where(
      and(
        eq(authAttempts.identifier, identifier.value),
        eq(authAttempts.succeeded, false),
        gte(authAttempts.createdAt, windowStart)
      )
    );

  if ((failureCountRow?.value ?? 0) >= THROTTLE_MAX_FAILURES) {
    throw new TooManyRequestsError();
  }

  const foundRows = await db
    .select()
    .from(users)
    .where(
      identifier.kind === 'email'
        ? eq(users.email, identifier.value)
        : eq(users.phone, identifier.value)
    )
    .limit(1);

  const userRow = foundRows[0];
  const passwordMatches = userRow
    ? await verifyPassword(userRow.passwordHash, parsed.data.password)
    : false;

  if (!userRow || !passwordMatches) {
    await db.insert(authAttempts).values({
      userId: userRow?.id ?? null,
      identifier: identifier.value,
      succeeded: false,
      createdAt: now,
      updatedAt: now,
    });
    throw new UnauthorizedError('Invalid credentials');
  }

  await db.insert(authAttempts).values({
    userId: userRow.id,
    identifier: identifier.value,
    succeeded: true,
    createdAt: now,
    updatedAt: now,
  });

  const session = await createDbSession(db, userRow.id, {
    now,
    userAgent: options?.userAgent ?? null,
  });

  return {
    user: toPublicUser(userRow),
    sessionId: session.sessionId,
    idleExpiresAt: session.idleExpiresAt,
    absoluteExpiresAt: session.absoluteExpiresAt,
  };
}

export async function requestPasswordReset(
  db: AppDatabase,
  rawInput: unknown,
  options?: { now?: Date }
): Promise<{ accepted: true }> {
  const parsed = PasswordResetRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid password reset request');
  }

  const now = options?.now ?? new Date();
  const identifier = parseIdentifier(parsed.data.identifier);

  const foundRows = await db
    .select()
    .from(users)
    .where(
      identifier.kind === 'email'
        ? eq(users.email, identifier.value)
        : eq(users.phone, identifier.value)
    )
    .limit(1);

  const userRow = foundRows[0];
  if (!userRow) {
    // Do not leak whether the identifier is registered
    return { accepted: true };
  }

  const { rawToken, tokenHash } = generateOpaqueToken();
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_TTL_MS);

  await db.insert(authTokens).values({
    userId: userRow.id,
    purpose: 'password_reset',
    identifier: identifier.value,
    tokenHash,
    expiresAt,
  });

  const senders = getNotificationSenders();
  if (identifier.kind === 'email') {
    await senders.email.sendEmail({
      to: identifier.value,
      subject: 'Reset your Enerwise password',
      text: `Use this password reset token within 30 minutes: ${rawToken}`,
      metadata: { purpose: 'password_reset', token: rawToken },
    });
  } else {
    await senders.sms.sendSms({
      to: identifier.value,
      text: `Enerwise password reset token (valid 30 min): ${rawToken}`,
      metadata: { purpose: 'password_reset', token: rawToken },
    });
  }

  return { accepted: true };
}

export async function confirmPasswordReset(
  db: AppDatabase,
  rawInput: unknown,
  options?: { now?: Date }
): Promise<{ reset: true }> {
  const parsed = PasswordResetConfirmSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid password reset confirmation'
    );
  }

  const now = options?.now ?? new Date();
  const tokenHash = hashToken(parsed.data.token);

  const rows = await db
    .select()
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, tokenHash),
        eq(authTokens.purpose, 'password_reset'),
        isNull(authTokens.usedAt)
      )
    )
    .limit(1);

  const tokenRow = rows[0];
  if (!tokenRow || now.getTime() >= tokenRow.expiresAt.getTime()) {
    throw new ValidationError('Password reset token is invalid or expired');
  }

  const newHash = await hashPassword(parsed.data.newPassword);

  await db.transaction(async (tx) => {
    await tx.update(authTokens).set({ usedAt: now }).where(eq(authTokens.id, tokenRow.id));

    await tx.update(users).set({ passwordHash: newHash }).where(eq(users.id, tokenRow.userId));
  });

  await revokeAllUserSessions(db, tokenRow.userId, now);

  return { reset: true };
}
