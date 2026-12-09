import { NextResponse } from 'next/server';
import { createEncodedSessionToken, formatSessionSetCookieHeader } from '@/server/auth/jwt-cookie';
import { createDbSession } from '@/server/auth/sessions';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import { signUpUser } from '@/server/services/auth-service';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = await parseJsonBody(request);
    const db = getDb();
    const { user } = await signUpUser(db, body);
    const session = await createDbSession(db, user.id, {
      userAgent: request.headers.get('user-agent'),
    });

    const token = await createEncodedSessionToken({
      userId: user.id,
      sessionId: session.sessionId,
      name: user.displayName,
      email: user.email,
    });

    const response = NextResponse.json({ user }, { status: 201 });
    response.headers.append('Set-Cookie', formatSessionSetCookieHeader(token));
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
