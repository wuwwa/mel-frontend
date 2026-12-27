import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/content";
import { Hero, CtaSection } from "@/components/home";

// The homepage title is the BRAND NAME, alone (owner, 2026-07-26). The tab is the one
// place the name stands by itself, and a category tail there reads as a subtitle nobody
// asked for. It supersedes the same-day "Mel — on-device voice cloning", which itself
// replaced the tagline "Mel: one voice, every mood"; the reasoning against the tagline
// still holds, the descriptive tail just went one step too far.
export const metadata: Metadata = pageMeta({
  // Description is site.description verbatim, so the home unfurl and the root metadata
  // cannot drift apart — they are the same share card.
  title: site.name,
  description: site.description,
  path: "/",
});

export default function Home() {
  return (
    <main>
      <Hero />
      <div id="close" className="scroll-mt-24"><CtaSection /></div>
    </main>
  );
}
