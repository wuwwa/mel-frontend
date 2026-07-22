import type { MetadataRoute } from "next";
import { site } from "@/lib/content";

// Emits out/robots.txt in the static export — same content as live:
// allow everything, point at the sitemap.
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${site.url}/sitemap.xml`,
  };
}
