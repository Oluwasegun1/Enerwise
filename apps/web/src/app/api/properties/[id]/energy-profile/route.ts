import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import {
  getEnergyProfileForActor,
  upsertEnergyProfileForActor,
} from '@/server/services/energy-profile-service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const url = new URL(request.url);
    const referenceDate = url.searchParams.get('referenceDate') ?? undefined;
    const result = await getEnergyProfileForActor(getDb(), actor, id, {
      referenceDate,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const url = new URL(request.url);
    const referenceDate = url.searchParams.get('referenceDate') ?? undefined;
    const result = await upsertEnergyProfileForActor(getDb(), actor, id, body, {
      referenceDate,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
