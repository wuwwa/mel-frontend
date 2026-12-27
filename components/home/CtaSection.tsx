import Link from "next/link";
import { home } from "@/lib/content";
import { AmbientFoil, Reveal, Container, Grid, SectionMarker } from "@/components/primitives";

/** Homepage close — the WHITE POSTER (2026-07-04, third pass). The loudest typographic
 *  moment on the site is deliberately the black-on-white one: a huge medium grotesk
 *  statement on paper-white, the classic Swiss page. Buttonless since 2026-07-03.
 *
 *  THE PORTRAIT PANEL IS GONE (2026-08-01). It sat at cols 7-11 while the h2 spanned 11,
 *  and 11 + 5 does not fit in 12, so the grid pushed it onto a row of its own: the close
 *  read as two stacked rows, and the ~670x666 of white beside the image was LEFTOVER, not
 *  composed. Its sibling proves the point — subpage/CtaBlock's light variant shares ONE
 *  row (h2 in 7, copy from 9, `items-start`), which is why only this close looked empty.
 *  The slot had already churned three tenants (olive-vase still -> blue-hour still -> the
 *  night-windows loop), so the slot went rather than a fourth occupant. The clip moved to
 *  /contact, which has a frame its 464x832 can actually fill.
 *
 *  THE STATEMENT IS SET ONE CLAUSE PER LINE. `text-balance` used to break it as
 *  "One engine. One / GPU. One machine." — a three-clause sentence cut inside its second
 *  clause. The breaks are decided now, the way the hero sets its h1 (home.hero.h1). The h2
 *  declares 7 columns because 7 is what the type uses; 11 was a span nothing reached.
 *
 *  THE MARKER CARRIES THE ONE WAY OUT (2026-08-01, owner's pick: /studio). Section 01 has
 *  used this `meta` apparatus since 2026-07-15; this is the first CLOSE to use it. It is a
 *  link on the running-head rule, not a button, so the close stays buttonless — and the
 *  rule stops being a full-width line with 130px of text at one end. The label matches
 *  /request's own door to the same place ("Open Studio"): one name per thing.
 *
 *  Do NOT re-add: a copy paragraph under the h2 (retired 2026-07-12 — the h2 carries the
 *  close alone), or a giant "Mel" sign-off (added and removed 2026-07-19; the subpages
 *  carry the wordmark, this close does not). */
export function CtaSection() {
  const c = home.cta;
  return (
    <section data-nav-theme="light" className="relative overflow-hidden bg-white pt-24 text-night">
      <Container>
        <Grid>
          <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
            <SectionMarker
              label={c.eyebrow}
              tone="light"
              meta={
                <Link href={c.exit.href} className="transition-colors hover:text-night">
                  {c.exit.label} <span aria-hidden>↗</span>
                </Link>
              }
            />
          </Reveal>
          <Reveal delay={80} className="col-span-4 mt-10 sm:col-span-8 lg:col-span-7">
            {/* No `text-balance`: every break here is authored, and balancing a block whose
                lines are already decided is how the clause got cut in half the first time. */}
            <h2 className="display-1">
              {c.h2.map((line) => (
                <span key={line} className="block">{line}</span>
              ))}
            </h2>
          </Reveal>
        </Grid>
      </Container>
      {/* The homepage close ends on the ambient band and nothing else. A giant "Mel" sign-off
          was added here 2026-07-19 and removed the same day (owner: "revert the mel thing and
          get rid of it") — first stacked under this band, then laid over it. Neither stuck.
          Don't re-add it: the subpages carry the wordmark, this close does not. */}
      {/* The band is PROCEDURAL since 2026-07-25 (AmbientFoil + lib/foil-shader):
          same 320px strip, same veil, same look, generated on the GPU instead of
          streamed from home.cta.video — a 9 MB clip that came off the giga.ai
          asset mirror. Nothing about the composition changed. */}
      <div className="pointer-events-none relative mt-20 h-[320px] w-full">
        <AmbientFoil className="absolute inset-0 size-full" />
        <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(to bottom, #fff 0%, rgba(255,255,255,0.72) 45%, #fff 100%)" }} />
      </div>
    </section>
  );
}
