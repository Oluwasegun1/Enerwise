import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import { createPropertyForActor, listPropertiesForActor } from '@/server/services/property-service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const properties = await listPropertiesForActor(getDb(), actor, id);
    return NextResponse.json({ properties });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const property = await createPropertyForActor(getDb(), actor, id, body);
    return NextResponse.json({ property }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
