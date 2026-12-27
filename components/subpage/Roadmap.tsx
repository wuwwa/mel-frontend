import type { CSSProperties } from "react";
import { Reveal, Container, Grid } from "@/components/primitives";

export type RoadmapPhase = {
  /** Phase name ("Research", "Longform", "Locally hosted", "Cloud", "Conversational"). */
  name: string;
  /**
   * Optional one-line description. UNUSED since 2026-08-01 (owner: "the less words the
   * better") — the canonical roadmap runs names and statuses only. Two earlier desc styles
   * both failed: clipped comma-pairs ("Any mood, one identity") read as template, and the
   * plain-sentence rewrite was still more words than the line needs. The slot stays for a
   * scoped timeline that genuinely needs a qualifier.
   */
  desc?: string;
  /** Status word ("Shipped" / "In progress" / "Planned"). Words, never invented dates. */
  status: string;
  /** done = the line has passed it · current = the pulse sits here · ahead = hollow. */
  state: "done" | "current" | "ahead";
};

export type RoadmapProps = {
  phases: RoadmapPhase[];
  /** Page accent (passed as data; hexes live in lib/content.ts). */
  accent?: string;
  /**
   * Print the mono `PHASE NN` kicker over each node. Default true — /how-it-works owns the
   * canonical, numbered product roadmap.
   *
   * /studio passes false, and that is not a style preference: the kicker is derived from the
   * index, so a second timeline holding a different set of phases would print PHASE 01 over
   * "The studio" while the engine page prints PHASE 02 over the same phase. Two numbers for
   * one thing, on two pages a visitor reaches from the same nav. Numbers belong to the one
   * canonical list; a scoped line runs without them.
   */
  numbered?: boolean;
};

/**
 * The roadmap, v4 (2026-07-19): the industry-standard phase timeline. One
 * progress line, a node per phase, and under each node a mono PHASE NN kicker,
 * a product-style name, a clipped noun line, and a status word. The line is
 * filled to wherever the work actually stands; the current phase breathes with
 * the same pulse the eyebrow dots already carry site-wide. Nothing explains
 * anything: names and statuses only (owner, 2026-07-19: "extremely high
 * level ... name them phases or even products").
 *
 * ≥sm the timeline runs horizontally (segments bridge the grid gaps with a
 * negative right inset so the line reads continuous); on phones it becomes the
 * classic vertical rail. Segments draw in sequence on scroll-in (each carries
 * an inline delay) off the ONE wrapping Reveal — the traveling line is the
 * stagger, so the text arrives together and nothing else moves. Node and rail
 * spans are direct children of the positioned <li>, never of the Reveal div:
 * Reveal animates transform, and a transformed ancestor would become their
 * containing block mid-entrance. No-JS and reduced-motion readers see the
 * finished line.
 *
 * v1 was a status-grouped vertical rail, v2 the HUD/Morse manifest, v3 a prose
 * ledger under a horizon photograph. All three explained too much.
 */
export function Roadmap({ phases, accent = "var(--color-ember)", numbered = true }: RoadmapProps) {
  const current = phases.findIndex((p) => p.state === "current");
  /**
   * The node the drawn line has reached. The current phase if one exists (the line delivers
   * you to the pulse); with no current phase the line stops at the LAST DONE node — it used
   * to fill the whole grid, which was written for an all-done list and, once the roadmap
   * held done + planned with nothing in between (Cloud cut 2026-08-01), painted the line
   * into a planned phase's hollow node and claimed the entire roadmap was finished. A fully
   * done list still fills the line to the grid edge.
   */
  const lastDone = phases.reduce((acc, p, i) => (p.state === "done" ? i : acc), -1);
  const reached = current !== -1 ? current : phases.every((p) => p.state === "done") ? phases.length : lastDone;
  const dim = "rgba(255,255,255,0.16)";

  /**
   * FOUR PHASES OR FIVE (2026-07-26). Four divide the field grid exactly — 4 × 3 at lg, 4 × 2
   * at sm — which is what every span here was written against. Five divide neither: 5 × 3
   * overflows to a second row at lg, and 5 × 2 overflows at sm.
   *
   * So a five-phase line stays the phone RAIL until lg, where it goes 2 + 2 + 2 + 2 + 4. The
   * last phase takes the spare four columns rather than leaving them blank, which also keeps
   * the promise the final segment makes: the line runs on past the last node to the edge of
   * the grid, not to some column short of it.
   *
   * Every class below is a literal in both branches — Tailwind only sees what it can read in
   * the source, so these cannot be built from fragments.
   */
  const wide = phases.length <= 4;
  const liCls = wide
    ? "relative col-span-4 pb-12 pl-9 last:pb-0 sm:col-span-2 sm:pb-0 sm:pl-0 lg:col-span-3"
    // sm:col-span-8 is load-bearing: without it the li keeps col-span-4 inside the 8-column
    // sm grid, so five phases sit TWO ACROSS while still drawing the vertical rail — each
    // rail running down into the gap beside its neighbour. Below lg this layout is the rail,
    // and a rail needs one phase per row.
    : "relative col-span-4 pb-12 pl-9 last:pb-0 sm:col-span-8 lg:col-span-2 lg:pb-0 lg:pl-0 lg:last:col-span-4";
  const railCls = wide
    ? "phase-seg-y absolute bottom-0 left-[4.5px] top-5 w-px sm:hidden"
    : "phase-seg-y absolute bottom-0 left-[4.5px] top-5 w-px lg:hidden";
  const segCls = wide
    ? "phase-seg-x absolute left-4 top-[4.5px] hidden h-px sm:block"
    : "phase-seg-x absolute left-4 top-[4.5px] hidden h-px lg:block";
  const bodyCls = wide ? "flex h-full flex-col sm:pt-8" : "flex h-full flex-col lg:pt-8";
  const statusCls = wide
    ? "mt-6 font-mono text-[11px] uppercase tracking-[0.16em] sm:mt-auto sm:pt-6"
    : "mt-6 font-mono text-[11px] uppercase tracking-[0.16em] lg:mt-auto lg:pt-6";

  return (
    <Container className="pb-28 pt-14 lg:pt-16">
      <Reveal>
        <Grid as="ol" className="gap-y-0">
          {phases.map((p, i) => {
            const passed = i < reached;
            const segColor = passed ? accent : dim;
            const segDelay = `${150 + i * 380}ms`;
            return (
              <li key={p.name} className={liCls}>
                {/* the node */}
                <span
                  aria-hidden
                  className={`absolute left-0 top-1.5 size-2.5 rounded-full sm:top-0 ${p.state === "current" ? "phase-pulse" : ""}`}
                  style={
                    p.state === "done"
                      ? { background: accent }
                      : p.state === "current"
                        ? ({ background: "var(--color-night)", border: `2px solid ${accent}`, "--phase-accent": accent, animationDelay: `${150 + reached * 380}ms` } as CSSProperties)
                        : { background: "var(--color-night)", border: "1px solid rgba(255,255,255,0.3)" }
                  }
                />
                {/* phone rail: this node down to the next, drawn top to bottom */}
                {i < phases.length - 1 && (
                  <span
                    aria-hidden
                    className={railCls}
                    style={{ background: segColor, animationDelay: segDelay }}
                  />
                )}
                {/* ≥sm rail: this node toward the next, bridging the grid gap; the last
                    segment is the line running on past the final phase to the edge */}
                <span
                  aria-hidden
                  className={segCls}
                  style={{ background: segColor, animationDelay: segDelay, right: i === phases.length - 1 ? 0 : "-1.5rem" }}
                />
                {/* h-full + status on mt-auto: grid rows stretch the cells equal, so the
                    status words share one baseline even when a desc wraps at sm widths */}
                <div className={bodyCls}>
                  {numbered && (
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/55">Phase {String(i + 1).padStart(2, "0")}</p>
                  )}
                  <h3 className={`display-3 ${numbered ? "mt-3" : ""} ${p.state === "ahead" ? "text-white/70" : "text-white"}`}>{p.name}</h3>
                  {p.desc && (
                    <p className={`mt-2 text-sm leading-relaxed ${p.state === "ahead" ? "text-white/55" : "text-fog"}`}>{p.desc}</p>
                  )}
                  <p
                    className={statusCls}
                    style={{ color: p.state === "current" ? accent : p.state === "done" ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.55)" }}
                  >
                    {p.status}
                  </p>
                </div>
              </li>
            );
          })}
        </Grid>
      </Reveal>
    </Container>
  );
}
