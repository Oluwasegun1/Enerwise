import type { ReactNode } from 'react';

export type BannerVariant = 'info' | 'warn' | 'crit';

export interface BannerProps {
  variant: BannerVariant;
  title: string;
  children: ReactNode;
}

export function Banner({ variant, title, children }: BannerProps) {
  return (
    <div className={`banner ${variant}`} role={variant === 'crit' ? 'alert' : 'status'}>
      <b>{title}</b>
      <span>{children}</span>
    </div>
  );
}
