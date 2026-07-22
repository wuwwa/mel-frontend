import { Eyebrow, Reveal } from "@/components/primitives";

export type TimelineProps = {
  label: string;
  title: string;
  lead?: string;
  items: { tag: string; title: string; body: string }[];
  light?: boolean;
  /** Accent for the eyebrow dot and item tags. */
  accent?: string;
  /** Draw an accent-tinted progress rail above the columns, with a node per step
   *  aligned to each column (reads 01→02→03 as a connected sequence). The gradient
   *  is built from `accent` so it stays on-theme wherever the Timeline is reused. */
  gradientBar?: boolean;
};

// A soft same-hue gradient + a translucent tint, derived from the accent, so the rail
// belongs to whatever section it's in (warm amber for the voice, the page accent on a
// product page) instead of a hardcoded off-brand palette.
function railStyles(accent: string) {
  return {
    line: { backgroundImage: `linear-gradient(to right, ${accent}, ${accent}99, ${accent}4d)` },
    node: { backgroundColor: accent },
  };
}

/** "HOW IT WORKS" numbered/tagged column timeline with optional gradient progress bar. */
export function Timeline({ label, title, lead, items, light = false, accent = "var(--color-ember)", gradientBar = false }: TimelineProps) {
  const fg = light ? "text-night" : "text-white";
  const mut = light ? "text-ash" : "text-fog";
  const line = light ? "border-black/10" : "border-white/12";
  return (
    <div className="mx-auto max-w-[1600px] px-5 min-[810px]:px-11 py-24 min-[1680px]:px-5">
      <Reveal><Eyebrow className={mut} dot={accent}>{label}</Eyebrow></Reveal>
      <Reveal delay={70}><h2 className={`h-serif mt-6 max-w-[24ch] text-[clamp(2rem,3.4vw,2.75rem)] ${fg}`}>{title}</h2></Reveal>
      {lead && <Reveal delay={110}><p className={`mt-5 max-w-[52ch] text-[15px] ${mut}`}>{lead}</p></Reveal>}
      {gradientBar && (
        <Reveal delay={130}>
          {/* Accent rail with a node per step, aligned to the columns below, so the
              sequence reads at a glance. Desktop only — on stacked cards a horizontal
              rail would misalign; the numbered tags carry the order there. */}
          <div className="relative mt-16 hidden sm:block" aria-hidden>
            {/* hairline spans from the first node-center to the last (col centers at
                1/(2n) and 1-1/(2n)), so it connects the nodes rather than overhanging. */}
            <div
              className="absolute top-1 h-0.75 rounded-full"
              style={{ left: `${50 / items.length}%`, right: `${50 / items.length}%`, ...railStyles(accent).line }}
            />
            <div className="relative grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
              {items.map((it) => (
                <div key={it.tag} className="flex justify-center">
                  <span className="size-2.5 rounded-full ring-4 ring-night" style={railStyles(accent).node} />
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      )}
      <div className={`grid gap-10 sm:grid-cols-3 ${gradientBar ? "mt-8 sm:gap-10" : "mt-16 sm:gap-0"}`}>
        {items.map((it, i) => (
          <Reveal key={it.title} delay={i * 110}>
            <div className={gradientBar ? "" : `sm:border-l sm:px-7 ${line}`}>
              <p className="text-[14px] font-medium" style={{ color: accent }}>{it.tag}</p>
              <p className={`mt-4 text-[14px] ${fg}`}>{it.title}</p>
              <p className={`mt-3 text-[14px] leading-relaxed ${mut}`}>{it.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  );
}
