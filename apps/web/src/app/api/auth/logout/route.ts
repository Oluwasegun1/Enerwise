import { NextResponse } from 'next/server';
import { formatClearSessionCookieHeader, resolveActorFromRequest } from '@/server/auth/jwt-cookie';
import { revokeSession } from '@/server/auth/sessions';
import { getDb } from '@/server/db/client';
import { handleRouteError } from '@/server/http';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const actor = await resolveActorFromRequest(request);
    if (actor) {
      await revokeSession(getDb(), actor.sessionId);
    }
    const response = NextResponse.json({ signedOut: true });
    response.headers.append('Set-Cookie', formatClearSessionCookieHeader());
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
