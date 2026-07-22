import type { ReactNode } from "react";
import { img } from "@/lib/content";
import { Reveal, Container, Grid, SectionMarker } from "@/components/primitives";

export type PageHeroProps = {
  /** Section label, rendered in the numbered marker (e.g. "The engine"). */
  label?: string;
  /** Section number for the marker. */
  no?: string;
  /** Retained for compat; the marker carries the ember accent itself. */
  accent?: string;
  icon?: string;
  title: ReactNode;
  lead: string;
  minis: { title: string; desc: string }[];
  bg?: string;
  media?: ReactNode;
  mediaDissolve?: boolean;
  children?: ReactNode;
};

/**
 * Subpage opener — poster register, one step calmer than the homepage (2026-07-04,
 * third pass): marker over a hairline, a big medium grotesk statement flush-left,
 * then the book-page row: lead in cols 1–6, the feature trio (hairline-ruled, the
 * book's divider-trio idiom) offset into cols 8–12, all on one baseline.
 */
export function PageHero({ label, no = "01", title, lead, minis, bg, media, mediaDissolve = true, children }: PageHeroProps) {
  return (
    <section data-nav-theme="dark" className="relative overflow-hidden bg-night pb-20 pt-40 text-white">
      {bg && (
        <>
          <div className="absolute inset-x-0 top-0 h-full bg-cover bg-center"
            style={{ backgroundImage: `url('${img(bg, 1920)}')`, maskImage: "linear-gradient(rgb(0,0,0) 54%, rgba(0,0,0,0) 70%)", WebkitMaskImage: "linear-gradient(rgb(0,0,0) 54%, rgba(0,0,0,0) 70%)" }} />
          {/* top scrim: the fixed nav renders transparent until scroll, so white nav links
              need a dark seat over a bright wash top (the door image's pale sky read ~2.8:1) */}
          <div aria-hidden className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-night/75 to-transparent" />
          {/* phone-only headline seat: at 375 the display-1 stack descends into the image's
              bright horizon band (~1.2-2.9:1 behind the glyphs). Holds >=~55% night through
              the band; >=sm the headline sits below the band on dark ground, so hidden. */}
          <div aria-hidden className="absolute inset-x-0 top-0 h-[30rem] bg-gradient-to-b from-night/75 via-night/60 via-60% to-transparent sm:hidden" />
        </>
      )}
      <Container className="relative z-10">
        <Grid>
          {label && (
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
              <SectionMarker no={no} label={label} />
            </Reveal>
          )}
          <Reveal delay={60} className="col-span-4 mt-10 sm:col-span-8 lg:col-span-11">
            <h1 className="display-1 text-balance">{title}</h1>
          </Reveal>
        </Grid>
        <Grid className="mt-16 items-start">
          <Reveal delay={120} className="col-span-4 sm:col-span-8 lg:col-span-6"><p className="lead measure text-fog">{lead}</p></Reveal>
          {/* lg:pt-2 = the measured 8px that seats the mini titles on the lead's first baseline */}
          <div className="col-span-4 sm:col-span-8 lg:col-span-5 lg:col-start-8 lg:pt-2">
            <div className="grid grid-cols-1 gap-6 min-[520px]:grid-cols-3">
              {minis.map((m, i) => (
                <Reveal key={m.title} delay={i * 90}>
                  <div className="border-l border-white/15 pl-4">
                    <p className="text-sm font-medium text-white">{m.title}</p>
                    <p className="mt-2 text-sm text-fog">{m.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </Grid>
        {media && <Reveal delay={150}><div className="mt-16" style={mediaDissolve ? { maskImage: "linear-gradient(rgb(0,0,0) 45%, rgba(0,0,0,0) 80%)", WebkitMaskImage: "linear-gradient(rgb(0,0,0) 45%, rgba(0,0,0,0) 80%)" } : undefined}>{media}</div></Reveal>}
        {children}
      </Container>
    </section>
  );
}
