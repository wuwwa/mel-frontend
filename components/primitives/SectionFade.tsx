export type SectionFadeProps = {
  /** Total band height in px. */
  height?: number;
  /** Peak darkness (0–1). */
  strength?: number;
  /** Where the peak sits within the band (0–100%). */
  peak?: number;
  className?: string;
};

/**
 * Soft darkening band for section boundaries. Both edges are fully
 * transparent — transparent → black(strength) at `peak` → transparent — so it
 * can never draw a visible line, only a gentle valley of shade. Place inside
 * a `relative isolate` section as its first child; it stays behind content.
 */
export function SectionFade({ height = 560, strength = 0.28, peak = 45, className = "" }: SectionFadeProps) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-x-0 -z-10 ${className}`}
      style={{
        height,
        top: -Math.round(height * 0.25),
        background: `linear-gradient(to bottom, transparent 0%, rgba(0,0,0,${strength}) ${peak}%, transparent 100%)`,
      }}
    />
  );
}
