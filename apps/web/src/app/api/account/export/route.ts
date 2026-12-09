import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError } from '@/server/http';
import { exportAccountDataForActor } from '@/server/services/account-service';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const exportPayload = await exportAccountDataForActor(getDb(), actor);
    return new NextResponse(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="enerwise-account-export-${actor.userId}.json"`,
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
