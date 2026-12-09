import { describe, expect, it } from 'vitest';
import { roleAllowsAccess } from '../access/permissions';
import { createEncodedSessionToken, decodeSessionIdFromToken } from './jwt-cookie';
import { normalizeEmail, normalizePhoneE164, parseIdentifier } from './identifiers';
import { hashPassword, verifyPassword } from './passwords';
import { generateOpaqueToken, hashToken } from './tokens';

describe('Identifier normalisation (email and Nigerian E.164 phone)', () => {
  it('normalises Nigerian local mobile numbers to E.164', () => {
    expect(normalizePhoneE164('0803 123 4567')).toBe('+2348031234567');
    expect(normalizePhoneE164('08031234567')).toBe('+2348031234567');
    expect(normalizePhoneE164('+2348031234567')).toBe('+2348031234567');
  });

  it('rejects invalid phone numbers and malformed emails', () => {
    expect(() => normalizePhoneE164('12345')).toThrow();
    expect(() => normalizeEmail('not-an-email')).toThrow();
  });

  it('detects email vs phone automatically in parseIdentifier', () => {
    expect(parseIdentifier('  Adaeze@Example.com ')).toEqual({
      kind: 'email',
      value: 'adaeze@example.com',
    });
    expect(parseIdentifier('08031234567')).toEqual({
      kind: 'phone',
      value: '+2348031234567',
    });
  });
});

describe('Role permission matrix', () => {
  it('grants write access only to owner and administrator', () => {
    expect(roleAllowsAccess('owner', 'write')).toBe(true);
    expect(roleAllowsAccess('administrator', 'write')).toBe(true);
    for (const role of ['member', 'installer', 'reviewer', 'support'] as const) {
      expect(roleAllowsAccess(role, 'read')).toBe(true);
      expect(roleAllowsAccess(role, 'write')).toBe(false);
    }
  });
});

describe('Passwords, tokens, and Auth.js JWE session cookies', () => {
  it('hashes and verifies passwords with Argon2id', async () => {
    const digest = await hashPassword('correct-horse-battery-staple');
    expect(digest).toContain('$argon2id$');
    expect(await verifyPassword(digest, 'correct-horse-battery-staple')).toBe(true);
    expect(await verifyPassword(digest, 'wrong-password')).toBe(false);
  });

  it('generates opaque tokens and deterministic SHA-256 hashes', () => {
    const { rawToken, tokenHash } = generateOpaqueToken();
    expect(rawToken.length).toBeGreaterThanOrEqual(24);
    expect(tokenHash).toHaveLength(64);
    expect(hashToken(rawToken)).toBe(tokenHash);
  });

  it('round-trips sessionId inside an Auth.js encrypted JWE session cookie', async () => {
    const sessionId = '11111111-2222-3333-4444-555555555555';
    const encoded = await createEncodedSessionToken({
      userId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      sessionId,
      name: 'Adaeze',
      email: 'adaeze@example.com',
    });
    expect(await decodeSessionIdFromToken(encoded)).toBe(sessionId);
    expect(await decodeSessionIdFromToken('tampered.token.value')).toBeNull();
  });
});
