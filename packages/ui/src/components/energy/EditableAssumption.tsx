'use client';

import { useState } from 'react';
import { Pill } from '../ui/Pill';

export interface EditableAssumptionProps {
  id?: string;
  title: string;
  description: string;
  watts: number;
  hoursPerDay: number;
  defaultDuty: number;
  min?: number;
  max?: number;
  step?: number;
  sourceLabel?: string;
  confidenceLabel?: string;
}

export function EditableAssumption({
  id = 'duty',
  title,
  description,
  watts,
  hoursPerDay,
  defaultDuty,
  min = 0.2,
  max = 0.6,
  step = 0.05,
  sourceLabel = 'Source: user',
  confidenceLabel = 'Confidence: low',
}: EditableAssumptionProps) {
  const [duty, setDuty] = useState<number>(defaultDuty);
  const kwhPerDay = (watts * hoursPerDay * duty) / 1000;

  return (
    <div className="panel stack" style={{ marginTop: 12 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <strong>{title}</strong>
        <span className="pillrow">
          <Pill variant="estimated">Estimated</Pill>
          <Pill>{sourceLabel}</Pill>
          <Pill variant="warn">{confidenceLabel}</Pill>
        </span>
      </div>
      <label htmlFor={id} className="hint" style={{ fontSize: 13, color: 'var(--ink-2)' }}>
        {description}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={duty}
        onChange={(e) => setDuty(parseFloat(e.target.value))}
      />
      <div className="calc" aria-live="polite">
        {`${watts} W × ${hoursPerDay} h × ${duty.toFixed(2)} ÷ 1000 = ${kwhPerDay.toFixed(2)} kWh/day (estimated)`}
      </div>
    </div>
  );
}
