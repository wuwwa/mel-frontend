import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";
import { home } from "@/lib/content";
import { Reveal, Container, Grid, SectionMarker } from "@/components/primitives";
import { Hero, MoodPlayer, RangeDemo, CtaSection } from "@/components/home";

// The homepage is the most-shared page — give it a descriptive title + share
// card rather than the bare brand name the layout falls back to.
export const metadata: Metadata = pageMeta({
  title: "Mel: one voice, every mood",
  description:
    "Hear Mel, one cloned voice in eight moods: warm, supportive, excited, soothing, curious, playful, earnest, and with you. Generated and played entirely on a machine you own, with nothing leaving it.",
  path: "/",
});

export default function Home() {
  return (
    <main>
      <Hero />
      {/* The page is the voice: two demos carry it. Everything that used to TALK
          about the voice (intro card-grids, stat band, range/room panels, roadmap)
          was cut — the demos prove it better than copy does. */}
      <div data-nav-theme="dark" className="relative isolate bg-night pb-2 pt-12 min-[810px]:pt-16">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px] bg-gradient-to-b from-black to-transparent" />
        {/* VOICE — the section head is placed asymmetrically on the 12-col field grid
            (cols 1-7), leaving the right columns as ACTIVE white space (Muller-
            Brockmann's "never equal margins", expressed by column span). The orb stays
            the section's centered moment, below the head; the Hero is the site's one
            fully-centered movement. MoodPlayer's own py provides the gap to the orb. */}
        <Container id="voice" className="scroll-mt-24">
          <Grid>
            <SectionMarker
              no="01"
              label={home.voice.eyebrow}
              meta={<Link href="/how-it-works" className="transition-colors hover:text-white">How Mel is made <span aria-hidden>↗</span></Link>}
              className="col-span-4 sm:col-span-8 lg:col-span-12"
            />
            <Reveal delay={90} className="col-span-4 mt-6 sm:col-span-8 lg:col-span-6">
              <h2 className="display-2 max-w-[16ch] text-balance text-white">
                {home.voice.title}
              </h2>
            </Reveal>
          </Grid>
          {/* The orb is the site's ONE centered element — deliberately. Its
              interaction is radial (reach up/down/left/right into the moods), so it
              needs equal room in every direction; biasing it onto a grid column would
              bias the reach. A radially symmetric object centered on an otherwise
              flush-left page is the classic Swiss-poster exception (musica viva), and
              the contrast with the strict spreads around it is the point. */}
          <div id="read-along" className="scroll-mt-24"><MoodPlayer /></div>
          {/* The readings live INSIDE the orb (2026-07-12, "just integrate it in"):
              after her greeting, each press at her center reads a page - see
              MoodPlayer + home.voice.longformBreath.reads. The coda title row that
              sat here is retired (LongformBreath.tsx, header notes), as was the
              standalone reading section before it (LongformPlayer.tsx). Slot
              history: iterations B "the score", C "the handoff" (shelved, liked,
              _backlog/LongformHandoff.tsx), D "the spread", E "the breath", F "the
              quiet page", G "the aside" -> the coda row -> the orb itself.
              #read-along (nav + footer anchor) rides the orb's wrapper above. */}
        </Container>
      </div>
      {/* 02 — THE RANGE: the proof surface (2026-07-15). One passage, three moods, the
          words unchanged — the "it's generated, not recorded eight times" demo the orb's
          folded-in range used to carry, made explicit and short again. Dark, continuing the
          night before the white close. Inert until home.range.ready (audio in production).
          (An earlier 02, the galaxy trial — the disc painted as deep space — lived here for a
          few hours on 2026-07-12; shelved same day, engine kept at lib/galaxy-paint.ts.) */}
      <RangeDemo />
      {/* one white closing movement: the poster close (now 03) */}
      <div id="close" className="scroll-mt-24"><CtaSection /></div>
    </main>
  );
}
