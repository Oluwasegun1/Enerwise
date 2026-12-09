import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import {
  deletePropertyForActor,
  getPropertyForActor,
  updatePropertyForActor,
} from '@/server/services/property-service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const property = await getPropertyForActor(getDb(), actor, id);
    return NextResponse.json({ property });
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
    const property = await updatePropertyForActor(getDb(), actor, id, body);
    return NextResponse.json({ property });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const result = await deletePropertyForActor(getDb(), actor, id);
    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
