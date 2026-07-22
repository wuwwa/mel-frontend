/**
 * Small FILLED play triangle for a CTA — currentColor so it inherits the pill's
 * text colour (night on the white pill, white on the black pill). Filled (not the
 * stroked Icon "play") so it reads as a solid play affordance, matching the play
 * buttons inside the voice players. shrink-0 keeps it crisp beside a label.
 */
export function PlayGlyph({ className = "" }: { className?: string }) {
  return (
    <svg
      width="9"
      height="11"
      viewBox="0 0 9 11"
      fill="currentColor"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      <path d="M0 0.75 9 5.5 0 10.25Z" />
    </svg>
  );
}
