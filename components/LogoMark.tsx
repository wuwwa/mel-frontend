/**
 * The Mel brand mark — the Signal Ring (blade pass, 2026-07-12): the name
 * M E L in Morse code (−− · ·−··) wrapped clockwise into a ring around an
 * ember pupil. The name, spoken in signal — a voice product whose emblem is
 * its own name as sound.
 *
 * Law-based construction, v4 SLANT-CUT (user: cut the rectangle ends at an
 * angle — aperture-blade / turbine shear, implied rotation with no motion):
 * - timing lives on the ring CENTERLINE (r 12.4, band 3 wide): nominal Morse,
 *   dot 1 unit, dash 3, gap 1, letter gap 3, 26 units = 360°, crown rotation
 *   −138.462° = −90° − 3.5·(360/26) centering the M's pair at 12 o'clock.
 * - each segment's end cuts are beveled 35° off-radial (skew ±4.842° at the
 *   corners: outer corners lead clockwise, inner trail), turning every block
 *   into a swept blade. Dasharray can't slant caps, so the geometry is baked
 *   filled paths — generated, not drawn; regenerate via the `blades()` helper
 *   in the session notes or re-derive from the numbers above.
 * - the pupil stays ROUND on purpose: the orb, the one organic thing at the
 *   center of the machine.
 * Replaced the eight-ray signet (read as a generic AI starburst).
 *
 * Single "logo slot" for rebranding (SKILL.md §11): replace the geometry, keep
 * the `className` pass-through, `aria-hidden`, currentColor, square viewBox.
 * `currentColor` is deliberate — the nav's dark/light scroll flip recolors the
 * ring; the pupil stays ember (the eyebrow-dot orange, legible on both themes).
 * Inlined rather than <use>'d so no shared ids collide when it renders twice
 * per page (nav + footer).
 */

// M(−−) E(·) L(·−··) as slant-cut blades, clockwise from the 12 o'clock crown
const BLADES =
  "M6.411 5.937A13.9 13.9 0 0 1 15.495 2.109L13.777 5.329A10.9 10.9 0 0 0 7.26 9.486Z" +
  "M18.834 2.392A13.9 13.9 0 0 1 27.145 7.694L23.52 8.109A10.9 10.9 0 0 0 16.396 5.107Z" +
  "M29.85 17.173A13.9 13.9 0 0 1 29.167 20.454L26.766 17.706A10.9 10.9 0 0 0 26.861 15.08Z" +
  "M22.903 28.065A13.9 13.9 0 0 1 19.815 29.366L20.712 25.829A10.9 10.9 0 0 0 22.927 24.416Z" +
  "M16.505 29.891A13.9 13.9 0 0 1 7.167 26.732L10.587 25.461A10.9 10.9 0 0 0 18.223 26.671Z" +
  "M4.855 24.306A13.9 13.9 0 0 1 3.191 21.398L6.811 21.862A10.9 10.9 0 0 0 8.48 23.891Z" +
  "M2.271 18.176A13.9 13.9 0 0 1 2.15 14.827L5.139 16.92A10.9 10.9 0 0 0 5.675 19.493Z";

export default function LogoMark({ className = "size-[22px] shrink-0" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <path fill="currentColor" d={BLADES} />
      <circle cx="16" cy="16" r="3.4" fill="var(--color-ember)" />
    </svg>
  );
}
