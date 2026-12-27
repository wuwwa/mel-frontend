import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { Container, Grid } from "@/components/primitives";
import { StudioConsole } from "@/components/studio/StudioConsole";
import "@/components/studio/studio-console.css";
import { studio, site } from "@/lib/content";

export const metadata: Metadata = pageMeta({
  title: studio.consolePage.title,
  description: studio.consolePage.description,
  path: "/studio/console",
});

/**
 * /studio/console — the console as its own page (2026-07-24). The SAME glass instrument
 * from /studio act 02, on the field grid with a ground behind it. Reached by the quiet
 * link below the canvas card — not in the nav, deliberately not in the sitemap. This is
 * the ONLY page the Docker image ships (served there at /, /studio and /studio/console),
 * so the bundled build (where Nav and Footer render null) must stand alone; on the site it
 * sits under the global nav like any dark page.
 *
 * REBUILT 2026-07-26 (owner: "looks VERY VERY VERY AI … generic … boxy", pointing at
 * /studio as the reference). The console itself was never the problem — it renders
 * byte-identical here and in act 02. This file was. Three defects, all in the surround:
 *
 *  1. NO GROUND. `.app` declares backdrop-filter: blur(30px) saturate(1.7), a translucent
 *     fill and a 70px black shadow. Over a solid `bg-night` all three are no-ops — blurring
 *     a constant returns the constant, there is no chroma to saturate, and a black shadow on
 *     near-black is invisible. The card composited ~4/255 off the page, so the entire glass
 *     material reduced to a 1px hairline: the stock glassmorphism rectangle. Act 02 hands the
 *     same component a photograph to frost. The `ground` layer below is the cheap equivalent
 *     — two off-axis radials that CROSS the card (never a halo ringing it, which is its own
 *     SaaS tell), so the shell finally has something to blur, saturate and cast onto.
 *     Keep `overflow-hidden` on <main>: on the site build the white Footer starts directly
 *     under this section, and warm bleed across that seam reads as a rendering bug.
 *
 *  2. NO GRID. It was `flex items-center justify-center` around `max-w-[560px]` — the only
 *     route on the site importing neither Container nor Grid, and four near-equal margins
 *     around one object, which is the default every generated page ships. Now the field
 *     grid: console in columns 7-12 (act 02's exact span, so the two instances stay twins),
 *     the caption in 1-5, and column 6 left empty as a designed interval.
 *
 *  3. THE CARD MOVED. `justify-center` derived the card's top edge from its own height, so
 *     it sat at y≈262 in demo and y≈85 in setup — 175px of travel between two states of one
 *     page, and it jumped again whenever the Advanced drawer opened. The top line is fixed
 *     now; states grow downward from it.
 *
 * The console keeps `max-w-[560px]` deliberately. Act 02 renders at exactly 560 at both 1440
 * and 1920, so widening here would make the twins diverge at the one measurement the owner
 * asked to match. `ml-auto` lands it on the right gutter line instead.
 */
const BUNDLED = process.env.NEXT_PUBLIC_MEL_BUNDLED === "1";

export default function ConsolePage() {
  const cp = studio.consolePage;
  return (
    <main data-nav-theme="dark" className="relative overflow-hidden bg-night">
      {/* The room. Painted, not photographed — .studio-ground in globals.css carries the
          reasoning (this is the Docker image's only page, so it must render with no network,
          no GPU and no curated file). It is what the console's backdrop-filter frosts. */}
      <div aria-hidden className="studio-ground">
        <div className="studio-ground__bed" />
        <span className="studio-ground__mark h-serif">{site.name}</span>
        <div className="studio-ground__grain" />
      </div>

      {/* No vertical centring, and that is the point (see 3 above): the top line is a constant
          of the PAGE, not an output of the card's height. Site build clears the h-14 nav and
          then some; the bundled build has no nav, so it starts higher. Both keep min-h-dvh so
          the ground covers the viewport when the console is short. */}
      <div className={(BUNDLED ? "pt-20 pb-20" : "pb-24 pt-32") + " relative min-h-dvh"}>
        <Container>
          {/* items-start: the caption's first line sits level with the console's rail. That
              alignment holds in every state, whereas anything centred moves the moment the
              drawer opens or the setup panel appears. */}
          <Grid className="items-start gap-y-12">
            {/* The page's one spoken line. Same string, owner-ratified 2026-07-25 — set in the
                PAGE's voice (sans, readable) rather than the 10px mono it used to share with
                the console's own fine print, which stacked two near-identical grey whispers
                38px apart. The console's mono is now the only mono on screen: instrument
                voice inside the glass, page voice outside it. */}
            {/* The left field carries the page's one large gesture. Before this it held a
                single 10px mono line and 600px of nothing, which is why the composition still
                read as a card floating in a void even after the grid landed: there was no
                scale relationship anywhere on the page — 10px mono against 10px mono.
                Now there are three sizes doing three jobs. The serif states the loop, the
                sans places you, and the console's mono is the instrument's own voice; the
                display line names text → mood → transport in the order the regions sit, so
                the console no longer has to instruct anyone from inside. */}
            {/* No order swap: DOM order (thesis, then console) holds at every width. It used
                to put the console first on phones, back when this column was a single 10px
                caption and getting the instrument on screen was worth more than reading it.
                A display headline that arrives AFTER the thing it introduces reads as a
                stray caption, and three short lines cost ~150px to fix that. */}
            <div className="col-span-4 sm:col-span-8 lg:col-span-5">
              {/* One line per sentence, and the break is structural rather than a
                  consequence of the column width. Three imperatives stacked read as the
                  three moves they are — and they sit opposite the three regions of the
                  console in the same order. Left to the browser, `text-balance` broke it
                  as "Type a line. Pick a / feeling. Hear it back.", splitting a phrase
                  across lines to even out two ragged edges: correct for prose, wrong for
                  a list wearing a sentence's punctuation. */}
              <h1 className="h-serif text-[clamp(2rem,3.4vw,3rem)] leading-[1.08] tracking-[-0.01em] text-white">
                {cp.title2.split(/(?<=\.)\s+/).map((line) => (
                  <span key={line} className="block">{line}</span>
                ))}
              </h1>
              {/* ONE LINE (owner, 2026-07-26: "make this text smaller so it fits on one
                  line"). Two things were breaking it, and the cap was the bigger one: at
                  `text-base` inside `max-w-[42ch]` the sentence had ~336px for 61 characters,
                  so it wrapped at every width on the site. The measure comes off and the size
                  steps to 13px — the scale /request already uses for a secondary line — which
                  needs ~400px against the 490-530px this column runs from 1280 up. No
                  `whitespace-nowrap`: below that the column is genuinely too narrow, and a
                  sentence that wraps is better than one that overhangs the grid. */}
              <p className="mt-6 text-[13px] leading-relaxed text-white/60">
                {BUNDLED ? (
                  cp.captionBundled
                ) : (
                  <>
                    {cp.captionSite}
                    <Link
                      href={cp.captionSiteCta.href}
                      className="text-white/90 underline decoration-white/30 underline-offset-4 transition hover:decoration-white"
                    >
                      {cp.captionSiteCta.label}
                    </Link>
                    .
                  </>
                )}
              </p>
            </div>

            <div className="col-span-4 sm:col-span-8 lg:col-span-6 lg:col-start-7">
              <div className="ml-auto w-full max-w-[560px]">
                <StudioConsole />
              </div>
            </div>
          </Grid>
        </Container>
      </div>
    </main>
  );
}
