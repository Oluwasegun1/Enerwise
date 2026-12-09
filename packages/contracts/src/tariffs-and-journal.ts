import { z } from 'zod';

export const STRICT_TARIFF_BANDS = ['A', 'B', 'C', 'D', 'E'] as const;
export const StrictTariffBandSchema = z.enum(STRICT_TARIFF_BANDS);
export type StrictTariffBand = z.infer<typeof StrictTariffBandSchema>;

export const CUSTOMER_CLASSES = ['residential', 'commercial', 'industrial'] as const;
export const CustomerClassSchema = z.enum(CUSTOMER_CLASSES);
export type CustomerClass = z.infer<typeof CustomerClassSchema>;

export const TARIFF_VERIFICATION_STATUSES = ['unverified', 'verified'] as const;
export const TariffVerificationStatusSchema = z.enum(TARIFF_VERIFICATION_STATUSES);
export type TariffVerificationStatus = z.infer<typeof TariffVerificationStatusSchema>;

export const METER_TYPES = ['prepaid', 'postpaid', 'unmetered'] as const;
export const MeterTypeSchema = z.enum(METER_TYPES);
export type MeterType = z.infer<typeof MeterTypeSchema>;

export const BILLING_FREQUENCIES = ['per_token', 'monthly', 'quarterly'] as const;
export const BillingFrequencySchema = z.enum(BILLING_FREQUENCIES);
export type BillingFrequency = z.infer<typeof BillingFrequencySchema>;

export const GENERATOR_USES = ['none', 'backup', 'primary'] as const;
export const GeneratorUseSchema = z.enum(GENERATOR_USES);
export type GeneratorUse = z.infer<typeof GeneratorUseSchema>;

export const GRID_TRANSACTION_TYPES = ['bill', 'token', 'adjustment'] as const;
export const GridTransactionTypeSchema = z.enum(GRID_TRANSACTION_TYPES);
export type GridTransactionType = z.infer<typeof GridTransactionTypeSchema>;

export const GENERATOR_FUEL_TYPES = ['diesel', 'petrol', 'lpg', 'cng', 'maintenance_only'] as const;
export const GeneratorFuelTypeSchema = z.enum(GENERATOR_FUEL_TYPES);
export type GeneratorFuelType = z.infer<typeof GeneratorFuelTypeSchema>;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const IsoCalendarDateSchema = z
  .string()
  .regex(ISO_DATE_RE, 'Date must be YYYY-MM-DD')
  .refine((val) => {
    const [y, m, d] = val.split('-').map(Number);
    if (!y || !m || !d) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, 'Invalid calendar date');

/**
 * Admin input to append a new immutable verified tariff rate version.
 */
export const CreateVerifiedTariffRateInputSchema = z
  .object({
    discoId: z.string().uuid('Select a valid DisCo'),
    band: StrictTariffBandSchema,
    customerClass: CustomerClassSchema,
    rateKoboPerKwh: z
      .number()
      .int('Rate must be integer kobo per kWh')
      .positive('Verified tariff rate must be greater than 0 kobo/kWh'),
    effectiveFrom: IsoCalendarDateSchema,
    effectiveTo: IsoCalendarDateSchema.nullable().optional(),
    sourceUrl: z
      .string()
      .trim()
      .url('Enter a valid source URL (e.g. NERC order or DisCo schedule)'),
  })
  .refine((data) => !data.effectiveTo || data.effectiveTo >= data.effectiveFrom, {
    message: 'effectiveTo cannot be earlier than effectiveFrom',
    path: ['effectiveTo'],
  });
export type CreateVerifiedTariffRateInput = z.infer<typeof CreateVerifiedTariffRateInputSchema>;

export const UpsertEnergyProfileInputSchema = z.object({
  discoId: z.string().uuid('Select your distribution company'),
  band: StrictTariffBandSchema,
  customerClass: CustomerClassSchema,
  meterType: MeterTypeSchema,
  billingFrequency: BillingFrequencySchema,
  averageSupplyHoursPerDay: z
    .number()
    .min(0, 'Supply hours cannot be negative')
    .max(24, 'Supply hours cannot exceed 24 h/day'),
  generatorUse: GeneratorUseSchema,
});
export type UpsertEnergyProfileInput = z.infer<typeof UpsertEnergyProfileInputSchema>;

export const CreateGridTransactionInputSchema = z
  .object({
    transactionType: GridTransactionTypeSchema,
    amountKobo: z.number().int('Amount must be integer kobo'),
    currency: z.string().length(3).toUpperCase().default('NGN'),
    kwh: z.number().positive('kWh must be positive when provided').nullable().optional(),
    periodStart: IsoCalendarDateSchema,
    periodEnd: IsoCalendarDateSchema,
    receiptFileId: z.string().uuid().nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((d) => d.periodEnd >= d.periodStart, {
    message: 'Billing period end cannot be earlier than period start',
    path: ['periodEnd'],
  })
  .refine((d) => (d.transactionType === 'adjustment' ? d.amountKobo !== 0 : d.amountKobo > 0), {
    message: 'Bills and tokens require a positive kobo amount; adjustments must be non-zero',
    path: ['amountKobo'],
  });
export type CreateGridTransactionInput = z.infer<typeof CreateGridTransactionInputSchema>;

export const CreateGeneratorExpenseInputSchema = z
  .object({
    expenseDate: IsoCalendarDateSchema,
    fuelType: GeneratorFuelTypeSchema,
    litres: z.number().positive('Litres must be greater than 0').nullable().optional(),
    unitPriceKobo: z
      .number()
      .int('Unit price must be integer kobo')
      .positive()
      .nullable()
      .optional(),
    amountKobo: z
      .number()
      .int('Amount must be integer kobo')
      .positive('Amount must be greater than 0 kobo'),
    currency: z.string().length(3).toUpperCase().default('NGN'),
    runtimeHours: z
      .number()
      .positive('Runtime hours must be greater than 0')
      .max(744)
      .nullable()
      .optional(),
    receiptFileId: z.string().uuid().nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((d) => (d.fuelType === 'maintenance_only' ? true : d.litres == null || d.litres > 0), {
    message: 'Fuel litres must be positive when supplied',
    path: ['litres'],
  });
export type CreateGeneratorExpenseInput = z.infer<typeof CreateGeneratorExpenseInputSchema>;

export const JournalFilterSchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, 'Month filter must be YYYY-MM')
    .optional(),
  source: z.enum(['all', 'grid', 'generator']).default('all'),
  gridType: GridTransactionTypeSchema.optional(),
  fuelType: GeneratorFuelTypeSchema.optional(),
});
export type JournalFilter = z.infer<typeof JournalFilterSchema>;
