#!/usr/bin/env node
/**
 * Downloads every hotlinked asset into public/ so the site can run with
 * SELF_HOST = true in lib/assets.ts — i.e. with zero dependency on the live
 * site's CDN. Mapping rules mirror lib/assets.ts (see its header comment).
 *
 * Usage (requires Node 18+, must run on a machine with open network access —
 * the Cowork sandbox cannot reach the CDN):
 *
 *   node scripts/download-assets.mjs            # images / video / audio
 *   node scripts/download-assets.mjs --fonts    # + fonts; rewrites globals.css
 *   node scripts/download-assets.mjs --dry-run  # list what would be fetched
 *   node scripts/download-assets.mjs --force    # re-download existing files
 *
 * Sources scanned for asset URLs:
 *   out/**​/*.html   — build first (`npx next build`); every hotlink the site
 *                     actually renders ends up in the export, so scanning it
 *                     can't drift from the code.
 *   app/globals.css — the ~15 @font-face hotlinks (only with --fonts).
 *
 * Destination mapping (identical to lib/assets.ts self-host mode):
 *   {BASE}/_next/image?url=%2Fx%2Fy.webp&…  → public/x/y.webp   (original file)
 *   {BASE}/_next/image?url=https%3A…%2Fz.png&… → public/assets/remote/z.png
 *   {BASE}/x/y.mp4                          → public/x/y.mp4
 *   https://third-party/…/t.webp            → public/assets/remote/t.webp
 *   {BASE}/_next/static/media/f.woff2       → public/fonts/f.woff2  (--fonts;
 *       also rewrites that URL prefix to /fonts/ in app/globals.css — the
 *       filenames are preserved, so the rewrite is reversible)
 *
 * After a successful run: set SELF_HOST = true in lib/assets.ts, rebuild,
 * and click through the site (the build never validates asset URLs).
 */
import { readFileSync, readdirSync, statSync, existsSync, mkdirSync, writeFileSync, renameSync } from "node:fs";
import { join, dirname, extname } from "node:path";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const args = process.argv.slice(2);
const FONTS = args.includes("--fonts");
const DRY = args.includes("--dry-run");
const FORCE = args.includes("--force");

// Keep the hotlink origin in lockstep with lib/assets.ts.
const assetsTs = readFileSync(join(root, "lib/assets.ts"), "utf8");
const BASE = assetsTs.match(/ASSET_BASE = "([^"]+)"/)?.[1];
if (!BASE) { console.error("could not read ASSET_BASE from lib/assets.ts"); process.exit(1); }
const baseRe = BASE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const MEDIA_EXT = "webp|png|jpe?g|svg|gif|avif|ico|mp4|webm|mp3|wav|m4a|woff2?|otf|ttf";
const basename = (url) => url.split("/").pop().split("?")[0];

// ---------- collect URL → destination jobs ----------
const outDir = join(root, "out");
if (!existsSync(outDir)) {
  console.error("out/ missing — run `npx next build` first (this script scans the export).");
  process.exit(1);
}
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const htmlFiles = walk(outDir).filter((p) => extname(p) === ".html");

const jobs = new Map(); // dest (public-relative, posix) → source URL
const addJob = (dest, url) => {
  const prev = jobs.get(dest);
  if (prev && prev !== url) {
    console.error(`basename collision: ${dest}\n  ${prev}\n  ${url}\nRename one source or extend the mapping.`);
    process.exit(1);
  }
  jobs.set(dest, url);
};

const optimizerRe = new RegExp(`${baseRe}/_next/image\\?url=([^&"'\\s)]+)&w=\\d+&q=\\d+`, "g");
const directRe = new RegExp(`${baseRe}/((?!_next/)[\\w\\-./%]+\\.(?:${MEDIA_EXT}))\\b`, "g");
const thirdPartyRe = new RegExp(`https?://[\\w\\-.]+/[\\w\\-./%]+\\.(?:${MEDIA_EXT})\\b`, "g"); // same-origin hits are skipped below

for (const p of htmlFiles) {
  const s = readFileSync(p, "utf8").replace(/&amp;/g, "&");
  for (const m of s.matchAll(optimizerRe)) {
    const target = decodeURIComponent(m[1]);
    if (target.startsWith("http")) addJob(`assets/remote/${basename(target)}`, target);
    else addJob(target.replace(/^\//, ""), `${BASE}${target}`);
  }
  for (const m of s.matchAll(directRe)) addJob(m[1], `${BASE}/${m[1]}`);
  for (const m of s.matchAll(thirdPartyRe)) {
    if (m[0].startsWith(BASE)) continue; // safety: directRe owns same-origin
    addJob(`assets/remote/${basename(m[0])}`, m[0]);
  }
}

// fonts: parse globals.css (not the built CSS — we rewrite the source file)
const cssPath = join(root, "app/globals.css");
let fontJobs = [];
if (FONTS) {
  const css = readFileSync(cssPath, "utf8");
  fontJobs = [...css.matchAll(new RegExp(`${baseRe}/_next/static/media/([\\w.-]+)`, "g"))]
    .map((m) => [`fonts/${m[1]}`, m[0]]);
  for (const [dest, url] of fontJobs) addJob(dest, url);
}

// ---------- download ----------
console.log(`${jobs.size} unique assets (${fontJobs.length} fonts)${DRY ? " — dry run" : ""}`);
let done = 0, skipped = 0, failed = 0;
const fetchOne = async (dest, url) => {
  const abs = join(root, "public", dest);
  if (!FORCE && existsSync(abs) && statSync(abs).size > 0) { skipped++; return; }
  if (DRY) { console.log(`  ${url}\n    → public/${dest}`); return; }
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "user-agent": "Mozilla/5.0 (asset mirror)" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length) throw new Error("empty body");
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs + ".part", buf);
      renameSync(abs + ".part", abs);
      done++;
      console.log(`  ✓ public/${dest} (${(buf.length / 1024).toFixed(0)} kB)`);
      return;
    } catch (e) {
      if (attempt === 3) { failed++; console.error(`  ✗ ${url} — ${e.message}`); }
    }
  }
};
const queue = [...jobs.entries()];
const workers = Array.from({ length: 4 }, async () => {
  while (queue.length) { const [d, u] = queue.shift(); await fetchOne(d, u); }
});
await Promise.all(workers);

// ---------- rewrite font prefix in globals.css ----------
if (FONTS && !DRY && !failed) {
  const css = readFileSync(cssPath, "utf8");
  const next = css.replaceAll(`${BASE}/_next/static/media/`, "/fonts/");
  if (next !== css) { writeFileSync(cssPath, next); console.log("rewrote font URLs in app/globals.css → /fonts/"); }
  else console.log("globals.css already self-hosted (no font URLs to rewrite)");
}

console.log(`\ndone: ${done} downloaded, ${skipped} already present, ${failed} failed${DRY ? " (dry run)" : ""}`);
if (!DRY && !failed && done + skipped > 0) {
  console.log(`next steps:
  1. set SELF_HOST = true in lib/assets.ts
  2. npx next build  (public/ is copied into out/)
  3. serve out/ and click through every page — builds never validate asset URLs`);
}
process.exit(failed ? 1 : 0);
