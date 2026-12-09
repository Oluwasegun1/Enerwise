'use client';

import { useState } from 'react';
import {
  Banner,
  Button,
  DeviceRow,
  EditableAssumption,
  EmptyState,
  InputField,
  ScenarioCard,
  SegmentedControl,
  SelectField,
} from '@enerwise/ui';

const DISCOS = [
  'Ikeja Electric',
  'Eko Electricity Distribution Company',
  'Abuja Electricity Distribution Company',
] as const;

const BANDS = ['Band A', 'Band B', 'Band C', 'Band D', 'Band E'] as const;

const SYSTEM_STATES = [
  ['Loading', 'Skeleton blocks in Surface 2 that match the final layout. No spinners over data.'],
  ['Empty', 'Dashed container, one sentence on what appears here, one button for the next step.'],
  [
    'Offline',
    'Banner states the last sync time. Locally saved entries are marked "Not yet synced".',
  ],
  ['Error', "Say what failed and what to do. Keep the user's input in place."],
] as const;

export function ComponentsSection() {
  const [propertyType, setPropertyType] = useState<'home' | 'business'>('home');
  const [disco, setDisco] = useState<string>('Ikeja Electric');
  const [band, setBand] = useState<string>('Band B');
  const [dieselSpend, setDieselSpend] = useState<string>('180000');

  return (
    <section className="sec" id="components">
      <h2>Components</h2>
      <p className="lead">
        Working examples. The assumption slider recalculates, and the segmented control selects.
      </p>

      <h3>Buttons and choice</h3>
      <div className="panel stack">
        <div className="btnrow">
          <Button variant="primary">Request site assessment</Button>
          <Button variant="secondary">Download report</Button>
          <Button variant="ghost">View assumptions</Button>
          <Button variant="primary" disabled>
            Continue
          </Button>
        </div>
        <div className="field">
          <span className="label" id="seglabel">
            This property is a
          </span>
          <SegmentedControl
            labelId="seglabel"
            value={propertyType}
            onChange={setPropertyType}
            options={[
              { value: 'home', label: 'Home' },
              { value: 'business', label: 'Business' },
            ]}
          />
        </div>
      </div>

      <h3>Form fields</h3>
      <div className="grid-auto" style={{ marginTop: 12 }}>
        <SelectField
          id="disco"
          label="Distribution company"
          value={disco}
          onChange={(e) => setDisco(e.target.value)}
          options={DISCOS}
          hint="Why we ask: your DisCo sets the tariff used in the cost comparison."
        />
        <SelectField
          id="band"
          label="Tariff band"
          value={band}
          onChange={(e) => setBand(e.target.value)}
          options={BANDS}
          hint="Band is not a consumption figure. Add a bill or token receipt for a real unit cost."
        />
        <InputField
          id="diesel"
          label="Diesel spend last month (₦)"
          type="number"
          inputMode="numeric"
          value={dieselSpend}
          onChange={(e) => setDieselSpend(e.target.value)}
          hint="Optional. Litres and price per litre give a better estimate."
        />
      </div>

      <h3>Editable assumption</h3>
      <EditableAssumption
        title="Refrigerator duty factor"
        description="Share of time the compressor runs. Replace with a measured reading when available."
        watts={150}
        hoursPerDay={24}
        defaultDuty={0.35}
      />

      <h3>Banners</h3>
      <div className="stack" style={{ marginTop: 12 }}>
        <Banner variant="info" title="Estimate">
          This result uses appliance ratings you entered. Add nameplate photos to narrow the range.
        </Banner>
        <Banner variant="warn" title="Stale data">
          The inverter last reported at 10:02. Values below are from then and may have changed.
        </Banner>
        <Banner variant="crit" title="Fault E04">
          The inverter reports an overload fault. Contact your installer. This app cannot control
          the equipment.
        </Banner>
      </div>

      <h3>Scenario card</h3>
      <div className="grid-auto" style={{ marginTop: 12 }}>
        <ScenarioCard
          title="Balanced"
          badgeLabel="Preliminary"
          badgeVariant="warn"
          specs={[
            { label: 'Inverter, continuous', value: '2.0 kVA' },
            { label: 'Battery, nominal / usable', value: '5.0 / 4.0 kWh' },
            { label: 'PV array', value: '1.6 kWp' },
            { label: 'Backup, critical loads at 0.5 kW', value: 'about 8 h' },
          ]}
          assumptions="Assumes 5.0 peak-sun-hours, 0.75 performance ratio and 80% depth of discharge. Preliminary, needs professional review. Illustrative figures. Not an installation approval."
          ctaLabel="Request site assessment"
        />
        <div className="stack" style={{ alignContent: 'start' }}>
          <DeviceRow
            name="Hybrid inverter"
            meta="Last seen 3 h ago · SN 00481"
            statusLabel="Stale"
            statusVariant="warn"
            readingValue="78 %"
            readingLabel="Battery"
          />
          <EmptyState
            title="No devices connected yet"
            description="Connect a supported inverter to see generation, battery and grid flow here."
            actionLabel="Add a device"
          />
        </div>
      </div>

      <h3>System states</h3>
      <div className="tablewrap" style={{ marginTop: 12 }}>
        <table>
          <thead>
            <tr>
              <th>State</th>
              <th>Treatment</th>
            </tr>
          </thead>
          <tbody>
            {SYSTEM_STATES.map(([state, treatment]) => (
              <tr key={state}>
                <td>{state}</td>
                <td>{treatment}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
