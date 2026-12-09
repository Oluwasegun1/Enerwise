import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import { createOrganisation, listUserOrganisations } from '@/server/services/organisation-service';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const organisations = await listUserOrganisations(getDb(), actor);
    return NextResponse.json({ organisations });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const body = await parseJsonBody(request);
    const organisation = await createOrganisation(getDb(), actor, body);
    return NextResponse.json({ organisation }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
