import { site } from "@/lib/content";
import LogoMark from "./LogoMark";

/** Brand lockup: mark + wordmark. Artwork lives in LogoMark.tsx (the rebrand slot); the wordmark text comes from `site.name`. */
export default function Logo({ withWordmark = true }: { withWordmark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      {/* Wordmark: the grotesk (Inter) at 500 / 22px. A semibold 19px read too heavy. */}
      {withWordmark && (
        <span className="text-[22px]" style={{ fontFamily: "var(--font-grotesk)", fontWeight: 500, letterSpacing: "-0.01em" }}>
          {site.name}
        </span>
      )}
    </span>
  );
}
