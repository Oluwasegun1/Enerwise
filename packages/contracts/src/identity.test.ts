import { describe, expect, it } from 'vitest';
import {
  CoarseLocationSchema,
  createDefaultOperatingHours,
  CreateOrganisationInputSchema,
  CreatePropertyInputSchema,
  MembershipRoleSchema,
  SignUpInputSchema,
} from './identity';

describe('Identity and property contracts', () => {
  it('requires either email or phone on sign-up and enforces password length', () => {
    expect(() =>
      SignUpInputSchema.parse({ displayName: 'Adaeze', password: 'strongpassword' })
    ).toThrow();

    expect(() =>
      SignUpInputSchema.parse({
        displayName: 'Adaeze',
        email: 'adaeze@example.com',
        password: 'short',
      })
    ).toThrow();

    const parsed = SignUpInputSchema.parse({
      displayName: 'Adaeze',
      phone: '08031234567',
      email: '',
      password: 'strongpassword',
    });
    expect(parsed.email).toBeUndefined();
    expect(parsed.phone).toBe('08031234567');
  });

  it('validates all six membership roles and three organisation types', () => {
    for (const role of ['owner', 'administrator', 'member', 'installer', 'reviewer', 'support']) {
      expect(MembershipRoleSchema.parse(role)).toBe(role);
    }
    for (const type of ['household', 'sme', 'installer'] as const) {
      expect(CreateOrganisationInputSchema.parse({ name: 'Test Org', type }).type).toBe(type);
    }
  });

  it('rejects extra street/GPS fields on CoarseLocationSchema and validates property creation', () => {
    expect(() =>
      CoarseLocationSchema.parse({
        state: 'Lagos',
        lgaOrArea: 'Ikeja',
        streetAddress: '12 Allen Avenue',
      })
    ).toThrow();

    const prop = CreatePropertyInputSchema.parse({
      name: 'Ikeja Residence',
      propertyType: 'residential_detached',
      coarseLocation: { state: 'Lagos', lgaOrArea: 'Ikeja' },
      operatingHours: createDefaultOperatingHours('household'),
      gridAvailability: {
        disco: 'Ikeja Electric',
        tariffBand: 'B',
        averageHoursPerDay: 14,
      },
      roofNotes: 'South-facing aluminium sheet roof, light afternoon tree shade on east edge',
    });
    expect(prop.timezone).toBe('Africa/Lagos');
    expect(prop.gridAvailability.tariffBand).toBe('B');
  });
});
