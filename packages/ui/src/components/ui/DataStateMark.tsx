export type DataStateMarkVariant = 'measured' | 'estimated' | 'stale' | 'gap' | 'na';

export interface DataStateMarkProps {
  variant: DataStateMarkVariant;
}

export function DataStateMark({ variant }: DataStateMarkProps) {
  return (
    <span className={`mark ${variant}`} aria-hidden="true">
      {variant === 'na' ? '—' : null}
    </span>
  );
}
