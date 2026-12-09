import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError } from '@/server/http';
import { getPropertyJournalForActor } from '@/server/services/journal-service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const url = new URL(request.url);
    const rawFilter = {
      month: url.searchParams.get('month') || undefined,
      source: url.searchParams.get('source') || 'all',
      gridType: url.searchParams.get('gridType') || undefined,
      fuelType: url.searchParams.get('fuelType') || undefined,
    };
    const journal = await getPropertyJournalForActor(getDb(), actor, id, rawFilter);
    return NextResponse.json(journal);
  } catch (error) {
    return handleRouteError(error);
  }
}
