import { Pill, type PillVariant } from '../ui/Pill';

export interface ReadingCardProps {
  label: string;
  statusLabel: string;
  statusVariant: PillVariant;
  value: string;
  unit: string;
  rangeText?: string;
  rangeMin?: number;
  rangeMax?: number;
  baseValue?: number;
  sourceNote: string;
  calculationNote: string;
}

export function ReadingCard({
  label,
  statusLabel,
  statusVariant,
  value,
  unit,
  rangeText,
  rangeMin,
  rangeMax,
  baseValue,
  sourceNote,
  calculationNote,
}: ReadingCardProps) {
  const hasRange =
    rangeMin !== undefined &&
    rangeMax !== undefined &&
    baseValue !== undefined &&
    rangeMax > rangeMin;

  const basePercent = hasRange
    ? Math.min(100, Math.max(0, ((baseValue - rangeMin) / (rangeMax - rangeMin)) * 100))
    : 0;

  return (
    <div className="reading" aria-label="Example reading card">
      <div className="top">
        <span className="label">{label}</span>
        <Pill variant={statusVariant}>{statusLabel}</Pill>
      </div>
      <div className="big">
        {value}
        <small>{unit}</small>
      </div>
      {rangeText ? <div className="range">{rangeText}</div> : null}
      {hasRange ? (
        <div
          className="rangebar"
          role="img"
          aria-label={`Range bar from ${rangeMin} to ${rangeMax} with base at ${baseValue}`}
        >
          <span style={{ left: '0%', width: '100%' }} />
          <b style={{ left: `${basePercent}%` }} />
        </div>
      ) : null}
      <div className="foot">
        <span>{sourceNote}</span>
        <span>{calculationNote}</span>
      </div>
    </div>
  );
}
