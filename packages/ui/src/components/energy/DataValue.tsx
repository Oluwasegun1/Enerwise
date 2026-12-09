import type { DataState } from '@enerwise/contracts';
import { Pill, type PillVariant } from '../ui/Pill';

export interface DataValueProps {
  readonly label: string;
  readonly state: DataState;
  /** Formatted numeral or currency string (e.g. "₦180,000" or "209.5"). Omit when unavailable. */
  readonly value?: string | null;
  /** Optional unit displayed beside the numeral in ink-2 (e.g. "kWh", "/kWh", "L", "h"). */
  readonly unit?: string;
  /** Explicit explanation shown whenever state is "unavailable" or value is null. */
  readonly unavailableReason?: string;
  /** Optional provenance, period, or assumption line below the figure. */
  readonly note?: string;
  readonly size?: 'sm' | 'md' | 'lg';
}

const STATE_PILL: Record<DataState, { label: string; variant: PillVariant }> = {
  measured: { label: 'Measured', variant: 'measured' },
  estimated: { label: 'Estimated', variant: 'estimated' },
  stale: { label: 'Stale', variant: 'warn' },
  gap: { label: 'Gap', variant: 'default' },
  unavailable: { label: 'Unavailable', variant: 'default' },
};

export function resolveDataValueDisplay(props: {
  state: DataState;
  value?: string | null;
  unit?: string;
  unavailableReason?: string;
}): {
  isUnavailable: boolean;
  headline: string;
  unitText: string | null;
  reasonText: string | null;
} {
  if (props.state === 'unavailable' || props.value === undefined || props.value === null) {
    const reason = props.unavailableReason?.trim() || 'Required inputs not yet entered';
    return {
      isUnavailable: true,
      headline: '—',
      unitText: null,
      reasonText: `Unavailable: ${reason}`,
    };
  }
  if (props.state === 'gap') {
    return {
      isUnavailable: true,
      headline: '—',
      unitText: null,
      reasonText: props.unavailableReason?.trim() || 'No data recorded for this period',
    };
  }
  return {
    isUnavailable: false,
    headline: props.value,
    unitText: props.unit ?? null,
    reasonText: null,
  };
}

export function DataValue({
  label,
  state,
  value,
  unit,
  unavailableReason,
  note,
  size = 'md',
}: DataValueProps) {
  const pill = STATE_PILL[state];
  const display = resolveDataValueDisplay({ state, value, unit, unavailableReason });
  const sizeClass = size === 'lg' ? 'dv-lg' : size === 'sm' ? 'dv-sm' : 'dv-md';
  const staleClass = state === 'stale' ? 'dv-stale' : '';

  return (
    <div className={`datavalue ${sizeClass} ${staleClass}`.trim()}>
      <div className="dv-top">
        <span className="label">{label}</span>
        <Pill variant={pill.variant}>{pill.label}</Pill>
      </div>
      <div className="dv-figure">
        <span>{display.headline}</span>
        {display.unitText ? <small>{display.unitText}</small> : null}
      </div>
      {display.reasonText ? <p className="dv-reason">{display.reasonText}</p> : null}
      {note ? <p className="dv-note">{note}</p> : null}
    </div>
  );
}
