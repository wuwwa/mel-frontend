#!/usr/bin/env node
/**
 * Post-build verification for the Mel site.
 *
 *   node scripts/verify.mjs            — checks source health + the static export in ./out
 *   node scripts/verify.mjs --src-only — source checks only (no build required)
 *
 * Checks:
 *   1. Source files contain no NUL bytes (a truncated/padded file from a bad
 *      sync or copy).
 *   2. No hardcoded brand strings/colors have crept back into shared components
 *      (they belong in lib/content.ts `site` or globals.css tokens), and no
 *      literal hotlinked asset URLs outside lib/assets.ts + globals.css
 *      (asset plumbing must stay swappable — see lib/assets.ts header).
 *   2c. Every quoted /audio/, /assets/ or top-level image path in lib/content.ts
 *      exists under public/, and every .wav clip has its .opus and .m4a
 *      siblings (the players request those first; see lib/voice-player.ts).
 *   3. Every expected route emitted an HTML file in out/, each file is
 *      complete (ends with </html>) and contains its expected marker text.
 *
 * Exit code 0 = all good; 1 = failures printed to stderr.
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

/* ---------------------------------------------------------------------------
 * BRAND-COUPLED EXPECTATIONS — everything below mirrors copy in lib/content.ts
 * and the page files. A rebrand (SKILL.md §7) or any copy change MUST update
 * this block, or check 3 will fail with false positives. Nothing outside this
 * block references brand strings.
 * ------------------------------------------------------------------------- */
// READ FROM lib/content.ts, not restated here. This was a hardcoded copy of site.url, and
// when the canonical moved to melspeech.com (2026-07-26) all three SEO checks failed against
// a correct build — the checker asserting the OLD hostname. A mirror of a value that must
// match that value is just a second place to forget. Parsed rather than imported because
// content.ts is TypeScript and this script runs under bare node with no build step.
// (defined here rather than further down because the BRAND block below consumes SITE_URL)
const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const SITE_URL = (() => {
  const src = readFileSync(join(root, "lib", "content.ts"), "utf8");
  const m = src.match(/^\s*url:\s*"([^"]+)"/m);
  if (!m) {
    console.error("verify: could not read site.url out of lib/content.ts");
    process.exit(1);
  }
  return m[1];
})();

const BRAND = {
  // route file → marker text that must appear in its HTML
  routeMarkers: {
    "index.html": "A local voice model",
    "how-it-works.html": "The whole voice runs on one graphics card",
    "studio.html": "Reach in, and Mel answers.",
    // the standalone console page (the one the Docker image ships) — its group aria-label
    "studio/console.html": "Mel voice synthesis console",
    "request.html": "The engine ships as a container",
    "contact.html": "Get in touch.",
    "404.html": "404",
  },
  // [needle, why] — invariants asserted against out/index.html
  homepageInvariants: [
    // nav joined the 1600px apparatus in the fifth pass (2fdef85) — the old
    // wider-than-content 2000px cap is gone; nav + sections share one cap now
    ["max-w-[1600px]", "1600px section container (nav shares it since 2fdef85)"],
    // Footer catchphrase was cut 2026-07-15 (user); assert the copyright instead — same job,
    // a stable line SSR'd in the footer on every page, so it still canaries footer rendering.
    ["iFini Corporation", "footer copyright (SSR'd in the footer on every page)"],
    ["A self-hosted personal agent", "core identity line (hero sub) — SSR'd in the static HTML (the orb greeting is client-rendered, so assert a server-rendered line instead)"],
  ],
  // SEO invariants — homepage head from app/layout.tsx; robots/sitemap from
  // app/robots.ts + app/sitemap.ts
  seo: {
    headNeedles: ['rel="canonical"', 'property="og:title"', 'property="og:image"', 'name="twitter:card"'],
    homepageHead: [new URL(SITE_URL).host, "og-default"],
    robotsNeedles: ["Allow: /", `Sitemap: ${SITE_URL}/sitemap.xml`],
    sitemapNeedles: [`<loc>${SITE_URL}/</loc>`, "<priority>1</priority>"],
  },
  // regexes that must NOT appear in components/ (brand belongs in content/tokens)
  bannedInComponents: [
    [/#ff4d00|#6cc04a|#e8a23c/i, "hardcoded accent hex (use var(--color-ember) or pass accent as data)"],
    [/max-w-\[1480px\]|max-w-\[1420px\]|max-w-\[2000px\]/, "stale container width (containers and nav are both 1600px)"],
    [/giga\.ai\/omni-channel|console\.gigaml|trust\.giga\.ai|x\.com\/gigaai|linkedin\.com\/company/, "Giga brand URL leak (move to lib/content.ts)"],
    [/aria-label="Giga|>Giga</, "hardcoded old brand name (use site.name)"],
    [/https?:\/\/[^"'\s]*\.(webp|png|jpe?g|svg|mp4|mp3|wav|woff2?|otf)\b/, "absolute media URL in shared component (pass data through img()/asset()/remote() from lib/assets)"],
  ],
};

const srcOnly = process.argv.includes("--src-only");
let failures = 0;
const fail = (msg) => { failures++; console.error("  ✗ " + msg); };
const ok = (msg) => console.log("  ✓ " + msg);

// ---------- 1. source health ----------
console.log("source health:");
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  if (["node_modules", ".next", "out", "preview", "_archive"].includes(f)) return [];
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const srcFiles = ["app", "components", "lib"].flatMap((d) => walk(join(root, d)))
  .filter((p) => [".ts", ".tsx", ".css"].includes(extname(p)));
let nulHits = 0;
for (const p of srcFiles) {
  const buf = readFileSync(p);
  if (buf.includes(0)) { fail(`NUL bytes in ${p} (corrupted file — restore it from git)`); nulHits++; }
}
if (!nulHits) ok(`${srcFiles.length} source files free of NUL bytes`);

// ---------- 2. anti-regression greps in shared components ----------
console.log("shared-component hygiene:");
const sharedDirs = ["components"].flatMap((d) => walk(join(root, d)))
  .filter((p) => p.endsWith(".tsx"));
let hygieneHits = 0;
for (const p of sharedDirs) {
  const s = readFileSync(p, "utf8");
  for (const [re, why] of BRAND.bannedInComponents) {
    if (re.test(s)) { fail(`${p}: ${why}`); hygieneHits++; }
  }
}
if (!hygieneHits) ok("no hardcoded brand strings/colors/widths in components/");

// ---------- 2b. asset hygiene (hotlinks belong behind lib/assets.ts) ----------
console.log("asset hygiene:");
const assetBanned = [
  [/_next\/image\?/, "literal image-optimizer URL (call img() from lib/content)"],
  [/_next\/static\/media/, "hotlinked static-media URL (fonts live only in app/globals.css)"],
];
const appAndComponents = ["app", "components"].flatMap((d) => walk(join(root, d)))
  .filter((p) => [".ts", ".tsx"].includes(extname(p)));
let assetHits = 0;
for (const p of appAndComponents) {
  const s = readFileSync(p, "utf8");
  for (const [re, why] of assetBanned) {
    if (re.test(s)) { fail(`${p}: ${why}`); assetHits++; }
  }
}
if (!assetHits) ok("no literal hotlink URLs outside lib/assets.ts + globals.css");

// ---------- 2c. every media path in lib/content.ts exists under public/ ----------
// A missing clip fails silently at runtime (the orb just stays quiet), so check the files
// here. Only quoted string literals count; comments may mention retired paths.
console.log("content media paths:");
{
  const src = readFileSync(join(root, "lib", "content.ts"), "utf8");
  const pub = join(root, "public");
  const paths = [...new Set([...src.matchAll(/["'`](\/(?:audio|assets)\/[^"'`\s]+|\/[\w.-]+\.(?:webp|png|jpe?g|svg|mp4))["'`]/g)].map((m) => m[1]))];
  let missing = 0;
  for (const p of paths) {
    const want = [p];
    if (p.startsWith("/audio/") && p.endsWith(".wav")) want.push(p.replace(/\.wav$/, ".opus"), p.replace(/\.wav$/, ".m4a"));
    for (const w of want) {
      if (!existsSync(join(pub, w))) { fail(`lib/content.ts references ${p}, but public${w} does not exist`); missing++; }
    }
  }
  if (!missing) ok(`${paths.length} media paths in lib/content.ts exist (audio with .opus + .m4a siblings)`);
}

if (srcOnly) { summary(); }

// ---------- 3. static export smoke check ----------
if (!srcOnly) {
  console.log("static export (out/):");
  const outDir = join(root, "out");
  if (!existsSync(outDir)) {
    fail("out/ missing — run `npm run build` first");
  } else {
    let routeFails = 0;
    for (const [file, marker] of Object.entries(BRAND.routeMarkers)) {
      const p = join(outDir, file);
      if (!existsSync(p)) { fail(`missing route file out/${file}`); routeFails++; continue; }
      const s = readFileSync(p, "utf8");
      if (!s.trimEnd().endsWith("</html>")) { fail(`out/${file} is truncated (no closing </html>)`); routeFails++; }
      if (!s.includes(marker)) { fail(`out/${file} missing expected text “${marker}” (copy changed? update BRAND.routeMarkers)`); routeFails++; }
    }
    if (!routeFails) ok(`${Object.keys(BRAND.routeMarkers).length} routes present, complete, and carrying expected content`);
    // nav/footer invariants on a sample page
    const home = readFileSync(join(outDir, "index.html"), "utf8");
    let invFails = 0;
    for (const [needle, why] of BRAND.homepageInvariants) {
      if (!home.includes(needle)) { fail(`out/index.html missing ${why} (${needle}) — update BRAND.homepageInvariants if this changed on purpose`); invFails++; }
    }
    if (!invFails) ok("homepage invariants (container cap, menu item, identity line) present");
    // SEO head tags on every route (skip 404.html — Next's default page has no custom head)
    let seoFails = 0;
    for (const file of Object.keys(BRAND.routeMarkers)) {
      if (file === "404.html") continue;
      const s = readFileSync(join(outDir, file), "utf8");
      const head = s.slice(0, s.indexOf("</head>"));
      for (const needle of BRAND.seo.headNeedles) {
        if (!head.includes(needle)) { fail(`out/${file} <head> missing ${needle}`); seoFails++; }
      }
    }
    for (const needle of BRAND.seo.homepageHead) {
      if (!home.includes(needle)) { fail(`out/index.html missing ${needle} (icons/verification in app/layout.tsx)`); seoFails++; }
    }
    for (const [file, needles] of [["robots.txt", BRAND.seo.robotsNeedles], ["sitemap.xml", BRAND.seo.sitemapNeedles]]) {
      const p = join(outDir, file);
      if (!existsSync(p)) { fail(`out/${file} missing (app/${file.split(".")[0]}.ts should emit it)`); seoFails++; continue; }
      const s = readFileSync(p, "utf8");
      for (const needle of needles) if (!s.includes(needle)) { fail(`out/${file} missing “${needle}”`); seoFails++; }
    }
    if (!seoFails) ok("SEO: canonical/og/twitter heads on all routes; robots.txt + sitemap.xml emitted");
  }
  summary();
}

function summary() {
  console.log(failures ? `\n${failures} failure(s).` : "\nAll checks passed.");
  process.exit(failures ? 1 : 0);
}
