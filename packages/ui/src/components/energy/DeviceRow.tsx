'use client';

import { Button } from '../ui/Button';
import { Pill, type PillVariant } from '../ui/Pill';

export interface DeviceRowProps {
  name: string;
  meta: string;
  statusLabel: string;
  statusVariant?: PillVariant;
  readingValue: string;
  readingLabel: string;
}

export function DeviceRow({
  name,
  meta,
  statusLabel,
  statusVariant = 'warn',
  readingValue,
  readingLabel,
}: DeviceRowProps) {
  return (
    <div className="devrow">
      <div>
        <strong>{name}</strong>
        <div className="hint" style={{ fontSize: 13, color: 'var(--ink-2)' }}>
          {meta}
        </div>
      </div>
      <Pill variant={statusVariant}>{statusLabel}</Pill>
      <div className="v">{readingValue}</div>
      <span className="label">{readingLabel}</span>
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel: string;
  onAction?: () => void;
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      <p>{description}</p>
      <Button variant="secondary" onClick={onAction}>
        {actionLabel}
      </Button>
    </div>
  );
}
