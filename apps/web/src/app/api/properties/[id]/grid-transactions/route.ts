import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import { createGridTransactionForActor } from '@/server/services/journal-service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const transaction = await createGridTransactionForActor(getDb(), actor, id, body);
    return NextResponse.json({ transaction }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
