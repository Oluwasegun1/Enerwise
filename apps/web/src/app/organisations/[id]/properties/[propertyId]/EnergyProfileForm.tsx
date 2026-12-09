'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  BILLING_FREQUENCIES,
  CUSTOMER_CLASSES,
  GENERATOR_USES,
  METER_TYPES,
  STRICT_TARIFF_BANDS,
  UpsertEnergyProfileInputSchema,
  type BillingFrequency,
  type CustomerClass,
  type GeneratorUse,
  type MeterType,
  type StrictTariffBand,
} from '@enerwise/contracts';
import { Banner, Button } from '@enerwise/ui';

export interface DiscoChoice {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
}

export interface InitialEnergyProfile {
  readonly discoId: string;
  readonly band: StrictTariffBand;
  readonly customerClass: CustomerClass;
  readonly meterType: MeterType;
  readonly billingFrequency: BillingFrequency;
  readonly averageSupplyHoursPerDay: number;
  readonly generatorUse: GeneratorUse;
}

export function EnergyProfileForm({
  propertyId,
  discos,
  initialProfile,
  canWrite,
}: {
  propertyId: string;
  discos: readonly DiscoChoice[];
  initialProfile: InitialEnergyProfile | null;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [discoId, setDiscoId] = useState(initialProfile?.discoId ?? discos[0]?.id ?? '');
  const [band, setBand] = useState<StrictTariffBand>(initialProfile?.band ?? 'B');
  const [customerClass, setCustomerClass] = useState<CustomerClass>(
    initialProfile?.customerClass ?? 'residential'
  );
  const [meterType, setMeterType] = useState<MeterType>(initialProfile?.meterType ?? 'prepaid');
  const [billingFrequency, setBillingFrequency] = useState<BillingFrequency>(
    initialProfile?.billingFrequency ?? 'per_token'
  );
  const [averageSupplyHours, setAverageSupplyHours] = useState(
    String(initialProfile?.averageSupplyHoursPerDay ?? 12)
  );
  const [generatorUse, setGeneratorUse] = useState<GeneratorUse>(
    initialProfile?.generatorUse ?? 'backup'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSavedMessage(null);

    const parsed = UpsertEnergyProfileInputSchema.safeParse({
      discoId,
      band,
      customerClass,
      meterType,
      billingFrequency,
      averageSupplyHoursPerDay: Number(averageSupplyHours),
      generatorUse,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Check energy profile fields');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/properties/${propertyId}/energy-profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setErrorMessage(body?.error?.message ?? 'Could not save energy profile');
        return;
      }

      setSavedMessage('Energy profile saved and tariff status updated.');
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="panel stack" onSubmit={handleSubmit} noValidate>
      <h4>Energy profile</h4>
      {errorMessage ? (
        <Banner variant="crit" title="Check input">
          {errorMessage}
        </Banner>
      ) : null}
      {savedMessage ? (
        <Banner variant="info" title="Saved">
          {savedMessage}
        </Banner>
      ) : null}

      <div className="grid-auto" style={{ marginTop: 4 }}>
        <div className="field">
          <label htmlFor="ep-disco">Distribution company (DisCo)</label>
          <select
            id="ep-disco"
            value={discoId}
            disabled={!canWrite}
            onChange={(e) => setDiscoId(e.target.value)}
          >
            {discos.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.shortName})
              </option>
            ))}
          </select>
          <span className="hint">
            Why we ask: determines which distribution company&apos;s versioned tariff schedule
            applies to your grid bills.
          </span>
        </div>

        <div className="field">
          <label htmlFor="ep-band">Tariff band</label>
          <select
            id="ep-band"
            value={band}
            disabled={!canWrite}
            onChange={(e) => setBand(e.target.value as StrictTariffBand)}
          >
            {STRICT_TARIFF_BANDS.map((b) => (
              <option key={b} value={b}>
                Band {b}
              </option>
            ))}
          </select>
          <span className="hint">
            Why we ask: NERC service bands set regulated supply hours and per-kWh tariff rates.
          </span>
        </div>

        <div className="field">
          <label htmlFor="ep-class">Customer class</label>
          <select
            id="ep-class"
            value={customerClass}
            disabled={!canWrite}
            onChange={(e) => setCustomerClass(e.target.value as CustomerClass)}
          >
            {CUSTOMER_CLASSES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <span className="hint">
            Why we ask: DisCo tariff schedules separate residential, commercial, and industrial
            rates.
          </span>
        </div>

        <div className="field">
          <label htmlFor="ep-meter">Meter type</label>
          <select
            id="ep-meter"
            value={meterType}
            disabled={!canWrite}
            onChange={(e) => setMeterType(e.target.value as MeterType)}
          >
            {METER_TYPES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <span className="hint">
            Why we ask: tells us whether your grid entries come from prepaid token vends, postpaid
            bills, or unmetered estimated billing.
          </span>
        </div>

        <div className="field">
          <label htmlFor="ep-freq">Billing frequency</label>
          <select
            id="ep-freq"
            value={billingFrequency}
            disabled={!canWrite}
            onChange={(e) => setBillingFrequency(e.target.value as BillingFrequency)}
          >
            {BILLING_FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {f.replace('_', ' ')}
              </option>
            ))}
          </select>
          <span className="hint">
            Why we ask: helps group your grid spend and highlight missing billing periods.
          </span>
        </div>

        <div className="field">
          <label htmlFor="ep-hours">Average grid supply hours/day</label>
          <input
            id="ep-hours"
            type="number"
            min={0}
            max={24}
            step={0.5}
            disabled={!canWrite}
            value={averageSupplyHours}
            onChange={(e) => setAverageSupplyHours(e.target.value)}
          />
          <span className="hint">
            Why we ask: estimates how many outage hours per day backup power or solar/battery must
            cover.
          </span>
        </div>

        <div className="field">
          <label htmlFor="ep-gen">Generator use</label>
          <select
            id="ep-gen"
            value={generatorUse}
            disabled={!canWrite}
            onChange={(e) => setGeneratorUse(e.target.value as GeneratorUse)}
          >
            {GENERATOR_USES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <span className="hint">
            Why we ask: shapes baseline fuel and runtime comparisons against solar and hybrid
            options.
          </span>
        </div>
      </div>

      {canWrite ? (
        <div className="btnrow">
          <Button type="submit" variant="primary" disabled={submitting || discos.length === 0}>
            {submitting ? 'Saving profile…' : 'Save energy profile'}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
