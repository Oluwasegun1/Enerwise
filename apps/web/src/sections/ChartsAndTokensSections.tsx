'use client';

import { useRef, useState } from 'react';
import { ApplianceEnergyChart, BatterySocChart, Button } from '@enerwise/ui';

const TOKEN_CSS_SNIPPET = `:root {
  --font-sans: 'IBM Plex Sans', system-ui, sans-serif;
  --font-mono: 'IBM Plex Mono', ui-monospace, monospace;

  --bg: #F4F7FB;       --surface: #FFFFFF;   --surface-2: #EBF0F7;  --line: #D5DDE8;
  --ink: #0E1B2E;      --ink-2: #465770;
  --primary: #1F5FD1;  --primary-ink: #FFFFFF;  --primary-soft: #DCE8FB;
  --ok: #17744B;       --ok-soft: #DFF3E8;
  --warn: #8A5000;     --warn-soft: #FFEFD2;
  --crit: #B42318;     --crit-soft: #FCE6E3;
  --hero-bg: #0B2545;

  --r-sm: 4px;  --r-md: 8px;
}
/* dark: same names, new values */
:root[data-theme="dark"] {
  --bg: #0A1220;       --surface: #111C30;   --surface-2: #18263E;  --line: #27384F;
  --ink: #E6ECF5;      --ink-2: #9FB0C8;
  --primary: #6AA2FF;  --primary-ink: #08142B;  --primary-soft: #1A2F55;
  --ok: #4CC38A;       --ok-soft: #12332A;
  --warn: #F2B04A;     --warn-soft: #3A2A0E;
  --crit: #FF8A7A;     --crit-soft: #3D1A17;
  --hero-bg: #0F2140;
}`;

export function ChartsAndTokensSections() {
  const [copyLabel, setCopyLabel] = useState('Copy');
  const codeRef = useRef<HTMLPreElement>(null);

  const handleCopy = async () => {
    const selectFallback = () => {
      if (!codeRef.current) return;
      const range = document.createRange();
      range.selectNodeContents(codeRef.current);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      setCopyLabel('Selected, press copy');
    };

    try {
      await navigator.clipboard.writeText(TOKEN_CSS_SNIPPET);
      setCopyLabel('Copied');
      window.setTimeout(() => setCopyLabel('Copy'), 1600);
    } catch {
      selectFallback();
    }
  };

  return (
    <>
      <section className="sec" id="charts">
        <h2>Charts</h2>
        <p className="lead">
          Every chart states its period, unit, source and whether values are estimated or measured,
          in a caption under the title. Both charts below use the blueprint&apos;s illustrative
          example.
        </p>

        <ApplianceEnergyChart />
        <BatterySocChart />

        <ul className="rules">
          <li>
            One chart type per question: bars to compare items, lines for change over time, a range
            with a whisker for uncertainty.
          </li>
          <li>
            Axes start at zero for bars. Gridlines are faint, and only values the data reaches get a
            label.
          </li>
          <li>
            Estimated series use the hatched fill, measured series solid. Do not mix the two
            encodings in one mark.
          </li>
          <li>
            Chart text takes colour from tokens so it reads in both themes. Charts scroll sideways
            inside their own box on phones rather than shrinking text below 12px.
          </li>
        </ul>
      </section>

      <section className="sec" id="layout">
        <h2>Layout, shape and accessibility</h2>
        <div className="grid-auto">
          <div className="panel">
            <h4>Spacing</h4>
            <p className="mono" style={{ fontSize: 13, color: 'var(--ink)' }}>
              4 · 8 · 12 · 16 · 24 · 32 · 48 px
            </p>
            <p style={{ marginTop: 6 }}>
              Gaps come from the scale and are set with flex or grid, not stacked margins. Side
              gutter is at least 16px at every width.
            </p>
          </div>
          <div className="panel">
            <h4>Shape</h4>
            <p>
              Radius 4px for chips and fields&apos; inner parts, 8px for controls and cards.
              One-pixel borders do the separating. Shadows are not used on cards, only on floating
              menus.
            </p>
          </div>
          <div className="panel">
            <h4>Responsive</h4>
            <p>
              Mobile first, designed for low-cost Android phones. One column below 620px. Tables and
              charts scroll inside their own container. Touch targets are at least 44px.
            </p>
          </div>
          <div className="panel">
            <h4>Accessibility</h4>
            <p>
              Visible 2px focus ring on every control. Status uses shape plus word plus colour. Text
              4.5:1 minimum. Reduced motion is respected. Forms use real labels with a one-line
              reason for each question.
            </p>
          </div>
          <div className="panel">
            <h4>Motion</h4>
            <p>
              Almost none. Values update in place. Live readings may tick; stale and estimated
              values never animate.
            </p>
          </div>
          <div className="panel">
            <h4>Reports</h4>
            <p>
              Printable reports carry the same tokens in light mode, plus an assumptions section,
              calculation version and document date on the last page.
            </p>
          </div>
        </div>
      </section>

      <section className="sec" id="tokens">
        <h2>Tokens</h2>
        <p className="lead">
          The full set for the Tailwind and shadcn/ui build. Map these to the Tailwind theme and
          shadcn CSS variables, and keep component styling on tokens only.
        </p>
        <div className="codehead">
          <span className="label">CSS custom properties</span>
          <Button variant="secondary" onClick={handleCopy}>
            {copyLabel}
          </Button>
        </div>
        <pre className="code" ref={codeRef}>
          {TOKEN_CSS_SNIPPET}
        </pre>
      </section>
    </>
  );
}
