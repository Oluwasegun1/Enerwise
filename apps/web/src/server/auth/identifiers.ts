import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { ValidationError } from '../errors';

export type NormalizedIdentifier =
  | { readonly kind: 'email'; readonly value: string }
  | { readonly kind: 'phone'; readonly value: string };

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!SIMPLE_EMAIL_RE.test(trimmed)) {
    throw new ValidationError('Invalid email address');
  }
  return trimmed;
}

/**
 * Normalizes Nigerian local numbers (e.g. 08031234567) or international numbers
 * into canonical E.164 format (+2348031234567).
 */
export function normalizePhoneE164(raw: string): string {
  const trimmed = raw.trim();
  const parsed = parsePhoneNumberFromString(trimmed, 'NG');
  if (!parsed || !parsed.isValid()) {
    throw new ValidationError(
      'Invalid phone number. Enter a valid Nigerian (e.g. 0803 123 4567) or E.164 (+234...) number.'
    );
  }
  return parsed.number;
}

export function parseIdentifier(raw: string): NormalizedIdentifier {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ValidationError('Email or phone number is required');
  }
  if (trimmed.includes('@')) {
    return { kind: 'email', value: normalizeEmail(trimmed) };
  }
  return { kind: 'phone', value: normalizePhoneE164(trimmed) };
}
