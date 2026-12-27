import type { ReactNode } from "react";

/**
 * Section marker — the site's running apparatus (the folio/running-head of the book):
 * a hairline rule with a mono "NN / LABEL" beneath it, and an optional right-aligned
 * `meta` slot on the same line (a section's one quiet link or note — the classic
 * running-head pattern: title left, apparatus right, one rule above both). The whole
 * head is neutral/dimmed mono — no accent (2026-07-15, user): ember is reserved for the
 * eyebrow dot and logo pupil, so it keeps meaning "here"; the number's position already
 * says which section you're in, without spending the one accent on a low-information index.
 * Place as a full-width child of a <Grid>.
 */
export function SectionMarker({
  no,
  label,
  meta,
  tone = "dark",
  className = "",
}: {
  no?: string;
  label: string;
  meta?: ReactNode;
  tone?: "dark" | "light";
  className?: string;
}) {
  const rule = tone === "dark" ? "border-white/20" : "border-black/15";
  const dim = tone === "dark" ? "text-white/55" : "text-ash"; // /55 = ~6:1 on night (WCAG AA 4.5:1)
  return (
    <div className={`border-t ${rule} pt-4 ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className={`font-mono text-[12px] uppercase tracking-[0.12em] ${dim}`}>
          {no && `${no} / `}{label}
        </p>
        {meta && <div className={`font-mono text-[12px] uppercase tracking-[0.12em] ${dim}`}>{meta}</div>}
      </div>
    </div>
  );
}
