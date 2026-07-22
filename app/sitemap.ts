import type { MetadataRoute } from "next";
import { site } from "@/lib/content";

// Mel ships four static routes: home, how-it-works, studio, and request.
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${site.url}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${site.url}/how-it-works`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${site.url}/studio`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${site.url}/request`, changeFrequency: "yearly", priority: 0.5 },
  ];
}

