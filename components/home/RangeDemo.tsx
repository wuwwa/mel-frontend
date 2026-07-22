"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { home } from "@/lib/content";
import { registerAudio } from "@/lib/audio-bus";
import { mixHex } from "@/lib/orb-paint";
import { Reveal, Container, Grid, SectionMarker } from "@/components/primitives";

/**
 * The range (2026-07-16, user) — the homepage's PROOF surface: ONE quote read in several tonal
 * contexts, where the tone is what decides what the words MEAN (see lib/content.ts home.range for the
 * quote-tonals provenance). The line is set big in Mel's serif "her voice" register; the chips beneath
 * it (labelled by context) play the same line in that reading. The words never change — that IS the
 * proof.
 *
 * Audio: public/audio/range/<context>.wav (played directly). Until the clips exist, home.range.ready
 * is false and the chips render inert with a quiet "in production" mark. One <audio>, switched per
 * take; only one plays at a time. The selected chip is marked by brighter text + a faint fill (the
 * per-chip accent dots were removed 2026-07-16, user) — nothing here needs a reduced-motion guard.
 */
export function RangeDemo() {
  const r = home.range;
  const audioRef = useRef<HTMLAudioElement>(null);
  const [active, setActive] = useState<string | null>(null);

  // Join the sitewide "one voice at a time" bus (lib/audio-bus): starting the orb
  // (section 01) pauses a range take mid-line and clears its chip, and vice versa —
  // Mel never speaks over herself across the two sections.
  useEffect(() => {
    const a = audioRef.current;
    return a ? registerAudio(a, () => setActive(null)) : undefined;
  }, []);

  function toggle(take: (typeof r.takes)[number]) {
    const a = audioRef.current;
    if (!a || !r.ready) return;
    if (active === take.key) { a.pause(); setActive(null); return; }
    a.src = take.src;
    a.currentTime = 0;
    setActive(take.key);
    void a.play().catch(() => setActive(null));
  }

  // The quote's gradient FILL (Stripe gradient-text idiom) recolours to whichever take is
  // playing: its accent leads, a white-lifted highlight sits beside it, and a house-violet
  // anchor closes the sweep — so every mood keeps a purple thread (and stays bright enough to
  // read on the night bg). No selection → the CSS default purple trio. The stops are typed
  // via @property, so pressing a chip flows the fill into that mood's colour and eases back.
  const activeTake = r.takes.find((t) => t.key === active);
  const auroraVars = activeTake
    ? ({
        "--aurora-a": activeTake.accent,
        "--aurora-b": mixHex(activeTake.accent, "#ffffff", 0.40),
        "--aurora-c": "#8b5cf6",
      } as CSSProperties)
    : undefined;

  return (
    <section data-nav-theme="dark" className="bg-night pb-24 pt-6">
      <Container>
        <Grid>
          <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
            <SectionMarker no="02" label={r.eyebrow} />
          </Reveal>

          {/* the line — the centerpiece, in her serif voice; unchanged across all three tones */}
          <Reveal delay={80} className="col-span-4 mt-8 sm:col-span-8 lg:col-span-9">
            <p
              className="range-quote h-serif text-balance text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.3]"
              style={auroraVars}
            >
              &ldquo;{r.sentence}&rdquo;
            </p>
          </Reveal>

          {/* The proof line + its controls, bound into ONE baseline row: the label sits
              left and the four takes follow it — its "Four meanings." literally introduces
              the four chips (Fond · Confront · Teasing · Wounded). Stacks on small screens;
              on desktop it's a single control line under the quote, echoing the 02 marker's
              label/meta row above, so it never reads as a stray second section marker. */}
          <Reveal delay={140} className="col-span-4 mt-8 sm:col-span-8 lg:col-span-12">
            <div className="flex flex-col gap-y-4 lg:flex-row lg:items-baseline lg:gap-x-10">
              <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-white/45 lg:shrink-0">{r.caption}</p>
              {/* register chips — borderless mono; the one playing brightens + gets a faint fill */}
              {/* -ml-3.5 cancels the first chip's px-3.5 so its TEXT lands on the column edge
                  (aligned with the label + quote) when stacked; reset on desktop, where the
                  label anchors the left edge and the chips sit to its right. */}
              <div
                role="group"
                aria-label="Hear the same line in four tones"
                className={`-ml-3.5 flex flex-wrap items-center gap-x-2 gap-y-2 lg:ml-0 ${r.ready ? "" : "pointer-events-none opacity-50"}`}
              >
                {r.takes.map((t) => {
                  const on = active === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => toggle(t)}
                      disabled={!r.ready}
                      aria-pressed={on}
                      aria-label={`Hear the same line, ${t.label.toLowerCase()}`}
                      style={{ "--chip": t.accent } as CSSProperties}
                      className="range-chip inline-flex items-center rounded-full px-3.5 py-1.5 font-mono text-[12px] uppercase tracking-[0.14em] outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-2 focus-visible:ring-offset-night"
                    >
                      {t.label}
                    </button>
                  );
                })}
                {!r.ready && (
                  <span className="ml-2 font-mono text-[10px] lowercase tracking-[0.14em] text-white/30">in production</span>
                )}
              </div>
            </div>
          </Reveal>
        </Grid>
      </Container>

      <audio ref={audioRef} preload="none" crossOrigin="anonymous" onEnded={() => setActive(null)} />
    </section>
  );
}
