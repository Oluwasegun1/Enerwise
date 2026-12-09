'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  CreateVerifiedTariffRateInputSchema,
  CUSTOMER_CLASSES,
  STRICT_TARIFF_BANDS,
  type CustomerClass,
  type StrictTariffBand,
} from '@enerwise/contracts';
import { Banner, Button } from '@enerwise/ui';

export interface DiscoOption {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
}

export function AdminTariffForm({ discos }: { discos: readonly DiscoOption[] }) {
  const router = useRouter();
  const [discoId, setDiscoId] = useState(discos[0]?.id ?? '');
  const [band, setBand] = useState<StrictTariffBand>('A');
  const [customerClass, setCustomerClass] = useState<CustomerClass>('residential');
  const [rateNairaPerKwh, setRateNairaPerKwh] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('2026-01-01');
  const [effectiveTo, setEffectiveTo] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const nairaFloat = Number(rateNairaPerKwh);
    if (!Number.isFinite(nairaFloat) || nairaFloat <= 0) {
      setErrorMessage('Enter a positive rate in Naira per kWh (e.g. 209.50)');
      return;
    }

    const rateKoboPerKwh = Math.round(nairaFloat * 100);
    const parsed = CreateVerifiedTariffRateInputSchema.safeParse({
      discoId,
      band,
      customerClass,
      rateKoboPerKwh,
      effectiveFrom,
      effectiveTo: effectiveTo.trim() ? effectiveTo.trim() : null,
      sourceUrl: sourceUrl.trim(),
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Check tariff inputs');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/admin/tariffs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setErrorMessage(body?.error?.message ?? 'Could not append verified tariff version');
        return;
      }

      const body = (await response.json()) as { tariffRate: { version: number } };
      setSuccessMessage(
        `Appended verified tariff version v${body.tariffRate.version}. Prior versions remain immutable.`
      );
      setRateNairaPerKwh('');
      setSourceUrl('');
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="panel stack" onSubmit={handleSubmit} noValidate>
      <h4>Append verified tariff rate version</h4>
      {errorMessage ? (
        <Banner variant="crit" title="Validation error">
          {errorMessage}
        </Banner>
      ) : null}
      {successMessage ? (
        <Banner variant="info" title="Saved">
          {successMessage}
        </Banner>
      ) : null}

      <div className="grid-auto" style={{ marginTop: 4 }}>
        <div className="field">
          <label htmlFor="admin-disco">Distribution company</label>
          <select id="admin-disco" value={discoId} onChange={(e) => setDiscoId(e.target.value)}>
            {discos.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.shortName})
              </option>
            ))}
          </select>
          <span className="hint">The DisCo whose NERC tariff order is being recorded.</span>
        </div>

        <div className="field">
          <label htmlFor="admin-band">Service band</label>
          <select
            id="admin-band"
            value={band}
            onChange={(e) => setBand(e.target.value as StrictTariffBand)}
          >
            {STRICT_TARIFF_BANDS.map((b) => (
              <option key={b} value={b}>
                Band {b}
              </option>
            ))}
          </select>
          <span className="hint">NERC service band (A through E).</span>
        </div>

        <div className="field">
          <label htmlFor="admin-class">Customer class</label>
          <select
            id="admin-class"
            value={customerClass}
            onChange={(e) => setCustomerClass(e.target.value as CustomerClass)}
          >
            {CUSTOMER_CLASSES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <span className="hint">Residential, commercial, or industrial schedule.</span>
        </div>

        <div className="field">
          <label htmlFor="admin-rate">Verified rate (₦ per kWh)</label>
          <input
            id="admin-rate"
            type="number"
            step="0.01"
            min="0.01"
            placeholder="e.g. 209.50"
            value={rateNairaPerKwh}
            onChange={(e) => setRateNairaPerKwh(e.target.value)}
          />
          <span className="hint">Converted at the edge and stored as integer kobo/kWh.</span>
        </div>

        <div className="field">
          <label htmlFor="admin-from">Effective from (YYYY-MM-DD)</label>
          <input
            id="admin-from"
            type="text"
            placeholder="2026-06-16"
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value)}
          />
          <span className="hint">First calendar day (Africa/Lagos) this rate version applies.</span>
        </div>

        <div className="field">
          <label htmlFor="admin-to">Effective to (optional YYYY-MM-DD)</label>
          <input
            id="admin-to"
            type="text"
            placeholder="Leave blank if open-ended"
            value={effectiveTo}
            onChange={(e) => setEffectiveTo(e.target.value)}
          />
          <span className="hint">Set when an order has a known sunset date.</span>
        </div>
      </div>

      <div className="field">
        <label htmlFor="admin-source">Official source URL</label>
        <input
          id="admin-source"
          type="text"
          placeholder="https://nerc.gov.ng/..."
          value={sourceUrl}
          onChange={(e) => setSourceUrl(e.target.value)}
        />
        <span className="hint">
          Required for verified rates so customers can inspect the published NERC or DisCo order.
        </span>
      </div>

      <div className="btnrow">
        <Button type="submit" variant="primary" disabled={submitting || discos.length === 0}>
          {submitting ? 'Appending version…' : 'Append verified version'}
        </Button>
      </div>
    </form>
  );
}
