'use client';

import { Fragment } from 'react';
import { Button } from '../ui/Button';
import { Pill, type PillVariant } from '../ui/Pill';

export interface ScenarioSpec {
  label: string;
  value: string;
}

export interface ScenarioCardProps {
  title: string;
  badgeLabel: string;
  badgeVariant?: PillVariant;
  specs: readonly ScenarioSpec[];
  assumptions: string;
  ctaLabel: string;
  onCtaClick?: () => void;
}

export function ScenarioCard({
  title,
  badgeLabel,
  badgeVariant = 'warn',
  specs,
  assumptions,
  ctaLabel,
  onCtaClick,
}: ScenarioCardProps) {
  return (
    <article className="scen">
      <header>
        <h4>{title}</h4>
        <Pill variant={badgeVariant}>{badgeLabel}</Pill>
      </header>
      <dl className="kv">
        {specs.map((spec) => (
          <Fragment key={spec.label}>
            <dt>{spec.label}</dt>
            <dd>{spec.value}</dd>
          </Fragment>
        ))}
      </dl>
      <p className="assump">{assumptions}</p>
      <Button variant="primary" onClick={onCtaClick}>
        {ctaLabel}
      </Button>
    </article>
  );
}
