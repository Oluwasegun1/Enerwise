import { createHash, randomBytes } from 'node:crypto';

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken.trim(), 'utf8').digest('hex');
}

export function generateOpaqueToken(byteLength = 24): {
  rawToken: string;
  tokenHash: string;
} {
  const rawToken = randomBytes(byteLength).toString('base64url');
  return {
    rawToken,
    tokenHash: hashToken(rawToken),
  };
}
