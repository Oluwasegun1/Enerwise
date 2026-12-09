import { NextResponse } from 'next/server';
import { createEncodedSessionToken, formatSessionSetCookieHeader } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import { authenticateUserCredentials } from '@/server/services/auth-service';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = await parseJsonBody(request);
    const result = await authenticateUserCredentials(getDb(), body, {
      userAgent: request.headers.get('user-agent'),
    });

    const token = await createEncodedSessionToken({
      userId: result.user.id,
      sessionId: result.sessionId,
      name: result.user.displayName,
      email: result.user.email,
    });

    const response = NextResponse.json({
      user: result.user,
      session: {
        idleExpiresAt: result.idleExpiresAt.toISOString(),
        absoluteExpiresAt: result.absoluteExpiresAt.toISOString(),
      },
    });
    response.headers.append('Set-Cookie', formatSessionSetCookieHeader(token));
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
