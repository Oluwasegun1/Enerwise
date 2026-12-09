import type { CSSProperties } from 'react';
import { DataStateMark, Pill } from '@enerwise/ui';

const PRINCIPLES = [
  {
    title: 'Estimated never looks measured',
    body: 'Estimates use hatched fills, dashed outlines and a text label. Measured values are solid. The distinction survives greyscale and colour blindness.',
  },
  {
    title: 'Stale never looks live',
    body: 'A reading older than its freshness window shows its age, loses emphasis and takes the amber state. It is never styled like a current value.',
  },
  {
    title: 'Precision matches evidence',
    body: 'Show ranges when inputs are uncertain. 6.0 kWh/day is honest where 7.438 kWh/day is not. If a value cannot be known, say why instead of showing a guess.',
  },
  {
    title: 'Summary first, detail on demand',
    body: 'Lead with the answer and its confidence. Assumptions, formulas and engineering inputs sit one tap deeper and are always reachable.',
  },
] as const;

const CORE_SWATCHES = [
  { name: 'Navy', token: '--hero-bg', usage: 'Brand surfaces, headers' },
  { name: 'Primary blue', token: '--primary', usage: 'Actions, links, measured data' },
  { name: 'Blue tint', token: '--primary-soft', usage: 'Selected, estimate fills' },
  { name: 'Ink', token: '--ink', usage: 'Text, key numerals' },
  { name: 'Ink 2', token: '--ink-2', usage: 'Labels, captions, units' },
  { name: 'Surface 2', token: '--surface-2', usage: 'Table headers, tracks' },
  { name: 'Line', token: '--line', usage: 'Borders, gridlines' },
  { name: 'Background', token: '--bg', usage: 'Page ground' },
] as const;

const STATUS_SWATCHES = [
  { name: 'Verified', token: '--ok', usage: 'Verified tariff, healthy device, installer verified' },
  { name: 'Attention', token: '--warn', usage: 'Stale data, low battery, assumption unverified' },
  { name: 'Fault', token: '--crit', usage: 'Fault code, device offline past limit, failed save' },
] as const;

const UNIT_ROWS = [
  ['Power', 'W · kW', '1.36 kW', 'A rate. Switch to kW at 1,000 W and above.'],
  [
    'Energy',
    'Wh · kWh',
    '6.0 kWh/day',
    'An amount. Always state the period: day, month, backup window.',
  ],
  ['Apparent power', 'VA · kVA', '2.0 kVA', 'For inverter ratings, with power factor stated.'],
  ['PV capacity', 'kWp', '1.6 kWp', 'Peak rating under test conditions, never a yield.'],
  [
    'Electrical',
    'V · A · Hz',
    '230 V',
    'Canonical units stored, shown as entered by the installer.',
  ],
  [
    'Battery',
    'kWh · %',
    '5.0 kWh nominal · 4.0 kWh usable',
    'Always show nominal and usable together.',
  ],
  [
    'Money',
    '₦',
    '₦4,000,000',
    'Symbol before, comma thousands. Stored as kobo integers plus currency code.',
  ],
  ['Unit cost', '₦/kWh', '₦209.5/kWh', 'Only when the kWh basis is known; otherwise Unavailable.'],
  ['Temperature', '°C', '35 °C', 'Celsius only.'],
] as const;

export function FoundationsSections() {
  return (
    <>
      <section className="sec" id="principles">
        <h2>Principles</h2>
        <p className="lead">
          Four rules come from the product&apos;s trust-first stance. Every component below follows
          them.
        </p>
        <div className="grid-auto">
          {PRINCIPLES.map((item) => (
            <div className="panel" key={item.title}>
              <h4>{item.title}</h4>
              <p>{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="sec" id="color">
        <h2>Color</h2>
        <p className="lead">
          A blue-tinted neutral base, deep navy for authority, one blue for action and a restrained
          green reserved for verified, healthy states. Status colour is never the only signal; every
          status also has a shape and a word.
        </p>

        <h3>Core</h3>
        <div className="grid-auto">
          {CORE_SWATCHES.map((sw) => (
            <div className="sw" key={sw.token}>
              <i style={{ '--c': `var(${sw.token})` } as CSSProperties} />
              <div>
                <strong>{sw.name}</strong>
                <code>{sw.token}</code>
                {sw.usage}
              </div>
            </div>
          ))}
        </div>

        <h3>Status</h3>
        <div className="grid-auto">
          {STATUS_SWATCHES.map((sw) => (
            <div className="sw" key={sw.token}>
              <i style={{ '--c': `var(${sw.token})` } as CSSProperties} />
              <div>
                <strong>{sw.name}</strong>
                <code>{sw.token}</code>
                {sw.usage}
              </div>
            </div>
          ))}
        </div>

        <div className="pillrow" style={{ marginTop: 20 }}>
          <Pill variant="ok">Verified</Pill>
          <Pill variant="warn">Stale 3 h</Pill>
          <Pill variant="crit">Fault E04</Pill>
          <Pill variant="measured">Measured</Pill>
          <Pill variant="estimated">Estimated</Pill>
          <Pill>Draft</Pill>
        </div>

        <ul className="rules">
          <li>
            Green appears only where something has been checked: a tariff with a source and
            effective date, a device sending valid data, a verified installer. It never decorates.
          </li>
          <li>
            Contrast: body text 4.5:1 or better on its surface in both themes. Large numerals and
            chart marks 3:1.
          </li>
          <li>
            Dark mode is designed, not inverted. Accents lighten to keep contrast on navy surfaces.
          </li>
        </ul>
      </section>

      <section className="sec" id="states">
        <h2>Data states</h2>
        <p className="lead">
          Six states cover every figure in the product. Each has a mark, a label and a rule for how
          it behaves. These are the most important patterns in the system.
        </p>
        <div className="statelist">
          <div className="state">
            <b>Measured</b>
            <DataStateMark variant="measured" />
            <p>
              From a meter, inverter or confirmed receipt. Solid fill, round dot in the chip. Shows
              source and sampling interval on demand.
            </p>
          </div>
          <div className="state">
            <b>Estimated</b>
            <DataStateMark variant="estimated" />
            <p>
              Derived from user inputs or defaults, for example appliance wattage times hours.
              Hatched fill, dashed outline, shown as a range when inputs are uncertain. Never
              rounded to look exact.
            </p>
          </div>
          <div className="state">
            <b>Stale</b>
            <DataStateMark variant="stale" />
            <p>
              Last reading is older than the freshness window. Amber chip with the age (&quot;last
              seen 3 h ago&quot;). The value is dimmed and struck, and it is never animated like a
              live value.
            </p>
          </div>
          <div className="state">
            <b>Gap</b>
            <DataStateMark variant="gap" />
            <p>
              Data is missing in a period. Drawn as an empty dotted band with a label. Gaps are
              never interpolated silently.
            </p>
          </div>
          <div className="state">
            <b>Unavailable</b>
            <DataStateMark variant="na" />
            <p>
              A value cannot be calculated from what was entered. Show a dash and the reason, for
              example &quot;Unit cost unavailable: kWh not entered&quot;. Never infer.
            </p>
          </div>
          <div className="state">
            <b>Needs review</b>
            <Pill variant="warn">Preliminary</Pill>
            <p>
              Any design or sizing output awaiting professional sign-off carries this chip until a
              reviewer approves it.
            </p>
          </div>
        </div>
      </section>

      <section className="sec" id="type">
        <h2>Typography</h2>
        <p className="lead">
          IBM Plex Sans for interface and reading, IBM Plex Mono for figures, units and formulas.
          The mono face has fixed-width digits, so columns of numbers align and readings read like
          instruments. All numerals use tabular figures.
        </p>
        <div className="statelist">
          <div className="spec">
            <span className="meta">Display · 44/48 · 600</span>
            <span
              style={{
                fontSize: 44,
                lineHeight: '48px',
                fontWeight: 600,
                letterSpacing: '-0.02em',
              }}
            >
              Energy, measured
            </span>
          </div>
          <div className="spec">
            <span className="meta">Heading 1 · 26/32 · 600</span>
            <span style={{ fontSize: 26, lineHeight: '32px', fontWeight: 600 }}>
              Monthly cost comparison
            </span>
          </div>
          <div className="spec">
            <span className="meta">Heading 2 · 17/24 · 600</span>
            <span style={{ fontSize: 17, lineHeight: '24px', fontWeight: 600 }}>
              Grid, generator and hybrid
            </span>
          </div>
          <div className="spec">
            <span className="meta">Body · 15/22 · 400</span>
            <span>Scenarios serve the same load, so the totals can be compared fairly.</span>
          </div>
          <div className="spec">
            <span className="meta">Small · 13/18 · 400</span>
            <span style={{ fontSize: 13, lineHeight: '18px', color: 'var(--ink-2)' }}>
              Tariff band B, Ikeja Electric, effective 1 Jan 2026
            </span>
          </div>
          <div className="spec">
            <span className="meta">Label · 12/16 · 500 caps</span>
            <span className="label">Peak coincident load</span>
          </div>
          <div className="spec">
            <span className="meta">Figure large · mono 40 · 500</span>
            <span className="mono" style={{ fontSize: 40, lineHeight: '44px', fontWeight: 500 }}>
              1.36
              <span style={{ fontSize: 16, color: 'var(--ink-2)', fontWeight: 400 }}> kW</span>
            </span>
          </div>
          <div className="spec">
            <span className="meta">Figure · mono 14 · 400</span>
            <span className="mono" style={{ fontSize: 14 }}>
              150 W × 24 h × 0.35 ÷ 1000 = 1.26 kWh/day
            </span>
          </div>
        </div>

        <ul className="rules">
          <li>Line length for reading text stays near 65 characters.</li>
          <li>
            Units are always set in the ink-2 colour and a smaller size, directly beside the value.
          </li>
          <li>
            Minimum text size is 12px for labels and 14px for anything a customer must act on.
          </li>
        </ul>
      </section>

      <section className="sec" id="units">
        <h2>Units and number formatting</h2>
        <p className="lead">
          Power, energy and money are easy to confuse. The system keeps each one visibly distinct
          and consistent.
        </p>
        <div className="tablewrap" style={{ marginTop: 24 }}>
          <table>
            <thead>
              <tr>
                <th>Quantity</th>
                <th>Unit</th>
                <th>Display</th>
                <th>Rule</th>
              </tr>
            </thead>
            <tbody>
              {UNIT_ROWS.map(([qty, unit, display, rule]) => (
                <tr key={qty}>
                  <td>{qty}</td>
                  <td className="num">{unit}</td>
                  <td className="num">{display}</td>
                  <td>{rule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="rules">
          <li>
            Show a range or one decimal where inputs are estimates. Show full precision only for
            measured values.
          </li>
          <li>
            Dates and times display in the property&apos;s timezone (Africa/Lagos for the pilot) and
            are stored in UTC.
          </li>
          <li>
            Negative flows get a word, not just a minus sign: &quot;Export 0.4 kW&quot;,
            &quot;Import 0.4 kW&quot;.
          </li>
        </ul>
      </section>
    </>
  );
}
