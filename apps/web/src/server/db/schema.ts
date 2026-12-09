import type { CoarseLocation, GridAvailability, OperatingHours } from '@enerwise/contracts';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export interface TariffSliceSnapshot {
  readonly tariffRateId: string;
  readonly version: number;
  readonly rateKoboPerKwh: number;
  readonly startDate: string;
  readonly endDate: string;
  readonly days: number;
  readonly sourceUrl: string | null;
}

export interface TariffPeriodResolutionSnapshot {
  readonly status: 'verified' | 'unverified' | 'expired' | 'missing' | 'no_profile';
  readonly message: string;
  readonly totalDays: number;
  readonly weightedRateKoboPerKwh: number | null;
  readonly slices: readonly TariffSliceSnapshot[];
}

export const organisationTypeEnum = pgEnum('organisation_type', ['household', 'sme', 'installer']);

export const membershipRoleEnum = pgEnum('membership_role', [
  'owner',
  'administrator',
  'member',
  'installer',
  'reviewer',
  'support',
]);

export const authTokenPurposeEnum = pgEnum('auth_token_purpose', [
  'email_verification',
  'phone_verification',
  'password_reset',
]);

export const propertyTypeEnum = pgEnum('property_type', [
  'residential_detached',
  'residential_apartment',
  'commercial_office',
  'commercial_retail',
  'light_industrial',
  'other',
]);

export const tariffBandEnum = pgEnum('tariff_band', ['A', 'B', 'C', 'D', 'E']);

export const customerClassEnum = pgEnum('customer_class', [
  'residential',
  'commercial',
  'industrial',
]);

export const tariffVerificationStatusEnum = pgEnum('tariff_verification_status', [
  'unverified',
  'verified',
]);

export const meterTypeEnum = pgEnum('meter_type', ['prepaid', 'postpaid', 'unmetered']);

export const billingFrequencyEnum = pgEnum('billing_frequency', [
  'per_token',
  'monthly',
  'quarterly',
]);

export const generatorUseEnum = pgEnum('generator_use', ['none', 'backup', 'primary']);

export const gridTransactionTypeEnum = pgEnum('grid_transaction_type', [
  'bill',
  'token',
  'adjustment',
]);

export const generatorFuelTypeEnum = pgEnum('generator_fuel_type', [
  'diesel',
  'petrol',
  'lpg',
  'cng',
  'maintenance_only',
]);

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
};

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').unique(),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true, mode: 'date' }),
    phone: text('phone').unique(),
    phoneVerifiedAt: timestamp('phone_verified_at', { withTimezone: true, mode: 'date' }),
    passwordHash: text('password_hash').notNull(),
    displayName: text('display_name').notNull(),
    isPlatformAdmin: boolean('is_platform_admin').notNull().default(false),
    ...timestamps,
  },
  (table) => [
    check(
      'users_email_or_phone_required',
      sql`${table.email} IS NOT NULL OR ${table.phone} IS NOT NULL`
    ),
  ]
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    idleExpiresAt: timestamp('idle_expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    absoluteExpiresAt: timestamp('absolute_expires_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    userAgent: text('user_agent'),
    ...timestamps,
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)]
);

export const authTokens = pgTable(
  'auth_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: authTokenPurposeEnum('purpose').notNull(),
    identifier: text('identifier').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true, mode: 'date' }),
    ...timestamps,
  },
  (table) => [index('auth_tokens_user_id_idx').on(table.userId)]
);

export const authAttempts = pgTable(
  'auth_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    identifier: text('identifier').notNull(),
    succeeded: boolean('succeeded').notNull(),
    ...timestamps,
  },
  (table) => [
    index('auth_attempts_identifier_created_idx').on(table.identifier, table.createdAt),
    index('auth_attempts_user_id_idx').on(table.userId),
  ]
);

export const organisations = pgTable('organisations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  type: organisationTypeEnum('type').notNull(),
  ...timestamps,
});

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    role: membershipRoleEnum('role').notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('memberships_user_organisation_unique').on(table.userId, table.organisationId),
    index('memberships_organisation_id_idx').on(table.organisationId),
  ]
);

export const properties = pgTable(
  'properties',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    propertyType: propertyTypeEnum('property_type').notNull(),
    coarseLocation: jsonb('coarse_location').$type<CoarseLocation>().notNull(),
    timezone: text('timezone').notNull().default('Africa/Lagos'),
    operatingHours: jsonb('operating_hours').$type<OperatingHours>().notNull(),
    gridAvailability: jsonb('grid_availability').$type<GridAvailability>().notNull(),
    roofNotes: text('roof_notes'),
    ...timestamps,
  },
  (table) => [index('properties_organisation_id_idx').on(table.organisationId)]
);

export const discos = pgTable('discos', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  statesServed: jsonb('states_served').$type<string[]>().notNull(),
  ...timestamps,
});

export const tariffRates = pgTable(
  'tariff_rates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    discoId: uuid('disco_id')
      .notNull()
      .references(() => discos.id, { onDelete: 'restrict' }),
    band: tariffBandEnum('band').notNull(),
    customerClass: customerClassEnum('customer_class').notNull(),
    rateKoboPerKwh: integer('rate_kobo_per_kwh'),
    currency: text('currency').notNull().default('NGN'),
    effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
    effectiveTo: date('effective_to', { mode: 'string' }),
    sourceUrl: text('source_url'),
    verificationStatus: tariffVerificationStatusEnum('verification_status').notNull(),
    lastReviewed: timestamp('last_reviewed', { withTimezone: true, mode: 'date' }),
    version: integer('version').notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('tariff_rates_slot_version_unique').on(
      table.discoId,
      table.band,
      table.customerClass,
      table.version
    ),
    index('tariff_rates_lookup_idx').on(
      table.discoId,
      table.band,
      table.customerClass,
      table.effectiveFrom
    ),
    check(
      'tariff_rates_verified_integrity',
      sql`(${table.verificationStatus} = 'unverified' AND ${table.rateKoboPerKwh} IS NULL) OR (${table.verificationStatus} = 'verified' AND ${table.rateKoboPerKwh} > 0 AND ${table.sourceUrl} IS NOT NULL)`
    ),
    check(
      'tariff_rates_effective_window',
      sql`${table.effectiveTo} IS NULL OR ${table.effectiveTo} >= ${table.effectiveFrom}`
    ),
  ]
);

export const propertyEnergyProfiles = pgTable(
  'property_energy_profiles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    propertyId: uuid('property_id')
      .notNull()
      .unique()
      .references(() => properties.id, { onDelete: 'cascade' }),
    discoId: uuid('disco_id')
      .notNull()
      .references(() => discos.id, { onDelete: 'restrict' }),
    band: tariffBandEnum('band').notNull(),
    customerClass: customerClassEnum('customer_class').notNull(),
    meterType: meterTypeEnum('meter_type').notNull(),
    billingFrequency: billingFrequencyEnum('billing_frequency').notNull(),
    averageSupplyHoursPerDay: doublePrecision('average_supply_hours_per_day').notNull(),
    generatorUse: generatorUseEnum('generator_use').notNull(),
    ...timestamps,
  },
  (table) => [index('property_energy_profiles_disco_idx').on(table.discoId)]
);

export const receiptFiles = pgTable(
  'receipt_files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    uploadedByUserId: uuid('uploaded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    originalFilename: text('original_filename').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256Hex: text('sha256_hex').notNull(),
    storageKey: text('storage_key').notNull().unique(),
    ...timestamps,
  },
  (table) => [
    index('receipt_files_organisation_idx').on(table.organisationId),
    index('receipt_files_uploaded_by_idx').on(table.uploadedByUserId),
  ]
);

export const gridTransactions = pgTable(
  'grid_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    propertyId: uuid('property_id')
      .notNull()
      .references(() => properties.id, { onDelete: 'cascade' }),
    transactionType: gridTransactionTypeEnum('transaction_type').notNull(),
    amountKobo: integer('amount_kobo').notNull(),
    currency: text('currency').notNull().default('NGN'),
    kwh: doublePrecision('kwh'),
    periodStart: date('period_start', { mode: 'string' }).notNull(),
    periodEnd: date('period_end', { mode: 'string' }).notNull(),
    tariffSnapshotId: uuid('tariff_snapshot_id').references(() => tariffRates.id, {
      onDelete: 'restrict',
    }),
    tariffBreakdown: jsonb('tariff_breakdown').$type<TariffPeriodResolutionSnapshot>(),
    receiptFileId: uuid('receipt_file_id').references(() => receiptFiles.id, {
      onDelete: 'set null',
    }),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('grid_transactions_property_period_idx').on(table.propertyId, table.periodStart),
    index('grid_transactions_organisation_idx').on(table.organisationId),
    check('grid_transactions_period_order', sql`${table.periodEnd} >= ${table.periodStart}`),
  ]
);

export const generatorExpenses = pgTable(
  'generator_expenses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    propertyId: uuid('property_id')
      .notNull()
      .references(() => properties.id, { onDelete: 'cascade' }),
    expenseDate: date('expense_date', { mode: 'string' }).notNull(),
    fuelType: generatorFuelTypeEnum('fuel_type').notNull(),
    litres: doublePrecision('litres'),
    unitPriceKobo: integer('unit_price_kobo'),
    amountKobo: integer('amount_kobo').notNull(),
    currency: text('currency').notNull().default('NGN'),
    runtimeHours: doublePrecision('runtime_hours'),
    receiptFileId: uuid('receipt_file_id').references(() => receiptFiles.id, {
      onDelete: 'set null',
    }),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('generator_expenses_property_date_idx').on(table.propertyId, table.expenseDate),
    index('generator_expenses_organisation_idx').on(table.organisationId),
  ]
);
