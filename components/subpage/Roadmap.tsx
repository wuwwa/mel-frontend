import type { CSSProperties } from "react";
import { Reveal, Container, Grid } from "@/components/primitives";

export type RoadmapPhase = {
  /** Product-style phase name ("The voice", "The studio", "Longform", "Live"). */
  name: string;
  /** Clipped noun line, no trailing period (the mini/feature convention). */
  desc: string;
  /** Status word ("Shipped" / "In progress" / "Planned"). Words, never invented dates. */
  status: string;
  /** done = the line has passed it · current = the pulse sits here · ahead = hollow. */
  state: "done" | "current" | "ahead";
};

export type RoadmapProps = {
  phases: RoadmapPhase[];
  /** Page accent (passed as data; hexes live in lib/content.ts). */
  accent?: string;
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
export function Roadmap({ phases, accent = "var(--color-ember)" }: RoadmapProps) {
  const current = phases.findIndex((p) => p.state === "current");
  const reached = current === -1 ? phases.length : current;
  const dim = "rgba(255,255,255,0.16)";

  return (
    <Container className="pb-28 pt-14 lg:pt-16">
      <Reveal>
        <Grid as="ol" className="gap-y-0">
          {phases.map((p, i) => {
            const passed = i < reached;
            const segColor = passed ? accent : dim;
            const segDelay = `${150 + i * 380}ms`;
            return (
              <li key={p.name} className="relative col-span-4 pb-12 pl-9 last:pb-0 sm:col-span-2 sm:pb-0 sm:pl-0 lg:col-span-3">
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
                    className="phase-seg-y absolute bottom-0 left-[4.5px] top-5 w-px sm:hidden"
                    style={{ background: segColor, animationDelay: segDelay }}
                  />
                )}
                {/* ≥sm rail: this node toward the next, bridging the grid gap; the last
                    segment is the line running on past the final phase to the edge */}
                <span
                  aria-hidden
                  className="phase-seg-x absolute left-4 top-[4.5px] hidden h-px sm:block"
                  style={{ background: segColor, animationDelay: segDelay, right: i === phases.length - 1 ? 0 : "-1.5rem" }}
                />
                {/* h-full + status on mt-auto: grid rows stretch the cells equal, so the
                    status words share one baseline even when a desc wraps at sm widths */}
                <div className="flex h-full flex-col sm:pt-8">
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/40">Phase {String(i + 1).padStart(2, "0")}</p>
                  <h3 className={`display-3 mt-3 ${p.state === "ahead" ? "text-white/70" : "text-white"}`}>{p.name}</h3>
                  <p className={`mt-2 text-sm leading-relaxed ${p.state === "ahead" ? "text-white/45" : "text-fog"}`}>{p.desc}</p>
                  <p
                    className="mt-6 font-mono text-[11px] uppercase tracking-[0.16em] sm:mt-auto sm:pt-6"
                    style={{ color: p.state === "current" ? accent : p.state === "done" ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.35)" }}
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
