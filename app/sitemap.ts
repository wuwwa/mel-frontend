import type { MetadataRoute } from "next";
import { site } from "@/lib/content";

// Mel ships five listed static routes: home, how-it-works, studio, request and contact.
// /studio/console is DELIBERATELY absent (owner, 2026-07-24): the console page is reached
// by the quiet link under /studio's canvas card, not by search or nav — don't "fix" this.
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${site.url}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${site.url}/how-it-works`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${site.url}/studio`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${site.url}/request`, changeFrequency: "yearly", priority: 0.5 },
    // Listed even though no nav or footer links to it yet (2026-07-26): a contact page that
    // search cannot find is a contact page nobody uses.
    { url: `${site.url}/contact`, changeFrequency: "yearly", priority: 0.4 },
  ];
}

