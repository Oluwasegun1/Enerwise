import { z } from 'zod';

export const ORGANISATION_TYPES = ['household', 'sme', 'installer'] as const;
export const OrganisationTypeSchema = z.enum(ORGANISATION_TYPES);
export type OrganisationType = z.infer<typeof OrganisationTypeSchema>;

export const MEMBERSHIP_ROLES = [
  'owner',
  'administrator',
  'member',
  'installer',
  'reviewer',
  'support',
] as const;
export const MembershipRoleSchema = z.enum(MEMBERSHIP_ROLES);
export type MembershipRole = z.infer<typeof MembershipRoleSchema>;

export const PROPERTY_TYPES = [
  'residential_detached',
  'residential_apartment',
  'commercial_office',
  'commercial_retail',
  'light_industrial',
  'other',
] as const;
export const PropertyTypeSchema = z.enum(PROPERTY_TYPES);
export type PropertyType = z.infer<typeof PropertyTypeSchema>;

export const TARIFF_BANDS = ['A', 'B', 'C', 'D', 'E', 'unknown'] as const;
export const TariffBandSchema = z.enum(TARIFF_BANDS);
export type TariffBand = z.infer<typeof TariffBandSchema>;

export const SignUpInputSchema = z
  .object({
    displayName: z.string().trim().min(2, 'Display name must be at least 2 characters').max(120),
    email: z
      .string()
      .trim()
      .email('Enter a valid email address')
      .max(255)
      .optional()
      .or(z.literal(''))
      .transform((v) => (v === '' ? undefined : v)),
    phone: z
      .string()
      .trim()
      .min(7, 'Enter a valid phone number')
      .max(30)
      .optional()
      .or(z.literal(''))
      .transform((v) => (v === '' ? undefined : v)),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password must be at most 128 characters'),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: 'Provide at least an email address or a phone number',
    path: ['email'],
  });
export type SignUpInput = z.infer<typeof SignUpInputSchema>;

export const SignInInputSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email address or phone number').max(255),
  password: z.string().min(1, 'Enter your password').max(128),
});
export type SignInInput = z.infer<typeof SignInInputSchema>;

export const PasswordResetRequestSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email address or phone number').max(255),
});
export type PasswordResetRequest = z.infer<typeof PasswordResetRequestSchema>;

export const PasswordResetConfirmSchema = z.object({
  token: z.string().trim().min(6, 'Enter a valid reset token').max(256),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128, 'New password must be at most 128 characters'),
});
export type PasswordResetConfirm = z.infer<typeof PasswordResetConfirmSchema>;

export const CreateOrganisationInputSchema = z.object({
  name: z.string().trim().min(2, 'Organisation name must be at least 2 characters').max(140),
  type: OrganisationTypeSchema,
});
export type CreateOrganisationInput = z.infer<typeof CreateOrganisationInputSchema>;

export const UpdateOrganisationInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Organisation name must be at least 2 characters')
      .max(140)
      .optional(),
    type: OrganisationTypeSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.type !== undefined, {
    message: 'At least one field must be provided to update an organisation',
  });
export type UpdateOrganisationInput = z.infer<typeof UpdateOrganisationInputSchema>;

/**
 * Coarse location only (Nigerian state + LGA/area). Never stores street address or GPS coordinates.
 */
export const CoarseLocationSchema = z
  .object({
    state: z.string().trim().min(2, 'State is required').max(80),
    lgaOrArea: z.string().trim().min(2, 'LGA or area is required').max(120),
  })
  .strict();
export type CoarseLocation = z.infer<typeof CoarseLocationSchema>;

export const DayOperatingWindowSchema = z
  .object({
    active: z.boolean(),
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
  })
  .refine((w) => !w.active || w.startMinute !== w.endMinute, {
    message: 'Active operating window must have non-zero duration',
  });
export type DayOperatingWindow = z.infer<typeof DayOperatingWindowSchema>;

export const OperatingHoursSchema = z.object({
  monday: DayOperatingWindowSchema,
  tuesday: DayOperatingWindowSchema,
  wednesday: DayOperatingWindowSchema,
  thursday: DayOperatingWindowSchema,
  friday: DayOperatingWindowSchema,
  saturday: DayOperatingWindowSchema,
  sunday: DayOperatingWindowSchema,
});
export type OperatingHours = z.infer<typeof OperatingHoursSchema>;

export function createDefaultOperatingHours(
  kind: 'household' | 'business' = 'household'
): OperatingHours {
  if (kind === 'business') {
    const weekday: DayOperatingWindow = { active: true, startMinute: 480, endMinute: 1080 };
    const saturday: DayOperatingWindow = { active: true, startMinute: 540, endMinute: 960 };
    const sunday: DayOperatingWindow = { active: false, startMinute: 540, endMinute: 960 };
    return {
      monday: weekday,
      tuesday: weekday,
      wednesday: weekday,
      thursday: weekday,
      friday: weekday,
      saturday,
      sunday,
    };
  }
  const fullDay: DayOperatingWindow = { active: true, startMinute: 0, endMinute: 1440 };
  return {
    monday: fullDay,
    tuesday: fullDay,
    wednesday: fullDay,
    thursday: fullDay,
    friday: fullDay,
    saturday: fullDay,
    sunday: fullDay,
  };
}

export const GridAvailabilitySchema = z.object({
  disco: z.string().trim().max(120).optional(),
  tariffBand: TariffBandSchema.default('unknown'),
  averageHoursPerDay: z.number().min(0).max(24),
  typicalOutageNotes: z.string().trim().max(500).optional(),
});
export type GridAvailability = z.infer<typeof GridAvailabilitySchema>;

export const CreatePropertyInputSchema = z.object({
  name: z.string().trim().min(2, 'Property name must be at least 2 characters').max(140),
  propertyType: PropertyTypeSchema,
  coarseLocation: CoarseLocationSchema,
  timezone: z.string().trim().min(3).max(64).default('Africa/Lagos'),
  operatingHours: OperatingHoursSchema,
  gridAvailability: GridAvailabilitySchema,
  roofNotes: z.string().trim().max(1000).nullable().optional(),
});
export type CreatePropertyInput = z.infer<typeof CreatePropertyInputSchema>;

export const UpdatePropertyInputSchema = z
  .object({
    name: z.string().trim().min(2).max(140).optional(),
    propertyType: PropertyTypeSchema.optional(),
    coarseLocation: CoarseLocationSchema.optional(),
    timezone: z.string().trim().min(3).max(64).optional(),
    operatingHours: OperatingHoursSchema.optional(),
    gridAvailability: GridAvailabilitySchema.optional(),
    roofNotes: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((obj) => Object.values(obj).some((v) => v !== undefined), {
    message: 'At least one field must be provided to update a property',
  });
export type UpdatePropertyInput = z.infer<typeof UpdatePropertyInputSchema>;
