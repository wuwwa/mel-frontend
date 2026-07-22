import { site } from "@/lib/content";
import LogoMark from "./LogoMark";

/** Brand lockup: mark + wordmark. Artwork lives in LogoMark.tsx (the rebrand slot); the wordmark text comes from `site.name`. */
export default function Logo({ withWordmark = true }: { withWordmark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      {/* Wordmark matches LIVE giga.ai (measured 2026-06-24): interText 500 at
          22px with normal tracking — skinnier and a touch larger than the replica's
          old gigaSans-semibold/19px, which read too heavy. */}
      {withWordmark && (
        <span className="text-[22px]" style={{ fontFamily: "var(--font-grotesk)", fontWeight: 500, letterSpacing: "-0.01em" }}>
          {site.name}
        </span>
      )}
    </span>
  );
}
