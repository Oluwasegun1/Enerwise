import {
  CreateGeneratorExpenseInputSchema,
  CreateGridTransactionInputSchema,
  JournalFilterSchema,
} from '@enerwise/contracts';
import { desc, eq } from 'drizzle-orm';
import { requireOrganisationAccess } from '../access/permissions';
import type { AuthenticatedActor } from '../auth/sessions';
import type { AppDatabase } from '../db/client';
import { generatorExpenses, gridTransactions, receiptFiles } from '../db/schema';
import { ValidationError } from '../errors';
import {
  buildMonthlyJournalSummaries,
  evaluateEntryEffectiveUnitCost,
  type EvaluatedMetric,
  type MonthlyJournalSummary,
} from '../journal/summary';
import { calculateExpectedTariffChargeKobo } from '../tariffs/resolver';
import { getPropertyForActor } from './property-service';
import { verifyReceiptBelongsToOrganisation } from './receipt-service';
import { resolvePropertyTariffForPeriod } from './tariff-service';

export interface EnrichedGridTransaction {
  readonly id: string;
  readonly propertyId: string;
  readonly organisationId: string;
  readonly transactionType: 'bill' | 'token' | 'adjustment';
  readonly amountKobo: number;
  readonly currency: string;
  readonly kwh: number | null;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly tariffSnapshotId: string | null;
  readonly tariffBreakdown: (typeof gridTransactions.$inferSelect)['tariffBreakdown'];
  readonly effectiveUnitCostKoboPerKwh: EvaluatedMetric;
  readonly expectedTariffChargeKobo: { chargeKobo: number | null; reason: string | null };
  readonly receiptFileId: string | null;
  readonly receiptFilename: string | null;
  readonly notes: string | null;
  readonly createdAt: Date;
}

export interface EnrichedGeneratorExpense {
  readonly id: string;
  readonly propertyId: string;
  readonly organisationId: string;
  readonly expenseDate: string;
  readonly fuelType: 'diesel' | 'petrol' | 'lpg' | 'cng' | 'maintenance_only';
  readonly litres: number | null;
  readonly unitPriceKobo: number | null;
  readonly amountKobo: number;
  readonly currency: string;
  readonly runtimeHours: number | null;
  readonly effectiveCostKoboPerHour: EvaluatedMetric;
  readonly receiptFileId: string | null;
  readonly receiptFilename: string | null;
  readonly notes: string | null;
  readonly createdAt: Date;
}

export interface PropertyJournalView {
  readonly monthlySummaries: readonly MonthlyJournalSummary[];
  readonly gridTransactions: readonly EnrichedGridTransaction[];
  readonly generatorExpenses: readonly EnrichedGeneratorExpense[];
  readonly availableMonths: readonly string[];
}

function enrichGridRow(
  row: typeof gridTransactions.$inferSelect,
  receiptFilename: string | null
): EnrichedGridTransaction {
  return {
    id: row.id,
    propertyId: row.propertyId,
    organisationId: row.organisationId,
    transactionType: row.transactionType,
    amountKobo: row.amountKobo,
    currency: row.currency,
    kwh: row.kwh,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    tariffSnapshotId: row.tariffSnapshotId,
    tariffBreakdown: row.tariffBreakdown,
    effectiveUnitCostKoboPerKwh: evaluateEntryEffectiveUnitCost({
      amountKobo: row.amountKobo,
      kwh: row.kwh,
    }),
    expectedTariffChargeKobo: calculateExpectedTariffChargeKobo(row.kwh, row.tariffBreakdown),
    receiptFileId: row.receiptFileId,
    receiptFilename,
    notes: row.notes,
    createdAt: row.createdAt,
  };
}

function enrichGeneratorRow(
  row: typeof generatorExpenses.$inferSelect,
  receiptFilename: string | null
): EnrichedGeneratorExpense {
  const effectiveCostKoboPerHour: EvaluatedMetric =
    row.runtimeHours !== null && row.runtimeHours > 0
      ? { state: 'measured', numericValue: row.amountKobo / row.runtimeHours }
      : {
          state: 'unavailable',
          numericValue: null,
          unavailableReason: 'Runtime hours not entered',
        };

  return {
    id: row.id,
    propertyId: row.propertyId,
    organisationId: row.organisationId,
    expenseDate: row.expenseDate,
    fuelType: row.fuelType,
    litres: row.litres,
    unitPriceKobo: row.unitPriceKobo,
    amountKobo: row.amountKobo,
    currency: row.currency,
    runtimeHours: row.runtimeHours,
    effectiveCostKoboPerHour,
    receiptFileId: row.receiptFileId,
    receiptFilename,
    notes: row.notes,
    createdAt: row.createdAt,
  };
}

export async function createGridTransactionForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  propertyId: string,
  rawInput: unknown
): Promise<EnrichedGridTransaction> {
  const property = await getPropertyForActor(db, actor, propertyId);
  await requireOrganisationAccess(db, actor, property.organisationId, 'write');

  const parsed = CreateGridTransactionInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid grid transaction input');
  }

  if (parsed.data.receiptFileId) {
    await verifyReceiptBelongsToOrganisation(
      db,
      parsed.data.receiptFileId,
      property.organisationId
    );
  }

  const tariffResolution = await resolvePropertyTariffForPeriod(
    db,
    property.id,
    parsed.data.periodStart,
    parsed.data.periodEnd
  );

  const [created] = await db
    .insert(gridTransactions)
    .values({
      organisationId: property.organisationId,
      propertyId: property.id,
      transactionType: parsed.data.transactionType,
      amountKobo: parsed.data.amountKobo,
      currency: parsed.data.currency,
      kwh: parsed.data.kwh ?? null,
      periodStart: parsed.data.periodStart,
      periodEnd: parsed.data.periodEnd,
      tariffSnapshotId: tariffResolution.primarySnapshotId,
      tariffBreakdown: {
        status: tariffResolution.status,
        message: tariffResolution.message,
        totalDays: tariffResolution.totalDays,
        weightedRateKoboPerKwh: tariffResolution.weightedRateKoboPerKwh,
        slices: tariffResolution.slices,
      },
      receiptFileId: parsed.data.receiptFileId ?? null,
      notes: parsed.data.notes ?? null,
    })
    .returning();

  if (!created) {
    throw new Error('Failed to create grid transaction');
  }

  return enrichGridRow(created, null);
}

export async function createGeneratorExpenseForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  propertyId: string,
  rawInput: unknown
): Promise<EnrichedGeneratorExpense> {
  const property = await getPropertyForActor(db, actor, propertyId);
  await requireOrganisationAccess(db, actor, property.organisationId, 'write');

  const parsed = CreateGeneratorExpenseInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid generator expense input');
  }

  if (parsed.data.receiptFileId) {
    await verifyReceiptBelongsToOrganisation(
      db,
      parsed.data.receiptFileId,
      property.organisationId
    );
  }

  const [created] = await db
    .insert(generatorExpenses)
    .values({
      organisationId: property.organisationId,
      propertyId: property.id,
      expenseDate: parsed.data.expenseDate,
      fuelType: parsed.data.fuelType,
      litres: parsed.data.litres ?? null,
      unitPriceKobo: parsed.data.unitPriceKobo ?? null,
      amountKobo: parsed.data.amountKobo,
      currency: parsed.data.currency,
      runtimeHours: parsed.data.runtimeHours ?? null,
      receiptFileId: parsed.data.receiptFileId ?? null,
      notes: parsed.data.notes ?? null,
    })
    .returning();

  if (!created) {
    throw new Error('Failed to create generator expense');
  }

  return enrichGeneratorRow(created, null);
}

export async function getPropertyJournalForActor(
  db: AppDatabase,
  actor: AuthenticatedActor,
  propertyId: string,
  rawFilter?: unknown
): Promise<PropertyJournalView> {
  const property = await getPropertyForActor(db, actor, propertyId);

  const parsedFilter = JournalFilterSchema.safeParse(rawFilter ?? {});
  if (!parsedFilter.success) {
    throw new ValidationError(parsedFilter.error.issues[0]?.message ?? 'Invalid journal filters');
  }
  const filter = parsedFilter.data;

  const [allGridRows, allGenRows] = await Promise.all([
    db
      .select({
        tx: gridTransactions,
        receiptFilename: receiptFiles.originalFilename,
      })
      .from(gridTransactions)
      .leftJoin(receiptFiles, eq(gridTransactions.receiptFileId, receiptFiles.id))
      .where(eq(gridTransactions.propertyId, property.id))
      .orderBy(desc(gridTransactions.periodStart), desc(gridTransactions.createdAt)),
    db
      .select({
        exp: generatorExpenses,
        receiptFilename: receiptFiles.originalFilename,
      })
      .from(generatorExpenses)
      .leftJoin(receiptFiles, eq(generatorExpenses.receiptFileId, receiptFiles.id))
      .where(eq(generatorExpenses.propertyId, property.id))
      .orderBy(desc(generatorExpenses.expenseDate), desc(generatorExpenses.createdAt)),
  ]);

  const allSummaries = buildMonthlyJournalSummaries({
    gridEntries: allGridRows.map((r) => r.tx),
    generatorEntries: allGenRows.map((r) => r.exp),
  });
  const availableMonths = allSummaries.map((s) => s.month);

  const filteredSummaries = filter.month
    ? allSummaries.filter((s) => s.month === filter.month)
    : allSummaries;

  const filteredGrid =
    filter.source === 'generator'
      ? []
      : allGridRows
          .filter((r) => {
            if (filter.month && r.tx.periodStart.slice(0, 7) !== filter.month) return false;
            if (filter.gridType && r.tx.transactionType !== filter.gridType) return false;
            return true;
          })
          .map((r) => enrichGridRow(r.tx, r.receiptFilename ?? null));

  const filteredGenerator =
    filter.source === 'grid'
      ? []
      : allGenRows
          .filter((r) => {
            if (filter.month && r.exp.expenseDate.slice(0, 7) !== filter.month) return false;
            if (filter.fuelType && r.exp.fuelType !== filter.fuelType) return false;
            return true;
          })
          .map((r) => enrichGeneratorRow(r.exp, r.receiptFilename ?? null));

  return {
    monthlySummaries: filteredSummaries,
    gridTransactions: filteredGrid,
    generatorExpenses: filteredGenerator,
    availableMonths,
  };
}
