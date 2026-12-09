import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/server/access/permissions';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError, parseJsonBody } from '@/server/http';
import { appendVerifiedTariffRate, listTariffRates } from '@/server/services/tariff-service';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    requirePlatformAdmin(actor);
    const url = new URL(request.url);
    const discoId = url.searchParams.get('discoId') ?? undefined;
    const rates = await listTariffRates(getDb(), { discoId });
    return NextResponse.json({ tariffRates: rates });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const body = await parseJsonBody(request);
    const created = await appendVerifiedTariffRate(getDb(), actor, body);
    return NextResponse.json({ tariffRate: created }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
