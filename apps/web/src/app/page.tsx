import { ChartsAndTokensSections } from '@/sections/ChartsAndTokensSections';
import { ComponentsSection } from '@/sections/ComponentsSection';
import { FoundationsSections } from '@/sections/FoundationsSections';
import { HeroSection } from '@/sections/HeroSection';

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <main className="wrap">
        <FoundationsSections />
        <ComponentsSection />
        <ChartsAndTokensSections />
      </main>
      <footer>
        <div className="wrap">
          Product name is provisional. Figures in examples are illustrative and come from the
          blueprint&apos;s Appendix A. Preliminary, needs professional review. Nothing here is an
          engineering approval.
        </div>
      </footer>
    </>
  );
}
