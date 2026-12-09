import type { ReactNode } from 'react';

export type PillVariant = 'default' | 'measured' | 'estimated' | 'ok' | 'warn' | 'crit';

export interface PillProps {
  variant?: PillVariant;
  children: ReactNode;
  className?: string;
}

export function Pill({ variant = 'default', children, className = '' }: PillProps) {
  const variantClass = variant === 'default' ? '' : variant;
  return <span className={`pill ${variantClass} ${className}`.trim()}>{children}</span>;
}
