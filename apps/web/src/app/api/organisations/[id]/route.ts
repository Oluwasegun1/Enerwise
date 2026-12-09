import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import {
  getOrganisationForActor,
  updateOrganisationForActor,
} from '@/server/services/organisation-service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const organisation = await getOrganisationForActor(getDb(), actor, id);
    return NextResponse.json({ organisation });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const organisation = await updateOrganisationForActor(getDb(), actor, id, body);
    return NextResponse.json({ organisation });
  } catch (error) {
    return handleRouteError(error);
  }
}
