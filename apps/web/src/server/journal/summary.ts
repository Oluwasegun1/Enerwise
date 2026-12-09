import type { DataState } from '@enerwise/contracts';

export interface GridJournalEntryLike {
  readonly id: string;
  readonly transactionType: 'bill' | 'token' | 'adjustment';
  readonly amountKobo: number;
  readonly kwh: number | null;
  readonly periodStart: string;
  readonly periodEnd: string;
}

export interface GeneratorJournalEntryLike {
  readonly id: string;
  readonly expenseDate: string;
  readonly fuelType: 'diesel' | 'petrol' | 'lpg' | 'cng' | 'maintenance_only';
  readonly litres: number | null;
  readonly amountKobo: number;
  readonly runtimeHours: number | null;
}

export interface EvaluatedMetric {
  readonly state: DataState;
  readonly numericValue: number | null;
  readonly unavailableReason?: string;
}

export interface MonthlyJournalSummary {
  readonly month: string;
  readonly gridEntryCount: number;
  readonly generatorEntryCount: number;
  readonly gridSpendKobo: EvaluatedMetric;
  readonly gridKwh: EvaluatedMetric;
  readonly effectiveGridCostKoboPerKwh: EvaluatedMetric;
  readonly generatorSpendKobo: EvaluatedMetric;
  readonly generatorLitres: EvaluatedMetric;
  readonly generatorRuntimeHours: EvaluatedMetric;
  readonly generatorCostKoboPerHour: EvaluatedMetric;
  readonly combinedSpendKobo: EvaluatedMetric;
}

/**
 * Computes effective unit cost (kobo/kWh) for a single grid transaction.
 * Never infers unit cost when kWh is missing or non-positive.
 */
export function evaluateEntryEffectiveUnitCost(entry: {
  amountKobo: number;
  kwh: number | null;
}): EvaluatedMetric {
  if (entry.kwh === null || entry.kwh <= 0) {
    return {
      state: 'unavailable',
      numericValue: null,
      unavailableReason: 'kWh not entered on this transaction',
    };
  }
  return {
    state: 'measured',
    numericValue: entry.amountKobo / entry.kwh,
  };
}

/**
 * Builds monthly summaries (YYYY-MM in property local calendar) from grid and generator entries.
 * Effective cost per kWh is reported ONLY when every grid bill/token in that month has a known kWh basis.
 */
export function buildMonthlyJournalSummaries(params: {
  gridEntries: readonly GridJournalEntryLike[];
  generatorEntries: readonly GeneratorJournalEntryLike[];
}): MonthlyJournalSummary[] {
  const months = new Set<string>();
  for (const g of params.gridEntries) {
    months.add(g.periodStart.slice(0, 7));
  }
  for (const e of params.generatorEntries) {
    months.add(e.expenseDate.slice(0, 7));
  }

  const sortedMonths = [...months].sort((a, b) => b.localeCompare(a));

  return sortedMonths.map((month) => {
    const gridInMonth = params.gridEntries.filter((g) => g.periodStart.slice(0, 7) === month);
    const genInMonth = params.generatorEntries.filter((e) => e.expenseDate.slice(0, 7) === month);

    const gridSpendTotal = gridInMonth.reduce((sum, g) => sum + g.amountKobo, 0);
    const gridSpendKobo: EvaluatedMetric =
      gridInMonth.length === 0
        ? { state: 'measured', numericValue: 0 }
        : { state: 'measured', numericValue: gridSpendTotal };

    // Only require kWh on bills/tokens; pure adjustments without kWh adjust spend on known kWh
    const billsAndTokens = gridInMonth.filter((g) => g.transactionType !== 'adjustment');
    const missingKwhCount = billsAndTokens.filter((g) => g.kwh === null || g.kwh <= 0).length;
    const totalKwh = gridInMonth.reduce((sum, g) => sum + (g.kwh ?? 0), 0);

    let gridKwh: EvaluatedMetric;
    let effectiveGridCostKoboPerKwh: EvaluatedMetric;

    if (gridInMonth.length === 0) {
      gridKwh = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: 'No grid transactions recorded in this month',
      };
      effectiveGridCostKoboPerKwh = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: 'No grid kWh recorded in this month',
      };
    } else if (missingKwhCount > 0) {
      gridKwh = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: `kWh missing on ${missingKwhCount} of ${billsAndTokens.length} bill/token entries`,
      };
      effectiveGridCostKoboPerKwh = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: `kWh missing on ${missingKwhCount} of ${billsAndTokens.length} bill/token entries`,
      };
    } else if (totalKwh <= 0) {
      gridKwh = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: 'kWh not entered',
      };
      effectiveGridCostKoboPerKwh = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: 'kWh basis is zero or not entered',
      };
    } else {
      gridKwh = { state: 'measured', numericValue: totalKwh };
      effectiveGridCostKoboPerKwh = {
        state: 'measured',
        numericValue: gridSpendTotal / totalKwh,
      };
    }

    const genSpendTotal = genInMonth.reduce((sum, e) => sum + e.amountKobo, 0);
    const generatorSpendKobo: EvaluatedMetric = {
      state: 'measured',
      numericValue: genSpendTotal,
    };

    const fuelEntries = genInMonth.filter((e) => e.fuelType !== 'maintenance_only');
    const missingLitres = fuelEntries.filter((e) => e.litres === null || e.litres <= 0).length;
    const totalLitres = fuelEntries.reduce((sum, e) => sum + (e.litres ?? 0), 0);

    let generatorLitres: EvaluatedMetric;
    if (fuelEntries.length === 0) {
      generatorLitres = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: 'No fuel purchases recorded in this month',
      };
    } else if (missingLitres > 0) {
      generatorLitres = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: `Litres missing on ${missingLitres} of ${fuelEntries.length} fuel entries`,
      };
    } else {
      generatorLitres = { state: 'measured', numericValue: totalLitres };
    }

    const missingRuntime = genInMonth.filter(
      (e) => e.runtimeHours === null || e.runtimeHours <= 0
    ).length;
    const totalRuntime = genInMonth.reduce((sum, e) => sum + (e.runtimeHours ?? 0), 0);

    let generatorRuntimeHours: EvaluatedMetric;
    let generatorCostKoboPerHour: EvaluatedMetric;
    if (genInMonth.length === 0) {
      generatorRuntimeHours = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: 'No generator entries in this month',
      };
      generatorCostKoboPerHour = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: 'No generator runtime recorded in this month',
      };
    } else if (missingRuntime > 0 || totalRuntime <= 0) {
      generatorRuntimeHours = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: 'Runtime hours not entered on all generator expenses',
      };
      generatorCostKoboPerHour = {
        state: 'unavailable',
        numericValue: null,
        unavailableReason: 'Runtime hours not entered on all generator expenses',
      };
    } else {
      generatorRuntimeHours = { state: 'measured', numericValue: totalRuntime };
      generatorCostKoboPerHour = {
        state: 'measured',
        numericValue: genSpendTotal / totalRuntime,
      };
    }

    return {
      month,
      gridEntryCount: gridInMonth.length,
      generatorEntryCount: genInMonth.length,
      gridSpendKobo,
      gridKwh,
      effectiveGridCostKoboPerKwh,
      generatorSpendKobo,
      generatorLitres,
      generatorRuntimeHours,
      generatorCostKoboPerHour,
      combinedSpendKobo: {
        state: 'measured',
        numericValue: gridSpendTotal + genSpendTotal,
      },
    };
  });
}
