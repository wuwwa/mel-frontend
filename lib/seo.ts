import type { Metadata } from "next";
import { site } from "@/lib/content";
import { remote } from "@/lib/assets";

/** Default social-share card (live serves it at /og/og-default.png).
 *  Pages with their own card pass `image` — a site path ("/og/og-foo.png")
 *  or an absolute CMS URL (the news articles' hero images). */
export const OG_DEFAULT = "/og/og-default.png";

/**
 * Per-page <head> metadata, matching live giga.ai head-for-head:
 * canonical link, og:title/description/url/site_name/type/image, and the
 * twitter:summary_large_image mirrors. `path` is the route ("/careers").
 *
 * Next merges metadata per top-level key, so pages must carry the full
 * openGraph/twitter/alternates blocks themselves — this helper is the one
 * place that shape lives. Site-wide head bits (metadataBase, icons,
 * domain-verification) stay in app/layout.tsx.
 */
export function pageMeta(p: {
  title: string;
  description: string;
  path: string;
  image?: string;
}): Metadata {
  // Live canonicals have no trailing slash on subroutes and none on "/".
  const url = p.path === "/" ? site.url : new URL(p.path, site.url).toString();
  const image = p.image ?? OG_DEFAULT;
  // The OG card is OUR asset (served from public/og/ on the site's own domain),
  // so a relative path must resolve against site.url — NOT asset()/ASSET_BASE,
  // which points at the giga.ai CDN and would make social crawlers fetch the
  // card from the wrong domain (a broken/missing share preview). Only an
  // already-absolute URL passes through untouched.
  const img = /^https?:/.test(image) ? remote(image) : new URL(image, site.url).toString();
  // Declare the card's real dimensions (the default card is 1200×630) + alt so
  // crawlers render the share preview immediately without fetching the image to
  // measure it, and the preview has an accessible description.
  const ogImage = { url: img, width: 1200, height: 630, alt: p.title };
  return {
    title: p.title,
    description: p.description,
    alternates: { canonical: url },
    openGraph: {
      title: p.title,
      description: p.description,
      url,
      siteName: site.name,
      type: "website",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: p.title,
      description: p.description,
      images: [ogImage],
    },
  };
}
