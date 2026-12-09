import { NextResponse } from 'next/server';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import { requestPasswordReset } from '@/server/services/auth-service';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = await parseJsonBody(request);
    const result = await requestPasswordReset(getDb(), body);
    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
