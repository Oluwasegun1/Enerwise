import { cookies } from 'next/headers';
import { getDb } from '../db/client';
import { decodeSessionIdFromToken, SESSION_COOKIE_NAME } from './jwt-cookie';
import { type AuthenticatedActor, validateAndTouchSession } from './sessions';

export async function getServerActor(): Promise<AuthenticatedActor | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    const sessionId = await decodeSessionIdFromToken(token);
    if (!sessionId) return null;
    return validateAndTouchSession(getDb(), sessionId);
  } catch {
    return null;
  }
}
