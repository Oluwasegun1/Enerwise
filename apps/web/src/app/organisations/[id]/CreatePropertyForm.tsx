'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  createDefaultOperatingHours,
  CreatePropertyInputSchema,
  type OrganisationType,
  type PropertyType,
  type TariffBand,
} from '@enerwise/contracts';
import { Banner, Button } from '@enerwise/ui';

const PROPERTY_TYPE_OPTIONS: readonly { value: PropertyType; label: string }[] = [
  { value: 'residential_detached', label: 'Residential · Detached / Duplex' },
  { value: 'residential_apartment', label: 'Residential · Flat / Apartment' },
  { value: 'commercial_office', label: 'Commercial · Office' },
  { value: 'commercial_retail', label: 'Commercial · Shop / Retail' },
  { value: 'light_industrial', label: 'Light industrial / Workshop' },
  { value: 'other', label: 'Other' },
];

const DISCO_OPTIONS = [
  'Ikeja Electric',
  'Eko Electricity Distribution Company',
  'Abuja Electricity Distribution Company',
  'Ibadan Electricity Distribution Company',
  'Benin Electricity Distribution Company',
  'Enugu Electricity Distribution Company',
  'Port Harcourt Electricity Distribution Company',
  'Other / Unknown',
] as const;

const BAND_OPTIONS: readonly TariffBand[] = ['A', 'B', 'C', 'D', 'E', 'unknown'];

export function CreatePropertyForm({
  organisationId,
  organisationType,
}: {
  organisationId: string;
  organisationType: OrganisationType;
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [propertyType, setPropertyType] = useState<PropertyType>(
    organisationType === 'household' ? 'residential_detached' : 'commercial_office'
  );
  const [stateName, setStateName] = useState('Lagos');
  const [lgaOrArea, setLgaOrArea] = useState('');
  const [schedulePreset, setSchedulePreset] = useState<'household' | 'business'>(
    organisationType === 'household' ? 'household' : 'business'
  );
  const [disco, setDisco] = useState<string>(DISCO_OPTIONS[0]);
  const [tariffBand, setTariffBand] = useState<TariffBand>('B');
  const [averageHoursPerDay, setAverageHoursPerDay] = useState('12');
  const [typicalOutageNotes, setTypicalOutageNotes] = useState('');
  const [roofNotes, setRoofNotes] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const payloadCandidate = {
      name,
      propertyType,
      coarseLocation: {
        state: stateName,
        lgaOrArea,
      },
      timezone: 'Africa/Lagos',
      operatingHours: createDefaultOperatingHours(schedulePreset),
      gridAvailability: {
        disco,
        tariffBand,
        averageHoursPerDay: Number(averageHoursPerDay),
        ...(typicalOutageNotes.trim() ? { typicalOutageNotes: typicalOutageNotes.trim() } : {}),
      },
      roofNotes: roofNotes.trim() ? roofNotes.trim() : null,
    };

    const parsed = CreatePropertyInputSchema.safeParse(payloadCandidate);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Check property fields');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/organisations/${organisationId}/properties`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setErrorMessage(body?.error?.message ?? 'Could not add property');
        return;
      }

      setName('');
      setLgaOrArea('');
      setTypicalOutageNotes('');
      setRoofNotes('');
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="panel stack" onSubmit={handleSubmit} noValidate>
      <h4>Add a property</h4>
      {errorMessage ? (
        <Banner variant="crit" title="Check input">
          {errorMessage}
        </Banner>
      ) : null}

      <div className="grid-auto" style={{ marginTop: 4 }}>
        <div className="field">
          <label htmlFor="prop-name">Property name</label>
          <input
            id="prop-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ikeja Main Residence"
          />
          <span className="hint">A recognizable label for bills and sizing scenarios.</span>
        </div>

        <div className="field">
          <label htmlFor="prop-type">Property type</label>
          <select
            id="prop-type"
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value as PropertyType)}
          >
            {PROPERTY_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="hint">Used to suggest typical appliance templates later.</span>
        </div>
      </div>

      <div className="grid-auto" style={{ marginTop: 4 }}>
        <div className="field">
          <label htmlFor="prop-state">State (coarse location)</label>
          <input
            id="prop-state"
            type="text"
            value={stateName}
            onChange={(e) => setStateName(e.target.value)}
          />
          <span className="hint">State only — never street address or GPS coordinates.</span>
        </div>

        <div className="field">
          <label htmlFor="prop-lga">LGA or area</label>
          <input
            id="prop-lga"
            type="text"
            value={lgaOrArea}
            onChange={(e) => setLgaOrArea(e.target.value)}
            placeholder="e.g. Ikeja, Surulere, Lekki Phase 1"
          />
          <span className="hint">Used for regional solar irradiance estimates.</span>
        </div>
      </div>

      <div className="grid-auto" style={{ marginTop: 4 }}>
        <div className="field">
          <label htmlFor="prop-schedule">Operating hours preset</label>
          <select
            id="prop-schedule"
            value={schedulePreset}
            onChange={(e) => setSchedulePreset(e.target.value as 'household' | 'business')}
          >
            <option value="household">24/7 Household occupancy (Mon–Sun)</option>
            <option value="business">Business hours (Mon–Fri 08:00–18:00, Sat 09:00–16:00)</option>
          </select>
          <span className="hint">Stored as weekly schedule in Africa/Lagos local time.</span>
        </div>

        <div className="field">
          <label htmlFor="prop-disco">Distribution company (DisCo)</label>
          <select id="prop-disco" value={disco} onChange={(e) => setDisco(e.target.value)}>
            {DISCO_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <span className="hint">Sets the grid tariff baseline.</span>
        </div>

        <div className="field">
          <label htmlFor="prop-band">Tariff band</label>
          <select
            id="prop-band"
            value={tariffBand}
            onChange={(e) => setTariffBand(e.target.value as TariffBand)}
          >
            {BAND_OPTIONS.map((b) => (
              <option key={b} value={b}>
                {b === 'unknown' ? 'Unknown' : `Band ${b}`}
              </option>
            ))}
          </select>
          <span className="hint">Estimated band until verified from a bill or token receipt.</span>
        </div>

        <div className="field">
          <label htmlFor="prop-grid-hours">Estimated grid supply (hours/day)</label>
          <input
            id="prop-grid-hours"
            type="number"
            min={0}
            max={24}
            step={0.5}
            value={averageHoursPerDay}
            onChange={(e) => setAverageHoursPerDay(e.target.value)}
          />
          <span className="hint">Estimated daily grid availability (0 to 24 h).</span>
        </div>
      </div>

      <div className="grid-auto" style={{ marginTop: 4 }}>
        <div className="field">
          <label htmlFor="prop-outage">Typical outage notes (optional)</label>
          <input
            id="prop-outage"
            type="text"
            value={typicalOutageNotes}
            onChange={(e) => setTypicalOutageNotes(e.target.value)}
            placeholder="e.g. Usually off 09:00–17:00 on weekdays"
          />
        </div>

        <div className="field">
          <label htmlFor="prop-roof">Roof notes (optional)</label>
          <input
            id="prop-roof"
            type="text"
            value={roofNotes}
            onChange={(e) => setRoofNotes(e.target.value)}
            placeholder="e.g. Pitched aluminium sheet, unshaded south face"
          />
          <span className="hint">Preliminary planning notes only — needs professional review.</span>
        </div>
      </div>

      <div className="btnrow">
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? 'Adding property…' : 'Add property'}
        </Button>
      </div>
    </form>
  );
}
