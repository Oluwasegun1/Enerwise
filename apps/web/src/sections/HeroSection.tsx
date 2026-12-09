import { ReadingCard, ThemeToggle } from '@enerwise/ui';

const NAV_LINKS = [
  { href: '#principles', label: 'Principles' },
  { href: '#color', label: 'Color' },
  { href: '#states', label: 'Data states' },
  { href: '#type', label: 'Type' },
  { href: '#units', label: 'Units' },
  { href: '#components', label: 'Components' },
  { href: '#charts', label: 'Charts' },
  { href: '#layout', label: 'Layout' },
  { href: '#tokens', label: 'Tokens' },
] as const;

export function HeroSection() {
  return (
    <header className="hero">
      <div className="wrap">
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <p className="label" style={{ color: 'var(--hero-ink-2)' }}>
              Design system · v1.0 · December 2026
            </p>
            <ThemeToggle />
          </div>
          <h1 style={{ marginTop: 10 }}>Show the number, and what it rests on.</h1>
          <p className="lede">
            The visual rules for the Energy Intelligence Platform, a planning and monitoring product
            for Nigerian homes and SMEs. Every figure carries its basis: measured or estimated, how
            fresh, and how sure.
          </p>
          <nav aria-label="Sections">
            {NAV_LINKS.map((item) => (
              <a key={item.href} href={item.href}>
                {item.label}
              </a>
            ))}
            <a href="/organisations">App workspace →</a>
          </nav>
        </div>

        <ReadingCard
          label="Daily energy"
          statusLabel="Estimated"
          statusVariant="estimated"
          value="6.0"
          unit="kWh/day"
          rangeText="range 4.8 to 6.4 kWh/day"
          rangeMin={4.8}
          rangeMax={6.4}
          baseValue={6.0}
          sourceNote="Source: user estimates, nameplates not yet supplied"
          calculationNote="Calculation v0.1.0 · Preliminary, needs professional review"
        />
      </div>
    </header>
  );
}
