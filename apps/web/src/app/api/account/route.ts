import { NextResponse } from 'next/server';
import { formatClearSessionCookieHeader, requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError } from '@/server/http';
import { deleteAccountForActor } from '@/server/services/account-service';

export async function DELETE(request: Request): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const result = await deleteAccountForActor(getDb(), actor);
    const response = NextResponse.json(result);
    response.headers.append('Set-Cookie', formatClearSessionCookieHeader());
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
