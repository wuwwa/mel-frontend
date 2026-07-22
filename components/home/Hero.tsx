import { home, asset, site } from "@/lib/content";
import { Reveal, Container, Grid, SectionMarker } from "@/components/primitives";
import { MoodMarquee } from "./MoodMarquee";

/** Homepage hero — the site's dark POSTER register (2026-07-04, third pass).
 *  One objective photograph (grayscale — monochrome discipline, the image as document
 *  not mood), one huge medium-weight grotesk statement flush-left and anchored low,
 *  the sub carried in the right columns, the marker rule on top. No drawn grid lines,
 *  no ghost numerals, no duotone — the book's order shows through ALIGNMENT and
 *  reduction, not by decorating the page with its own scaffolding. */
export function Hero() {
  const h = home.hero;
  return (
    <section data-nav-theme="dark" className="relative flex min-h-[100svh] flex-col overflow-hidden bg-black text-white">
      <div aria-hidden className="absolute inset-0 z-0">
        <div className="hero-ocean__bed absolute inset-0" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={asset(h.bg)}
          alt=""
          aria-hidden
          fetchPriority="high"
          className="absolute inset-0 size-full object-cover object-center min-[810px]:brightness-[0.85]"
        />
        <div className="absolute inset-0 bg-black/30" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-b from-transparent to-black" />
      </div>

      <Container className="relative z-10 flex flex-1 flex-col justify-end pb-16 pt-40">
        <Grid>
          <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
            <SectionMarker no="00" label={site.name} />
          </Reveal>
          <Reveal className="reveal-lg col-span-4 mt-10 sm:col-span-8 lg:col-span-11">
            <h1 className="display-1 text-balance text-white">
              {h.h1[0]}<br />{h.h1[1]}
            </h1>
          </Reveal>
          <Reveal delay={120} className="reveal-lg col-span-4 mt-5 sm:col-span-6 sm:col-start-3 lg:col-span-4 lg:col-start-9">
            <p className="text-base leading-normal text-white/80">{h.sub}</p>
          </Reveal>
        </Grid>
      </Container>
      <Container className="relative z-10 pb-8">
        <MoodMarquee />
      </Container>
    </section>
  );
}
