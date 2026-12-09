import { NextResponse } from 'next/server';
import { requireActorFromRequest } from '@/server/auth/jwt-cookie';
import { getDb } from '@/server/db/client';
import { ValidationError } from '@/server/errors';
import { handleRouteError } from '@/server/http';
import { uploadReceiptForActor } from '@/server/services/receipt-service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const actor = await requireActorFromRequest(request);
    const { id } = await context.params;

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ValidationError('Expected multipart/form-data upload');
    }

    const entry = formData.get('file');
    if (!(entry instanceof File)) {
      throw new ValidationError('Provide a receipt file under the "file" field');
    }

    const arrayBuffer = await entry.arrayBuffer();
    const receipt = await uploadReceiptForActor(getDb(), actor, id, {
      originalFilename: entry.name,
      mimeType: entry.type,
      bytes: new Uint8Array(arrayBuffer),
    });

    return NextResponse.json({ receipt }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
