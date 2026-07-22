/**
 * Asset plumbing — the single swappable manifest for every external asset the
 * site loads (photos, UI captures, SVGs, video, audio, news CMS thumbnails).
 * Components and pages never hard-code asset URLs; they call these helpers
 * with paths stored in content data. `scripts/verify.mjs` enforces this.
 *
 * Two modes:
 *
 *   HOTLINK (default, SELF_HOST = false) — assets load from the live site's
 *   CDN / Next image-optimizer at ASSET_BASE. Pixel-identical to production,
 *   zero local files, but depends on their CDN staying up and unchanged.
 *
 *   SELF-HOSTED (SELF_HOST = true) — assets load from this app's public/
 *   folder using the same paths. Populate public/ first (must run on a
 *   machine with open network access — the Cowork sandbox cannot reach the
 *   CDN):
 *     node scripts/download-assets.mjs           # images / video / audio
 *     node scripts/download-assets.mjs --fonts   # + fonts, rewrites globals.css
 *
 * Mapping rules (scripts/download-assets.mjs implements the same rules):
 *
 *   img("/x/y.webp")       hotlink:   ASSET_BASE/_next/image?url=%2Fx%2Fy.webp&w=…&q=75
 *                          self-host: /x/y.webp                (public/x/y.webp, original file)
 *   img("https://cdn…/z.png") hotlink: optimizer-proxied remote URL (as live does)
 *                          self-host: /assets/remote/z.png     (public/assets/remote/z.png)
 *   asset("/x/y.mp4")      hotlink:   ASSET_BASE/x/y.mp4
 *                          self-host: /x/y.mp4
 *   remote("https://…/t.webp") hotlink: the third-party URL unchanged
 *                          self-host: /assets/remote/t.webp
 *
 * FONTS are the one asset class not routed through this module (CSS cannot
 * import TS): app/globals.css hotlinks ~15 @font-face files which all share
 * the single prefix `${ASSET_BASE}/_next/static/media/`. The download
 * script's --fonts flag fetches them into public/fonts/ and rewrites that
 * prefix to `/fonts/` in globals.css (filenames preserved → reversible).
 *
 * Note the build never validates asset URLs — broken ones only show at
 * runtime. After flipping SELF_HOST, rebuild and click through the site.
 */

/** Origin all hotlinked assets load from. (Links — sign-in, trust center,
 *  social, external routes — are data in lib/content.ts, not asset plumbing.) */
export const ASSET_BASE = "https://giga.ai";

/** Serve every asset from public/ instead of hotlinking.
 *  Run scripts/download-assets.mjs before flipping this. */
export const SELF_HOST = true;

const basename = (url: string) => url.split("/").pop()!.split("?")[0];

/** Photos & UI captures — production's Next image-optimizer (hotlink mode)
 *  or the original file out of public/ (self-host mode, `w` ignored). */
export const img = (path: string, w = 3840) =>
  SELF_HOST
    ? path.startsWith("http")
      ? `/assets/remote/${basename(path)}`
      : path
    : `${ASSET_BASE}/_next/image?url=${encodeURIComponent(path)}&w=${w}&q=75`;

/** Direct files — SVGs, audio, video (no optimizer). */
export const asset = (path: string) => (SELF_HOST ? path : `${ASSET_BASE}${path}`);

/** Third-party absolute asset URLs (e.g. the YouTube promo thumbnail). */
export const remote = (url: string) => (SELF_HOST ? `/assets/remote/${basename(url)}` : url);

/** Back-compat alias for the hotlink origin. */
export const SITE = ASSET_BASE;
