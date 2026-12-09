import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { requireOrganisationAccess } from '../access/permissions';
import type { AuthenticatedActor } from '../auth/sessions';
import type { AppDatabase } from '../db/client';
import { memberships, receiptFiles } from '../db/schema';
import { NotFoundError, ValidationError } from '../errors';

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export type ReceiptFileRecord = typeof receiptFiles.$inferSelect;

export function getReceiptStorageRoot(): string {
  const configured = process.env.RECEIPT_STORAGE_DIR?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(process.cwd(), '.data/receipts');
}

export async function uploadReceiptForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  organisationId: string,
  file: {
    originalFilename: string;
    mimeType: string;
    bytes: Uint8Array;
  }
): Promise<ReceiptFileRecord> {
  await requireOrganisationAccess(db, actor, organisationId, 'write');

  const normalizedMime = file.mimeType.trim().toLowerCase();
  const ext = ALLOWED_MIME_EXTENSIONS[normalizedMime];
  if (!ext) {
    throw new ValidationError('Unsupported receipt format. Upload a PDF, JPEG, PNG, or WebP file.');
  }

  if (file.bytes.byteLength === 0) {
    throw new ValidationError('Uploaded receipt file is empty');
  }
  if (file.bytes.byteLength > MAX_RECEIPT_BYTES) {
    throw new ValidationError('Receipt file exceeds the 5 MB limit');
  }

  const safeOriginal =
    path
      .basename(file.originalFilename)
      .replace(/[^\w.\-() ]+/g, '_')
      .slice(0, 140) || `receipt.${ext}`;

  const fileUuid = randomUUID();
  const storageKey = `${organisationId}/${fileUuid}.${ext}`;
  const fullPath = path.join(getReceiptStorageRoot(), storageKey);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, file.bytes);

  const sha256Hex = createHash('sha256').update(file.bytes).digest('hex');

  const [created] = await db
    .insert(receiptFiles)
    .values({
      organisationId,
      uploadedByUserId: actor.userId,
      originalFilename: safeOriginal,
      mimeType: normalizedMime,
      sizeBytes: file.bytes.byteLength,
      sha256Hex,
      storageKey,
    })
    .returning();

  if (!created) {
    throw new Error('Failed to store receipt metadata');
  }

  return created;
}

export async function downloadReceiptForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  receiptId: string
): Promise<{ receipt: ReceiptFileRecord; bytes: Buffer }> {
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(receiptId)) {
    throw new NotFoundError('Receipt not found');
  }

  const rows = await db
    .select({ receipt: receiptFiles })
    .from(receiptFiles)
    .innerJoin(
      memberships,
      and(
        eq(memberships.organisationId, receiptFiles.organisationId),
        eq(memberships.userId, actor.userId)
      )
    )
    .where(eq(receiptFiles.id, receiptId))
    .limit(1);

  const match = rows[0];
  if (!match) {
    throw new NotFoundError('Receipt not found');
  }

  const fullPath = path.join(getReceiptStorageRoot(), match.receipt.storageKey);
  let bytes: Buffer;
  try {
    bytes = await fs.readFile(fullPath);
  } catch {
    throw new NotFoundError('Receipt file content not found');
  }

  return { receipt: match.receipt, bytes };
}

export async function verifyReceiptBelongsToOrganisation(
  db: AppDatabase,
  receiptFileId: string,
  organisationId: string
): Promise<void> {
  const [row] = await db
    .select({ id: receiptFiles.id })
    .from(receiptFiles)
    .where(and(eq(receiptFiles.id, receiptFileId), eq(receiptFiles.organisationId, organisationId)))
    .limit(1);

  if (!row) {
    throw new ValidationError('Receipt file was not found in this organisation');
  }
}
