import { home } from "@/lib/content";

type Mood = (typeof home.voice.moods)[number];

/**
 * The hero's brand marquee — the wordmark "Mel" repeating across the bottom of the hero,
 * the way brands run their logotype as a scrolling band. One voice, one name; the moods
 * live in the player below, not here. (Was a wall of per-mood marks/labels.)
 *
 * Keeps the marquee mechanics (CSS loop, hover-pause, reduced-motion exempt so a frozen
 * scroll never looks broken). The moods array is reused only to size the loop; the text is
 * always "Mel".
 */
export function MoodMarquee() {
  const moods = home.voice.moods as Mood[];
  // Three identical copies → the -100%/3 marquee keyframe loops seamlessly.
  const row = [...moods, ...moods, ...moods];
  return (
    <div
      className="marquee overflow-hidden"
      style={{
        maskImage: "linear-gradient(90deg, transparent, #000 9%, #000 91%, transparent)",
        WebkitMaskImage: "linear-gradient(90deg, transparent, #000 9%, #000 91%, transparent)",
      }}
    >
      <div className="marquee-track flex w-max items-center gap-10 py-4">
        {row.map((_, i) => (
          <span key={i} className="flex flex-none items-center gap-10">
            <span className="h-serif text-[26px] leading-none tracking-[-0.02em] text-white/55 transition-colors duration-300 hover:text-white/90">
              Mel
            </span>
            <span aria-hidden className="size-[3px] rounded-full bg-white/15" />
          </span>
        ))}
      </div>
      {/* Decorative band; the wordmark is already the page's name. */}
      <span className="sr-only">Mel</span>
    </div>
  );
}
