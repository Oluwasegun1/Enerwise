import Link from 'next/link';
import { ThemeToggle } from '@enerwise/ui';
import type { AuthenticatedActor } from '@/server/auth/sessions';

export function AppHeader({
  actor,
  subtitle,
}: {
  actor: AuthenticatedActor | null;
  subtitle?: string;
}) {
  return (
    <header className="hero" style={{ paddingBottom: '1.75rem' }}>
      <div
        className="wrap"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <div>
          <p className="label" style={{ color: 'var(--hero-ink-2)' }}>
            {subtitle ?? 'Enerwise · Lagos Pilot'}
          </p>
          <nav aria-label="Primary navigation" style={{ marginTop: 10 }}>
            <Link href="/">Design system</Link>
            {actor ? (
              <>
                <Link href="/organisations">Organisations</Link>
                {actor.isPlatformAdmin ? <Link href="/admin/tariffs">Tariff admin</Link> : null}
                <Link href="/account">Account ({actor.displayName})</Link>
              </>
            ) : (
              <>
                <Link href="/sign-in">Sign in</Link>
                <Link href="/sign-up">Create account</Link>
              </>
            )}
          </nav>
        </div>
        <ThemeToggle />
      </div>
    </header>
  );
}
