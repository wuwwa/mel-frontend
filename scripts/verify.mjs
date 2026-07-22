#!/usr/bin/env node
/**
 * Post-build verification for the Giga replica.
 *
 *   node scripts/verify.mjs            — checks source health + the static export in ./out
 *   node scripts/verify.mjs --src-only — source checks only (no build required)
 *
 * Checks:
 *   1. Source files contain no NUL bytes (detects the Cowork sandbox sync
 *      corruption that truncates/pads size-changed files).
 *   2. No hardcoded brand strings/colors have crept back into shared components
 *      (they belong in lib/content.ts `site` or globals.css tokens), and no
 *      literal hotlinked asset URLs outside lib/assets.ts + globals.css
 *      (asset plumbing must stay swappable — see lib/assets.ts header).
 *   3. Every expected route emitted an HTML file in out/, each file is
 *      complete (ends with </html>) and contains its expected marker text.
 *
 * Exit code 0 = all good; 1 = failures printed to stderr.
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

/* ---------------------------------------------------------------------------
 * BRAND-COUPLED EXPECTATIONS — everything below mirrors copy in lib/content.ts
 * and the page files. A rebrand (SKILL.md §11) or any copy change MUST update
 * this block, or check 3 will fail with false positives. Nothing outside this
 * block references brand strings.
 * ------------------------------------------------------------------------- */
const SITE_URL = "https://mel-voice.fly.dev"; // mirrors lib/content.ts site.url

const BRAND = {
  // route file → marker text that must appear in its HTML
  routeMarkers: {
    "index.html": "A voice with a pulse",
    "how-it-works.html": "The whole voice runs on one graphics card",
    "studio.html": "Reach in, and Mel answers.",
    "request.html": "The engine ships as a container",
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
    homepageHead: ["mel-voice.fly.dev", "og-default"],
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

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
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
  if (buf.includes(0)) { fail(`NUL bytes in ${p} (sandbox sync corruption — rewrite via .new + mv)`); nulHits++; }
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

if (srcOnly) { summary(); }

// ---------- 3. static export smoke check ----------
if (!srcOnly) {
  console.log("static export (out/):");
  const outDir = join(root, "out");
  if (!existsSync(outDir)) {
    fail("out/ missing — run `npx next build` first (or use the /tmp recipe in SKILL.md §9)");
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
