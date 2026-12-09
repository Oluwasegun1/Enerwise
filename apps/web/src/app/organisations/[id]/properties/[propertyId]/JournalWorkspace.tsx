'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  GENERATOR_FUEL_TYPES,
  GRID_TRANSACTION_TYPES,
  type GeneratorFuelType,
  type GridTransactionType,
} from '@enerwise/contracts';
import {
  Banner,
  Button,
  DataValue,
  formatNairaFromKobo,
  Pill,
  SegmentedControl,
} from '@enerwise/ui';
import type {
  EnrichedGeneratorExpense,
  EnrichedGridTransaction,
  PropertyJournalView,
} from '@/server/services/journal-service';

function formatKoboRateToNaira(koboPerUnit: number | null): string | null {
  if (koboPerUnit === null || !Number.isFinite(koboPerUnit)) return null;
  return `₦${(koboPerUnit / 100).toFixed(1)}`;
}

export function JournalWorkspace({
  organisationId,
  propertyId,
  initialJournal,
  canWrite,
  defaultDate,
}: {
  organisationId: string;
  propertyId: string;
  initialJournal: PropertyJournalView;
  canWrite: boolean;
  defaultDate: string;
}) {
  const router = useRouter();

  // Filter state
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'grid' | 'generator'>('all');
  const [gridTypeFilter, setGridTypeFilter] = useState<string>('');
  const [fuelTypeFilter, setFuelTypeFilter] = useState<string>('');

  // Form switcher
  const [entryKind, setEntryKind] = useState<'grid' | 'generator'>('grid');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Grid form state
  const [gridType, setGridType] = useState<GridTransactionType>('token');
  const [gridAmountNaira, setGridAmountNaira] = useState('');
  const [gridKwh, setGridKwh] = useState('');
  const [periodStart, setPeriodStart] = useState(defaultDate);
  const [periodEnd, setPeriodEnd] = useState(defaultDate);
  const [gridNotes, setGridNotes] = useState('');
  const [gridReceiptFile, setGridReceiptFile] = useState<File | null>(null);

  // Generator form state
  const [expenseDate, setExpenseDate] = useState(defaultDate);
  const [fuelType, setFuelType] = useState<GeneratorFuelType>('diesel');
  const [litres, setLitres] = useState('');
  const [unitPriceNaira, setUnitPriceNaira] = useState('');
  const [genAmountNaira, setGenAmountNaira] = useState('');
  const [runtimeHours, setRuntimeHours] = useState('');
  const [genNotes, setGenNotes] = useState('');
  const [genReceiptFile, setGenReceiptFile] = useState<File | null>(null);

  async function uploadOptionalReceipt(file: File | null): Promise<string | null> {
    if (!file) return null;
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`/api/organisations/${organisationId}/receipts`, {
      method: 'POST',
      body: fd,
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      throw new Error(errBody?.error?.message ?? 'Receipt upload failed');
    }
    const payload = (await res.json()) as { receipt: { id: string } };
    return payload.receipt.id;
  }

  const handleGridSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const nairaNum = Number(gridAmountNaira);
    if (!Number.isFinite(nairaNum) || nairaNum === 0) {
      setFormError('Enter a valid Naira amount');
      return;
    }
    const amountKobo = Math.round(nairaNum * 100);
    const parsedKwh = gridKwh.trim() === '' ? null : Number(gridKwh);
    if (parsedKwh !== null && (!Number.isFinite(parsedKwh) || parsedKwh <= 0)) {
      setFormError('kWh must be positive when entered (or leave blank if unknown)');
      return;
    }

    setSubmitting(true);
    try {
      const receiptFileId = await uploadOptionalReceipt(gridReceiptFile);
      const res = await fetch(`/api/properties/${propertyId}/grid-transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionType: gridType,
          amountKobo,
          currency: 'NGN',
          kwh: parsedKwh,
          periodStart,
          periodEnd,
          receiptFileId,
          notes: gridNotes.trim() || null,
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setFormError(body?.error?.message ?? 'Could not save grid transaction');
        return;
      }

      setGridAmountNaira('');
      setGridKwh('');
      setGridNotes('');
      setGridReceiptFile(null);
      setFormSuccess('Grid transaction recorded with immutable tariff snapshot check.');
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save grid transaction');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGeneratorSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const nairaNum = Number(genAmountNaira);
    if (!Number.isFinite(nairaNum) || nairaNum <= 0) {
      setFormError('Enter a positive total amount in Naira');
      return;
    }
    const amountKobo = Math.round(nairaNum * 100);
    const parsedLitres = litres.trim() === '' ? null : Number(litres);
    const parsedUnitPriceKobo =
      unitPriceNaira.trim() === '' ? null : Math.round(Number(unitPriceNaira) * 100);
    const parsedRuntime = runtimeHours.trim() === '' ? null : Number(runtimeHours);

    setSubmitting(true);
    try {
      const receiptFileId = await uploadOptionalReceipt(genReceiptFile);
      const res = await fetch(`/api/properties/${propertyId}/generator-expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expenseDate,
          fuelType,
          litres: parsedLitres,
          unitPriceKobo: parsedUnitPriceKobo,
          amountKobo,
          currency: 'NGN',
          runtimeHours: parsedRuntime,
          receiptFileId,
          notes: genNotes.trim() || null,
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setFormError(body?.error?.message ?? 'Could not save generator expense');
        return;
      }

      setLitres('');
      setUnitPriceNaira('');
      setGenAmountNaira('');
      setRuntimeHours('');
      setGenNotes('');
      setGenReceiptFile(null);
      setFormSuccess('Generator expense recorded.');
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save generator expense');
    } finally {
      setSubmitting(false);
    }
  };

  // Client-side filtering over server-supplied journal entries
  const visibleSummaries = monthFilter
    ? initialJournal.monthlySummaries.filter((s) => s.month === monthFilter)
    : initialJournal.monthlySummaries;

  const visibleGrid: EnrichedGridTransaction[] =
    sourceFilter === 'generator'
      ? []
      : initialJournal.gridTransactions.filter((g) => {
          if (monthFilter && g.periodStart.slice(0, 7) !== monthFilter) return false;
          if (gridTypeFilter && g.transactionType !== gridTypeFilter) return false;
          return true;
        });

  const visibleGen: EnrichedGeneratorExpense[] =
    sourceFilter === 'grid'
      ? []
      : initialJournal.generatorExpenses.filter((e) => {
          if (monthFilter && e.expenseDate.slice(0, 7) !== monthFilter) return false;
          if (fuelTypeFilter && e.fuelType !== fuelTypeFilter) return false;
          return true;
        });

  return (
    <div className="stack" style={{ marginTop: 28, gap: 24 }}>
      <div>
        <h3>Monthly energy spend &amp; unit cost summary</h3>
        <p className="lead">
          Grouped by Africa/Lagos calendar month. Effective cost per kWh appears only when the kWh
          basis is known across that month&apos;s entries.
        </p>

        {visibleSummaries.length === 0 ? (
          <div className="empty" style={{ marginTop: 12 }}>
            <strong>No journal entries recorded yet</strong>
            <p>Add a grid bill, prepaid token receipt, or generator fuel expense below.</p>
          </div>
        ) : (
          visibleSummaries.map((summary) => (
            <div className="panel stack" key={summary.month} style={{ marginTop: 12 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <h4>Month · {summary.month}</h4>
                <span className="pillrow">
                  <Pill>{summary.gridEntryCount} grid</Pill>
                  <Pill>{summary.generatorEntryCount} generator</Pill>
                </span>
              </div>

              <div className="grid-auto" style={{ marginTop: 4 }}>
                <DataValue
                  label="Combined spend"
                  state={summary.combinedSpendKobo.state}
                  value={
                    summary.combinedSpendKobo.numericValue !== null
                      ? formatNairaFromKobo(Math.round(summary.combinedSpendKobo.numericValue))
                      : null
                  }
                  note="Grid + generator cash outlay"
                />
                <DataValue
                  label="Grid spend"
                  state={summary.gridSpendKobo.state}
                  value={
                    summary.gridSpendKobo.numericValue !== null
                      ? formatNairaFromKobo(Math.round(summary.gridSpendKobo.numericValue))
                      : null
                  }
                />
                <DataValue
                  label="Grid energy"
                  state={summary.gridKwh.state}
                  value={
                    summary.gridKwh.numericValue !== null
                      ? summary.gridKwh.numericValue.toFixed(1)
                      : null
                  }
                  unit="kWh"
                  unavailableReason={summary.gridKwh.unavailableReason}
                />
                <DataValue
                  label="Effective grid unit cost"
                  state={summary.effectiveGridCostKoboPerKwh.state}
                  value={formatKoboRateToNaira(summary.effectiveGridCostKoboPerKwh.numericValue)}
                  unit="/kWh"
                  unavailableReason={summary.effectiveGridCostKoboPerKwh.unavailableReason}
                />
                <DataValue
                  label="Generator spend"
                  state={summary.generatorSpendKobo.state}
                  value={
                    summary.generatorSpendKobo.numericValue !== null
                      ? formatNairaFromKobo(Math.round(summary.generatorSpendKobo.numericValue))
                      : null
                  }
                />
                <DataValue
                  label="Generator fuel"
                  state={summary.generatorLitres.state}
                  value={
                    summary.generatorLitres.numericValue !== null
                      ? summary.generatorLitres.numericValue.toFixed(1)
                      : null
                  }
                  unit="L"
                  unavailableReason={summary.generatorLitres.unavailableReason}
                />
                <DataValue
                  label="Generator runtime"
                  state={summary.generatorRuntimeHours.state}
                  value={
                    summary.generatorRuntimeHours.numericValue !== null
                      ? summary.generatorRuntimeHours.numericValue.toFixed(1)
                      : null
                  }
                  unit="h"
                  unavailableReason={summary.generatorRuntimeHours.unavailableReason}
                />
                <DataValue
                  label="Generator cost / hour"
                  state={summary.generatorCostKoboPerHour.state}
                  value={formatKoboRateToNaira(summary.generatorCostKoboPerHour.numericValue)}
                  unit="/h"
                  unavailableReason={summary.generatorCostKoboPerHour.unavailableReason}
                />
              </div>
            </div>
          ))
        )}
      </div>

      {canWrite ? (
        <div className="panel stack">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <h4>Record a journal entry</h4>
            <div>
              <span className="label" id="entry-kind-label" style={{ marginRight: 10 }}>
                Source
              </span>
              <SegmentedControl<'grid' | 'generator'>
                labelId="entry-kind-label"
                value={entryKind}
                onChange={setEntryKind}
                options={[
                  { value: 'grid', label: 'Grid bill / token' },
                  { value: 'generator', label: 'Generator expense' },
                ]}
              />
            </div>
          </div>

          {formError ? (
            <Banner variant="crit" title="Could not save">
              {formError}
            </Banner>
          ) : null}
          {formSuccess ? (
            <Banner variant="info" title="Recorded">
              {formSuccess}
            </Banner>
          ) : null}

          {entryKind === 'grid' ? (
            <form className="stack" onSubmit={handleGridSubmit} noValidate>
              <div className="grid-auto" style={{ marginTop: 4 }}>
                <div className="field">
                  <label htmlFor="gt-type">Entry type</label>
                  <select
                    id="gt-type"
                    value={gridType}
                    onChange={(e) => setGridType(e.target.value as GridTransactionType)}
                  >
                    {GRID_TRANSACTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <span className="hint">Prepaid token, postpaid bill, or billing adjustment.</span>
                </div>

                <div className="field">
                  <label htmlFor="gt-amount">Amount paid (₦)</label>
                  <input
                    id="gt-amount"
                    type="number"
                    step="0.01"
                    placeholder="e.g. 25000"
                    value={gridAmountNaira}
                    onChange={(e) => setGridAmountNaira(e.target.value)}
                  />
                  <span className="hint">Stored in integer kobo (NGN).</span>
                </div>

                <div className="field">
                  <label htmlFor="gt-kwh">Units received (kWh, optional)</label>
                  <input
                    id="gt-kwh"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Leave blank if not shown on receipt"
                    value={gridKwh}
                    onChange={(e) => setGridKwh(e.target.value)}
                  />
                  <span className="hint">
                    Needed for effective ₦/kWh; if blank, unit cost shows Unavailable.
                  </span>
                </div>

                <div className="field">
                  <label htmlFor="gt-start">Period start (YYYY-MM-DD)</label>
                  <input
                    id="gt-start"
                    type="text"
                    value={periodStart}
                    onChange={(e) => setPeriodStart(e.target.value)}
                  />
                  <span className="hint">Start of bill period or token usage window.</span>
                </div>

                <div className="field">
                  <label htmlFor="gt-end">Period end (YYYY-MM-DD)</label>
                  <input
                    id="gt-end"
                    type="text"
                    value={periodEnd}
                    onChange={(e) => setPeriodEnd(e.target.value)}
                  />
                  <span className="hint">
                    Mid-period tariff changes are pro-rated across start → end.
                  </span>
                </div>

                <div className="field">
                  <label htmlFor="gt-receipt">Receipt upload (PDF/JPEG/PNG/WebP, optional)</label>
                  <input
                    id="gt-receipt"
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) => setGridReceiptFile(e.target.files?.[0] ?? null)}
                  />
                  <span className="hint">Attached for record-keeping (max 5 MB, no OCR).</span>
                </div>
              </div>

              <div className="field">
                <label htmlFor="gt-notes">Notes (optional)</label>
                <input
                  id="gt-notes"
                  type="text"
                  value={gridNotes}
                  onChange={(e) => setGridNotes(e.target.value)}
                  placeholder="e.g. Meter token receipt #99412"
                />
              </div>

              <div className="btnrow">
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? 'Recording…' : 'Add grid entry'}
                </Button>
              </div>
            </form>
          ) : (
            <form className="stack" onSubmit={handleGeneratorSubmit} noValidate>
              <div className="grid-auto" style={{ marginTop: 4 }}>
                <div className="field">
                  <label htmlFor="ge-date">Date (YYYY-MM-DD)</label>
                  <input
                    id="ge-date"
                    type="text"
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                  />
                  <span className="hint">Purchase or service date in Africa/Lagos.</span>
                </div>

                <div className="field">
                  <label htmlFor="ge-fuel">Fuel / expense type</label>
                  <select
                    id="ge-fuel"
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value as GeneratorFuelType)}
                  >
                    {GENERATOR_FUEL_TYPES.map((f) => (
                      <option key={f} value={f}>
                        {f.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                  <span className="hint">Diesel, petrol, LPG, CNG, or maintenance only.</span>
                </div>

                <div className="field">
                  <label htmlFor="ge-litres">Litres (optional)</label>
                  <input
                    id="ge-litres"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="e.g. 50"
                    value={litres}
                    onChange={(e) => setLitres(e.target.value)}
                  />
                  <span className="hint">Fuel volume purchased.</span>
                </div>

                <div className="field">
                  <label htmlFor="ge-unit">Unit price (₦/L, optional)</label>
                  <input
                    id="ge-unit"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g. 1350"
                    value={unitPriceNaira}
                    onChange={(e) => setUnitPriceNaira(e.target.value)}
                  />
                  <span className="hint">Pump or delivery price per litre.</span>
                </div>

                <div className="field">
                  <label htmlFor="ge-amount">Total amount (₦)</label>
                  <input
                    id="ge-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g. 67500"
                    value={genAmountNaira}
                    onChange={(e) => setGenAmountNaira(e.target.value)}
                  />
                  <span className="hint">Total paid, stored in integer kobo.</span>
                </div>

                <div className="field">
                  <label htmlFor="ge-runtime">Runtime hours covered (optional)</label>
                  <input
                    id="ge-runtime"
                    type="number"
                    step="0.5"
                    min="0"
                    placeholder="e.g. 28"
                    value={runtimeHours}
                    onChange={(e) => setRuntimeHours(e.target.value)}
                  />
                  <span className="hint">Generator hour-meter delta if logged.</span>
                </div>

                <div className="field">
                  <label htmlFor="ge-receipt">Receipt upload (PDF/JPEG/PNG/WebP, optional)</label>
                  <input
                    id="ge-receipt"
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) => setGenReceiptFile(e.target.files?.[0] ?? null)}
                  />
                  <span className="hint">Attached for record-keeping (max 5 MB, no OCR).</span>
                </div>
              </div>

              <div className="field">
                <label htmlFor="ge-notes">Notes (optional)</label>
                <input
                  id="ge-notes"
                  type="text"
                  value={genNotes}
                  onChange={(e) => setGenNotes(e.target.value)}
                  placeholder="e.g. 2x25L kegs + oil filter"
                />
              </div>

              <div className="btnrow">
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? 'Recording…' : 'Add generator entry'}
                </Button>
              </div>
            </form>
          )}
        </div>
      ) : null}

      <div className="panel stack">
        <h4>Filter journal entries</h4>
        <div className="grid-auto" style={{ marginTop: 4 }}>
          <div className="field">
            <label htmlFor="flt-month">Month</label>
            <select
              id="flt-month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
            >
              <option value="">All months</option>
              {initialJournal.availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="flt-source">Source</label>
            <select
              id="flt-source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | 'grid' | 'generator')}
            >
              <option value="all">Grid &amp; generator</option>
              <option value="grid">Grid only</option>
              <option value="generator">Generator only</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="flt-grid-type">Grid entry type</label>
            <select
              id="flt-grid-type"
              value={gridTypeFilter}
              onChange={(e) => setGridTypeFilter(e.target.value)}
            >
              <option value="">All grid types</option>
              {GRID_TRANSACTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="flt-fuel">Generator fuel type</label>
            <select
              id="flt-fuel"
              value={fuelTypeFilter}
              onChange={(e) => setFuelTypeFilter(e.target.value)}
            >
              <option value="">All fuel types</option>
              {GENERATOR_FUEL_TYPES.map((f) => (
                <option key={f} value={f}>
                  {f.replace('_', ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {sourceFilter !== 'generator' ? (
        <div className="stack">
          <h3>Grid ledger ({visibleGrid.length})</h3>
          {visibleGrid.length === 0 ? (
            <div className="panel">
              <p>No grid entries match the active filters.</p>
            </div>
          ) : (
            visibleGrid.map((tx) => (
              <article className="panel stack" key={tx.id}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <strong>
                    {tx.periodStart} → {tx.periodEnd}
                  </strong>
                  <span className="pillrow">
                    <Pill>{tx.transactionType.toUpperCase()}</Pill>
                    {tx.tariffBreakdown?.status === 'verified' ? (
                      <Pill variant="ok">Tariff verified</Pill>
                    ) : tx.tariffBreakdown?.status === 'expired' ? (
                      <Pill variant="crit">Tariff expired</Pill>
                    ) : tx.tariffBreakdown?.status === 'missing' ? (
                      <Pill variant="crit">Tariff missing</Pill>
                    ) : (
                      <Pill variant="warn">Tariff unverified</Pill>
                    )}
                    {tx.receiptFileId ? (
                      <a
                        href={`/api/receipts/${tx.receiptFileId}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Receipt ({tx.receiptFilename ?? 'file'})
                      </a>
                    ) : null}
                  </span>
                </div>

                {tx.tariffBreakdown ? (
                  <p style={{ fontSize: 13, color: 'var(--ink-2)' }}>
                    {tx.tariffBreakdown.message}
                  </p>
                ) : null}

                <div className="grid-auto" style={{ marginTop: 4 }}>
                  <DataValue
                    size="sm"
                    label="Amount paid"
                    state="measured"
                    value={formatNairaFromKobo(tx.amountKobo)}
                  />
                  <DataValue
                    size="sm"
                    label="Energy"
                    state={tx.kwh !== null ? 'measured' : 'unavailable'}
                    value={tx.kwh !== null ? tx.kwh.toFixed(2) : null}
                    unit="kWh"
                    unavailableReason="kWh not entered on this transaction"
                  />
                  <DataValue
                    size="sm"
                    label="Effective cost / kWh"
                    state={tx.effectiveUnitCostKoboPerKwh.state}
                    value={formatKoboRateToNaira(tx.effectiveUnitCostKoboPerKwh.numericValue)}
                    unit="/kWh"
                    unavailableReason={tx.effectiveUnitCostKoboPerKwh.unavailableReason}
                  />
                  <DataValue
                    size="sm"
                    label="Expected charge at tariff"
                    state={
                      tx.expectedTariffChargeKobo.chargeKobo !== null ? 'estimated' : 'unavailable'
                    }
                    value={
                      tx.expectedTariffChargeKobo.chargeKobo !== null
                        ? formatNairaFromKobo(tx.expectedTariffChargeKobo.chargeKobo)
                        : null
                    }
                    unavailableReason={
                      tx.expectedTariffChargeKobo.reason ?? 'Tariff or kWh unavailable'
                    }
                  />
                </div>
                {tx.notes ? <p style={{ fontSize: 13 }}>{tx.notes}</p> : null}
              </article>
            ))
          )}
        </div>
      ) : null}

      {sourceFilter !== 'grid' ? (
        <div className="stack">
          <h3>Generator ledger ({visibleGen.length})</h3>
          {visibleGen.length === 0 ? (
            <div className="panel">
              <p>No generator expenses match the active filters.</p>
            </div>
          ) : (
            visibleGen.map((exp) => (
              <article className="panel stack" key={exp.id}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <strong>{exp.expenseDate}</strong>
                  <span className="pillrow">
                    <Pill>{exp.fuelType.replace('_', ' ').toUpperCase()}</Pill>
                    {exp.receiptFileId ? (
                      <a
                        href={`/api/receipts/${exp.receiptFileId}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Receipt ({exp.receiptFilename ?? 'file'})
                      </a>
                    ) : null}
                  </span>
                </div>

                <div className="grid-auto" style={{ marginTop: 4 }}>
                  <DataValue
                    size="sm"
                    label="Expense amount"
                    state="measured"
                    value={formatNairaFromKobo(exp.amountKobo)}
                  />
                  <DataValue
                    size="sm"
                    label="Fuel volume"
                    state={exp.litres !== null ? 'measured' : 'unavailable'}
                    value={exp.litres !== null ? exp.litres.toFixed(1) : null}
                    unit="L"
                    unavailableReason={
                      exp.fuelType === 'maintenance_only'
                        ? 'Maintenance-only entry'
                        : 'Litres not entered'
                    }
                  />
                  <DataValue
                    size="sm"
                    label="Runtime covered"
                    state={exp.runtimeHours !== null ? 'measured' : 'unavailable'}
                    value={exp.runtimeHours !== null ? exp.runtimeHours.toFixed(1) : null}
                    unit="h"
                    unavailableReason="Runtime hours not entered"
                  />
                  <DataValue
                    size="sm"
                    label="Cost / runtime hour"
                    state={exp.effectiveCostKoboPerHour.state}
                    value={formatKoboRateToNaira(exp.effectiveCostKoboPerHour.numericValue)}
                    unit="/h"
                    unavailableReason={exp.effectiveCostKoboPerHour.unavailableReason}
                  />
                </div>
                {exp.notes ? <p style={{ fontSize: 13 }}>{exp.notes}</p> : null}
              </article>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
