import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError } from '@/server/http';
import { listDiscos } from '@/server/services/tariff-service';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    await requireActorFromRequest(request);
    const discoList = await listDiscos(getDb());
    return NextResponse.json({ discos: discoList });
  } catch (error) {
    return handleRouteError(error);
  }
}
