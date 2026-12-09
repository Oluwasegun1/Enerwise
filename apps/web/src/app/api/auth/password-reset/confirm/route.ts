import { NextResponse } from 'next/server';
import { formatClearSessionCookieHeader } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import { confirmPasswordReset } from '@/server/services/auth-service';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = await parseJsonBody(request);
    const result = await confirmPasswordReset(getDb(), body);
    const response = NextResponse.json(result);
    response.headers.append('Set-Cookie', formatClearSessionCookieHeader());
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
