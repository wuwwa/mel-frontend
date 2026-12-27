import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { AmbientVideo, Reveal, Container, Grid, SectionMarker, WordmarkSignoff } from "@/components/primitives";
import { StudioConsole } from "@/components/studio/StudioConsole";
import "@/components/studio/studio-console.css";
import { studio, home, img, asset, srcSet } from "@/lib/content";

export const metadata: Metadata = pageMeta({
  title: "Studio",
  // "The same voice, in your hands." until the Chel flip (2026-07-31) — a link
  // preview may not count voices the homepage disproves.
  description: "The voices from the homepage, in your hands. Coming soon.",
  path: "/studio",
});

/**
 * /studio — a cinematic, image-led three-act preview (a fixed-dark page, like a film):
 *   01 the claim   — a full-bleed dusk vista (static), the headline set low over it.
 *   02 the instrument — the working console inside a contained canvas card (giga's "Agent
 *                       Canvas": a title + line left, UI-in-a-frame right), the
 *                       card's backdrop a warm domestic interior (a room, books, dusk light).
 *   03 the close   — a blue-hour photograph (someone alone with her phone, kept company) framed
 *                    beside the resolution. Then the Mel wordmark, bled into the footer.
 * Photos/video are full-bleed only in the hero; product UI and the closing portrait live in
 * contained frames — never a UI or a low-res image stretched edge to edge.
 *
 * "Coming soon" is carried by the counted dateline series (01 COMING SOON → 02 PREVIEW →
 * 03 FOR NOW), not a badge (copy law: demonstrate, don't explain). Nav is white-on-dark
 * throughout; the console keeps its fixed dark-glass identity.
 */
// The copy of this page baked into the Docker image differs in three datelines and one
// line of lead. See lib/content.ts (bundledLabel / bundledLead / bundledEyebrow) and
// scripts/build-bundled.mjs, which is the only build that sets this.
const BUNDLED = process.env.NEXT_PUBLIC_MEL_BUNDLED === "1";

export default function StudioPage() {
  const s = studio;
  return (
    <main className="bg-night">
      {/* 01 — Hero. A full-bleed dusk vista (static — no motion); the claim sits in the darkened
          lower third. The image IS the homepage hero file — a deliberate rhyme with the lead
          ("The same voice from the homepage") that also stops shipping identical bytes twice.
          Coupling: home wallpaper swaps overwrite hero-home.webp in place and restyle this too. */}
      <section data-nav-theme="dark" className="relative flex min-h-screen items-end overflow-hidden bg-night">
        <img
          src={img(home.hero.bg, 2560)}
          srcSet={srcSet(img(home.hero.bg), home.hero.bgWidths, home.hero.bgFullWidth)}
          sizes="100vw"
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_38%]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(to top, rgba(20,17,15,0.95) 0%, rgba(20,17,15,0.55) 26%, rgba(20,17,15,0.10) 52%, rgba(20,17,15,0.30) 78%, rgba(20,17,15,0.55) 100%)",
          }}
        />
        <Container className="relative z-10 pb-16 sm:pb-20">
          <Grid>
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
              <SectionMarker no="01" label={BUNDLED ? s.hero.bundledLabel : s.hero.label} />
            </Reveal>
            <Reveal delay={60} className="col-span-4 mt-8 sm:col-span-8 lg:col-span-9">
              <h1 className="display-1 text-balance text-white [text-shadow:0_2px_30px_rgba(0,0,0,0.35)]">{s.hero.title}</h1>
            </Reveal>
            <Reveal delay={120} className="col-span-4 mt-6 sm:col-span-6 lg:col-span-6">
              <p className="lead measure-narrow text-white/80">{BUNDLED ? s.hero.bundledLead : s.hero.lead}</p>
            </Reveal>
          </Grid>
        </Container>
      </section>

      {/* 02 — The instrument. Giga's "Agent Canvas": solid night ground, a title + line on the
          left, the console CENTRED in a contained canvas card on the right. The card's backdrop
          is a warm still-life (an olive branch, a sunlit wall) — calm, not a random landscape. */}
      <section data-nav-theme="dark" className="relative overflow-hidden bg-night pb-24 pt-16">
        <Container>
          <Grid>
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
              <SectionMarker no="02" label={BUNDLED ? s.instrument.bundledLabel : s.instrument.label} />
            </Reveal>
          </Grid>

          {/* the text sits centred against the tall canvas (giga: title + line beside the frame). */}
          <Grid className="mt-12 items-center gap-y-10">
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-5">
              <h2 className="display-2 text-balance text-white">{s.instrument.title}</h2>
              {/* the "line" this layout always reserved (title + line beside the frame) —
                  the live-capability copy, so the preview points at the product */}
              <p className="lead measure-narrow mt-6 text-white/80">{s.instrument.lead}</p>
            </Reveal>

            <Reveal delay={80} className="col-span-4 sm:col-span-8 lg:col-span-6 lg:col-start-7">
              <div className="relative flex min-h-[500px] items-center overflow-hidden rounded-2xl ring-1 ring-white/10 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.75)]">
                <img
                  src={img("/studio-scene.webp")}
                  alt=""
                  aria-hidden
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_38%]"
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(125% 105% at 50% 46%, rgba(20,17,15,0.5) 0%, rgba(20,17,15,0.4) 55%, rgba(20,17,15,0.26) 100%), linear-gradient(to bottom, rgba(20,17,15,0.34) 0%, rgba(20,17,15,0.1) 46%, rgba(20,17,15,0.34) 100%)",
                  }}
                />
                <div className="relative w-full p-6 sm:p-8">
                  <div className="mx-auto w-full max-w-[560px]">
                    <StudioConsole />
                  </div>
                </div>
              </div>
              {/* The door to the console's own page — the page the Docker image ships.
                  REBUILT 2026-07-26 (owner: "this /console link is subpar compared to the
                  rest of the site"). It was a floating right-aligned <p> at 11px/white-50,
                  which is the one piece of apparatus on this page that invented its own
                  treatment instead of using the site's. SectionMarker's docstring already
                  names the pattern — "a hairline rule with a mono label beneath it … a
                  section's one quiet link" — so this is that construction, mirrored: the
                  marker rules the TOP of the act, this rules the BOTTOM of it, in the same
                  face, size and tracking. Head above, folio below, the way the rest of the
                  site sets a page.
                  The whole row is the target, not the four words: a 24px-tall link at the
                  end of a 700px card is a target you have to aim at. The arrow travels on
                  hover, so the affordance is motion rather than a second colour.
                  RAISED 2026-07-26 (owner: "should be more prominent … a bit less subtle").
                  The construction is untouched — it is the rule-and-mono-label the section
                  marker uses, and that shape was the point of the rebuild — but the values
                  were pitched at a footnote: white/45 at 12px under a 700px card reads as a
                  caption of the thing above it, not as the way out of it. The label now sits
                  at full white and 13px with a brighter rule, which is the same contrast the
                  nav gives its own links, and hover moves to the RULE so there is still
                  somewhere for the state to go once the text is already white. */}
              <Link
                href={s.instrument.consoleCta.href}
                className="group mt-5 flex items-baseline justify-between gap-6 border-t border-white/35 pt-5 font-mono text-[13px] uppercase tracking-[0.12em] text-white transition-colors hover:border-white/70 focus-visible:border-white/70"
              >
                <span>{s.instrument.consoleCta.label}</span>
                <span aria-hidden className="transition-transform duration-300 ease-out group-hover:translate-x-1">→</span>
              </Link>
            </Reveal>
          </Grid>
        </Container>

        {/* THE PIPELINE LIVED HERE for one day (2026-07-26) and moved to the engine page the
            same day, at the owner's call. It was the same roadmap twice: this list was a
            strict subset of `howItWorks.roadmap` — four of its five phases, same
            descriptions, same statuses, reordered — so the site published one truth about
            what exists on two pages a nav click apart. content.ts already carried a
            "KEEP IN STEP WITH howItWorks.roadmap" warning and a note about the two pages
            disagreeing over Longform's status, which is what a duplicate always costs.
            The engine page is where a roadmap belongs, and one page owns it now. */}
      </section>

      {/* 03 — The close. The portrait is CONTAINED in a frame beside the text — never stretched
          full-bleed — so it stays sharp. The text leads (a big headline); the portrait is a
          supporting frame.
          The frame holds an ambient LOOP since 2026-07-26 (owner: a dandelion seed turning in
          backlit air, replacing the blue-hour still). AmbientVideo, not a bare <video>: it only
          fetches and decodes while on screen, and a reduced-motion or save-data visitor gets the
          poster and no bytes. 5:7, the frame this kit gives a ~9:16 source (the clip is 464x832)
          — the same rule CtaSection follows on the homepage. */}
      <section data-nav-theme="dark" className="relative overflow-hidden bg-night py-24">
        <Container>
          <Grid>
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
              <SectionMarker no="03" label={BUNDLED ? s.cta.bundledEyebrow : s.cta.eyebrow} />
            </Reveal>
          </Grid>

          <Grid className="mt-12 items-center gap-y-10">
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-7">
              <h2 className="display-1 text-balance text-white">{s.cta.title}</h2>
              {/* The way out of the page. It is the SAME CONSTRUCTION as act 02's console door
                  — a hairline rule with a mono label beneath it, the whole row a target, the
                  arrow travelling on hover — because this page settled that question on
                  2026-07-26 over two owner rounds, and a close that invents a second treatment
                  for "go here" throws the answer away. A pill button lived here for ten minutes
                  (owner: "doesn't feel right ... it has to make sense given the context of the
                  site"): `.pill` is Giga-replica furniture that appears exactly once elsewhere
                  on this whole site, on a media control, and 14px of white lozenge under a 7rem
                  headline reads as a widget dropped on a poster.
                  What separates it from act 02's is SCALE and PLACE, not vocabulary: it runs the
                  full width of the headline column rather than a card's, sits on the headline's
                  own baseline rhythm, and its label is a verb. The apparatus repeats; the type
                  above it is what makes this the louder of the two. Not shown in the bundled
                  build — that reader is already running the thing it asks for. */}
              {!BUNDLED && (
                <Link
                  href={s.cta.action.href}
                  className="group mt-12 flex items-baseline justify-between gap-6 border-t border-white/35 pt-6 font-mono text-[14px] uppercase tracking-[0.12em] text-white transition-colors hover:border-white/70 focus-visible:border-white/70"
                >
                  <span>{s.cta.action.label}</span>
                  <span aria-hidden className="transition-transform duration-300 ease-out group-hover:translate-x-1">→</span>
                </Link>
              )}
            </Reveal>
            <Reveal delay={80} className="col-span-4 sm:col-span-6 sm:col-start-2 lg:col-span-4 lg:col-start-9">
              <div className="relative overflow-hidden rounded-2xl ring-1 ring-white/10 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.75)]">
                <AmbientVideo
                  src={asset(s.cta.video.src)}
                  poster={asset(s.cta.video.poster)}
                  rate={s.cta.video.rate}
                  className="block aspect-[5/7] w-full object-cover"
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{ background: "linear-gradient(to top, rgba(14,15,20,0.5) 0%, rgba(14,15,20,0) 38%)" }}
                />
              </div>
            </Reveal>
          </Grid>
        </Container>
      </section>

      {/* The wordmark — a giant, quiet "Mel" that dissolves into the footer (the poster sign-off). */}
      <section data-nav-theme="dark" className="relative overflow-hidden bg-night">
        <WordmarkSignoff className="pt-16" />
      </section>
    </main>
  );
}
