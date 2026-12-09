import { decode, encode } from 'next-auth/jwt';
import { getDb } from '../db/client';
import { UnauthorizedError } from '../errors';
import {
  type AuthenticatedActor,
  DEFAULT_SESSION_ABSOLUTE_DAYS,
  validateAndTouchSession,
} from './sessions';

export const SESSION_COOKIE_NAME = 'authjs.session-token';
export const SESSION_MAX_AGE_SECONDS = DEFAULT_SESSION_ABSOLUTE_DAYS * 24 * 60 * 60;

export function getAuthSecret(): string {
  const envSecret = process.env.AUTH_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build';
  if (process.env.NODE_ENV === 'production' && !isBuildPhase) {
    throw new Error('AUTH_SECRET environment variable (min 16 chars) is required in production');
  }
  return 'enerwise-dev-only-auth-secret-change-in-production-2026';
}

export async function createEncodedSessionToken(payload: {
  userId: string;
  sessionId: string;
  name: string;
  email?: string | null;
}): Promise<string> {
  return encode({
    secret: getAuthSecret(),
    salt: SESSION_COOKIE_NAME,
    maxAge: SESSION_MAX_AGE_SECONDS,
    token: {
      sub: payload.userId,
      sessionId: payload.sessionId,
      name: payload.name,
      email: payload.email ?? undefined,
    },
  });
}

export function formatSessionSetCookieHeader(encodedToken: string): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodedToken}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (process.env.NODE_ENV === 'production') {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function formatClearSessionCookieHeader(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function readCookieFromHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const segments = cookieHeader.split(';');
  for (const segment of segments) {
    const eqIndex = segment.indexOf('=');
    if (eqIndex === -1) continue;
    const key = segment.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(segment.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

export async function decodeSessionIdFromToken(rawToken: string): Promise<string | null> {
  try {
    const decoded = await decode({
      token: rawToken,
      secret: getAuthSecret(),
      salt: SESSION_COOKIE_NAME,
    });
    const sessionId = decoded?.sessionId;
    return typeof sessionId === 'string' ? sessionId : null;
  } catch {
    return null;
  }
}

export async function resolveActorFromRequest(
  request: Request,
  options?: { now?: Date }
): Promise<AuthenticatedActor | null> {
  const token = readCookieFromHeader(request.headers.get('cookie'), SESSION_COOKIE_NAME);
  if (!token) return null;
  const sessionId = await decodeSessionIdFromToken(token);
  if (!sessionId) return null;
  return validateAndTouchSession(getDb(), sessionId, options?.now);
}

export async function requireActorFromRequest(
  request: Request,
  options?: { now?: Date }
): Promise<AuthenticatedActor> {
  const actor = await resolveActorFromRequest(request, options);
  if (!actor) {
    throw new UnauthorizedError('Valid session required');
  }
  return actor;
}
