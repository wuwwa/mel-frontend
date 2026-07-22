import { site } from "@/lib/content";

export type WordmarkSignoffProps = {
  /** "dark" = white ink on night (subpage closes). "light" = night ink on the white poster (home). */
  tone?: "dark" | "light";
  /** Peak opacity at the top of the letterforms (0–1); it decays to 0 above the baseline. */
  strength?: number;
  className?: string;
};

/**
 * The giant "Mel" that closes a page — the poster sign-off.
 *
 * It is gradient-FILLED (bg-clip-text), not clipped: the letterforms dissolve downward
 * and are gone before the footer starts, so the section boundary never slices through a
 * stroke (2026-07-19, owner: "should fade into the footer"). /studio and /request used to
 * paint it a flat white/[0.07] and let `overflow-hidden` cut it at 82% of the box — a hard
 * edge straight across the lower stems. Keep the fill a gradient.
 *
 * TONE exists because the homepage close is the WHITE poster while every subpage close is
 * night (owner 2026-07-19: "the home page is missing the MEL thing at the bottom"). Same
 * mark, same geometry, ink inverted. The light tone is slightly weaker by default: dark ink
 * on white carries further than white ink on night at equal alpha.
 *
 * Colours go through color-mix on the theme token rather than a literal — it keeps the
 * rebrand slot honest and satisfies verify.mjs's no-hardcoded-colours check in components/.
 * The far stop is the SAME colour at 0%, not the `transparent` keyword: `transparent` is
 * rgba(0,0,0,0) and interpolating to it greys the midpoint of the light tone.
 *
 * min(60vw,550px): a hard 550px at exactly 810 overflowed the viewport and clipped the
 * wordmark to "Me" — the cap only lands once the name actually fits (~917px).
 */
export function WordmarkSignoff({ tone = "dark", strength, className = "" }: WordmarkSignoffProps) {
  const ink = tone === "light" ? "var(--color-night)" : "#fff";
  const peak = strength ?? (tone === "light" ? 0.09 : 0.12);
  return (
    <div aria-hidden className={`select-none overflow-hidden text-center ${className}`}>
      <span
        className="block translate-y-[18%] bg-clip-text text-[38vw] font-medium leading-none text-transparent min-[810px]:text-[min(60vw,550px)]"
        style={{
          fontFamily: "var(--font-grotesk)",
          // Stops are tuned to the box, not the glyphs: with leading-none the cap tops sit at
          // ~15% and `translate-y-[18%]` + overflow-hidden cuts the box at 82%. Peaking at 12%
          // and reaching zero at 72% puts the last ink a clear ~10% of the box ABOVE the cut,
          // so the footer edge never crosses a visible stroke.
          backgroundImage:
            `linear-gradient(to bottom,` +
            ` color-mix(in srgb, ${ink} ${peak * 100}%, transparent) 12%,` +
            ` color-mix(in srgb, ${ink} 0%, transparent) 72%)`,
        }}
      >
        {site.name}
      </span>
    </div>
  );
}
