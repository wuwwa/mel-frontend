import { home, asset } from "@/lib/content";
import { AmbientVideo, Reveal, Container, Grid, SectionMarker } from "@/components/primitives";

/** Homepage close — the WHITE POSTER (2026-07-04, third pass). The loudest
 *  typographic moment on the site is deliberately the black-on-white one: a huge
 *  medium grotesk statement on paper-white, the classic Swiss page. The statement stands
 *  alone (copy retired 2026-07-12), the portrait (a document not a mood) offset
 *  right; cols 1–6 and 12 stay open as active white space. Buttonless since 2026-07-03.
 *  Portrait panel (2026-07-09): a still blue-hour image (`portraitImage`) when set,
 *  else the night-windows ambient loop. The still is tall (~9:16), so it takes a
 *  5:7 frame vs. the video's 4:5. */
export function CtaSection() {
  const c = home.cta;
  const portraitImage = "portraitImage" in c ? (c as { portraitImage?: string }).portraitImage : undefined;
  return (
    <section data-nav-theme="light" className="relative overflow-hidden bg-white pt-24 text-night">
      <Container>
        <Grid>
          <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
            <SectionMarker no="03" label={c.eyebrow} tone="light" />
          </Reveal>
          <Reveal delay={80} className="col-span-4 mt-10 sm:col-span-8 lg:col-span-11">
            <h2 className="display-1 text-balance">{c.h2}</h2>
          </Reveal>
          <Reveal delay={140} className="col-span-4 mt-12 sm:col-span-6 lg:col-span-5 lg:col-start-7">
            <div className="w-full overflow-hidden">
              {portraitImage ? (
                <img
                  src={asset(portraitImage)}
                  alt="A person sitting alone in the blue-hour dark, lit only by the phone in their hands."
                  loading="lazy"
                  className="aspect-[5/7] w-full object-cover"
                />
              ) : (
                <AmbientVideo src={asset(c.portraitVideo)} poster={asset(c.portraitPoster)} className="aspect-[4/5] w-full object-cover" />
              )}
            </div>
          </Reveal>
        </Grid>
      </Container>
      {/* The homepage close ends on the ambient band and nothing else. A giant "Mel" sign-off
          was added here 2026-07-19 and removed the same day (owner: "revert the mel thing and
          get rid of it") — first stacked under this band, then laid over it. Neither stuck.
          Don't re-add it: the subpages carry the wordmark, this close does not. */}
      <div className="pointer-events-none relative mt-20 h-[320px] w-full">
        <AmbientVideo className="absolute inset-0 size-full object-cover" src={asset(c.video)} />
        <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(to bottom, #fff 0%, rgba(255,255,255,0.72) 45%, #fff 100%)" }} />
      </div>
    </section>
  );
}
