import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { handleRouteError } from '@/server/http';
import { downloadReceiptForActor } from '@/server/services/receipt-service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;
    const { receipt, bytes } = await downloadReceiptForActor(getDb(), actor, id);

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': receipt.mimeType,
        'Content-Length': String(receipt.sizeBytes),
        'Content-Disposition': `inline; filename="${receipt.originalFilename}"`,
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
