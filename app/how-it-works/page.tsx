import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { CtaBlock, Roadmap } from "@/components/subpage";
import { Reveal, Container, Grid, SectionMarker } from "@/components/primitives";
import { howItWorks as hiw, img } from "@/lib/content";

export const metadata: Metadata = pageMeta({
  // The tab carries the NAV LABEL (owner, 2026-07-26), not a sentence about the page:
  // the bar says ENGINE, the page's own eyebrow says "The engine", and the tab used to
  // say "How Mel is made" — three names for one destination. One name per thing.
  title: "Engine",
  description:
    "Mel runs end to end on one consumer graphics card. The roadmap: research, longform, locally hosted, then conversational.",
  path: "/how-it-works",
});

/**
 * Cut to the bone 2026-07-19 (owner: "the engine page is all over the place ...
 * cut the rest ... keep it extremely high level"). Three movements:
 *   01 THE ENGINE — the one fact alone over the door wash. The lead and the
 *                   mini trio are gone; the headline and the image are the
 *                   section. Composed inline (PageHero stays in the kit for
 *                   pages that still want the full opener).
 *   02 ROADMAP    — the industry-standard phase timeline: four product-named
 *                   phases on one progress line, statuses, nothing explained.
 *                   Keeps #next for the footer's Engine column.
 *   03 THE DEMONSTRATION — the CtaBlock close, untouched (renumbered).
 * Copy lives in lib/content.ts `howItWorks`.
 */
export default function HowItWorks() {
  return (
    <main>
      {/* 01 — the one fact. Door wash masked into night exactly as before; the
          extra min-height lets the image breathe where the lead used to sit. */}
      <section data-nav-theme="dark" className="relative min-h-[76vh] overflow-hidden bg-night pb-20 pt-40 text-white">
        <div
          className="absolute inset-x-0 top-0 h-full bg-cover bg-center"
          style={{
            backgroundImage: `url('${img(hiw.hero.bg, 1920)}')`,
            maskImage: "linear-gradient(rgb(0,0,0) 54%, rgba(0,0,0,0) 70%)",
            WebkitMaskImage: "linear-gradient(rgb(0,0,0) 54%, rgba(0,0,0,0) 70%)",
          }}
        />
        {/* top scrim: white nav links need a dark seat over the wash's pale sky */}
        <div aria-hidden className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-night/75 to-transparent" />
        {/* phone-only headline seat: at 375 the display-1 stack descends into the
            image's bright horizon band; ≥sm it clears on its own */}
        <div aria-hidden className="absolute inset-x-0 top-0 h-[30rem] bg-gradient-to-b from-night/75 via-night/60 via-60% to-transparent sm:hidden" />
        <Container className="relative z-10">
          <Grid>
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
              <SectionMarker no="01" label={hiw.hero.label} />
            </Reveal>
            <Reveal delay={60} className="col-span-4 mt-10 sm:col-span-8 lg:col-span-11">
              <h1 className="display-1 text-balance">{hiw.hero.title}</h1>
            </Reveal>
          </Grid>
        </Container>
      </section>

      {/* 02 — the roadmap. Marker, then the phase timeline. */}
      <section id="next" data-nav-theme="dark" className="scroll-mt-24 bg-night">
        <Container className="pt-6">
          <Grid>
            <SectionMarker no="02" label={hiw.roadmap.label} className="col-span-4 sm:col-span-8 lg:col-span-12" />
          </Grid>
        </Container>
        <Roadmap phases={hiw.roadmap.phases} accent={hiw.accent} />
      </section>

      {/* 03 — the demonstration close, untouched. */}
      <CtaBlock variant="dark" no="03" />
    </main>
  );
}
