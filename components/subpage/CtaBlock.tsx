import { site } from "@/lib/content";
import { AmbientFoil, Reveal, Container, Grid, SectionMarker, WordmarkSignoff } from "@/components/primitives";

export type CtaBlockProps = {
  title?: string;
  copy?: string;
  eyebrow?: string;
  /** Marker number for the closing movement (subpages count 01..03, so the close is 04). */
  no?: string;
  /**
   * "light": homepage-style band with the ambient video (default).
   * "dark": subpage close — a dark POSTER (flush-left statement on the grid) over the
   * giant fading brand wordmark. The old rounded, centered card — the last surviving
   * Giga-replica idiom — was retired in pass 7; both closes now speak the poster register.
   */
  variant?: "light" | "dark";
};

/** Closing statement band. Buttonless since 2026-07-03: the statement and the giant
 *  wordmark carry the close. Both variants are poster-register on the field grid. */
export function CtaBlock({
  title = site.cta.title,
  copy = site.cta.copy,
  eyebrow = site.cta.eyebrow,
  no = "04",
  variant = "light",
}: CtaBlockProps) {
  if (variant === "dark") {
    return (
      <section data-nav-theme="dark" className="bg-night pt-24 text-white">
        <Container>
          <Grid>
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
              <SectionMarker no={no} label={eyebrow} />
            </Reveal>
            <Reveal delay={80} className="col-span-4 mt-10 sm:col-span-8 lg:col-span-11">
              <h2 className="display-1 text-balance">{title}</h2>
            </Reveal>
            <Reveal delay={140} className="col-span-4 mt-12 sm:col-span-5 sm:col-start-4 lg:col-span-4 lg:col-start-8">
              <p className="text-base leading-normal text-fog">{copy}</p>
            </Reveal>
          </Grid>
        </Container>
        <WordmarkSignoff className="pt-16" />
      </section>
    );
  }
  return (
    <section data-nav-theme="light" className="relative overflow-hidden bg-white pt-28 text-night">
      <Container>
        <Grid className="items-start">
          <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
            <SectionMarker no={no} label={eyebrow} tone="light" />
          </Reveal>
          <div className="col-span-4 mt-10 sm:col-span-8 lg:col-span-7">
            <Reveal delay={80}><h2 className="display-2 max-w-[17ch] text-balance">{title}</h2></Reveal>
          </div>
          <div className="col-span-4 mt-10 self-center sm:col-span-8 lg:col-span-4 lg:col-start-9 lg:pt-8">
            <Reveal delay={140}><p className="measure-narrow text-base leading-normal text-ash">{copy}</p></Reveal>
          </div>
        </Grid>
      </Container>
      <div className="pointer-events-none relative mt-20 h-[320px] w-full">
        {/* PROCEDURAL since 2026-07-25, matching the homepage close: same 320px strip,
            same veil, drawn on the GPU instead of streamed from the 9 MB giga.ai clip.
            Both closes must use the same band - that is the whole point of the swap. */}
        <AmbientFoil className="absolute inset-0 size-full" />
        <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(to bottom, #fff 0%, rgba(255,255,255,0.72) 45%, #fff 100%)" }} />
      </div>
    </section>
  );
}
