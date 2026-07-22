#!/usr/bin/env node
/**
 * Stamp out a new brand variant of this project — the mechanical half of the
 * proven 9-step rebrand guide in SKILL.md §11.
 *
 * Usage:
 *   node scripts/new-variant.mjs <dest-dir> [--config brand.json] [--force]
 *
 *   <dest-dir>   e.g. variants/acme (variants/ is gitignored). In the Cowork
 *                sandbox keep the destination inside a mounted folder or it
 *                won't reach the host machine.
 *   --config     JSON file shaped like brand.config.example.json (all keys
 *                optional). Without it you get a plain copy.
 *   --force      overwrite an existing destination's files.
 *
 * What it automates (and the §11 step it covers):
 *   copy        sources/scripts/docs; skips node_modules, out, preview,
 *               .next, .git, _archive, variants, public, giga.bundle, debris
 *   site chrome → lib/content.ts `site` object rebuilt from config   (step 1)
 *               + any literal occurrences of the old trustUrl in
 *               content.ts data (navMenus/footerCols) swapped         (step 3, partial)
 *   colors      → app/globals.css @theme --color-* tokens             (step 5)
 *   fonts       → "system": strips hotlinked @font-face rules and
 *               removes those families from the five --font-* stacks  (step 6)
 *   asset origin→ lib/assets.ts ASSET_BASE                            (step 7)
 *   verify.mjs  → sign-in homepage invariant follows config           (step 9, partial)
 *   then records the config as <dest>/variant.json and runs
 *   `node scripts/verify.mjs --src-only` in the variant.
 *
 * What stays MANUAL (printed as a checklist at the end): logo SVG, page
 * copy + metadata titles, FeatureCard tints/gradients, verify.mjs route
 * markers after copy rewrites, and the build itself (SKILL.md §9 recipe).
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync, copyFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const FORCE = process.argv.includes("--force");
const cfgIdx = process.argv.indexOf("--config");
const cfgPath = cfgIdx > -1 ? process.argv[cfgIdx + 1] : null;
const dest = args[0] && resolve(process.cwd(), args[0]);
if (!dest) { console.error("usage: node scripts/new-variant.mjs <dest-dir> [--config brand.json] [--force]"); process.exit(1); }
if (resolve(dest) === resolve(root)) { console.error("destination is the project itself"); process.exit(1); }
if (existsSync(dest) && readdirSync(dest).length && !FORCE) {
  console.error(`${dest} exists and is not empty (use --force to overwrite files)`); process.exit(1);
}
const cfg = cfgPath ? JSON.parse(readFileSync(cfgPath, "utf8")) : {};

// ---------- 1. copy ----------
const SKIP = new Set(["node_modules", "out", "preview", ".next", ".git", "_archive", "variants", "public", "giga.bundle", "tsconfig.tsbuildinfo", "variant.json"]);
const skip = (name) => SKIP.has(name) || /^gittest|^renametest|\.part$|\.new\.tsx$/.test(name);
let copied = 0;
const copyDir = (from, to) => {
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(from)) {
    if (skip(f)) continue;
    const a = join(from, f), b = join(to, f);
    if (statSync(a).isDirectory()) copyDir(a, b);
    else { copyFileSync(a, b); copied++; }
  }
};
copyDir(root, dest);
console.log(`copied ${copied} files → ${dest}`);
if (existsSync(join(root, "public"))) console.log("note: public/ (asset mirror) not copied — rebrands should ship their own assets");

const edit = (rel, fn) => {
  const p = join(dest, rel);
  const s = readFileSync(p, "utf8");
  const out = fn(s);
  if (out !== s) { writeFileSync(p, out); console.log(`rebranded ${rel}`); }
};

// ---------- 2. site chrome (lib/content.ts) ----------
const oldSiteSrc = readFileSync(join(root, "lib/content.ts"), "utf8");
const siteMatch = oldSiteSrc.match(/export const site = \{([\s\S]*?)\n\};/);
if (!siteMatch) { console.error("could not locate `export const site = {…};` in lib/content.ts"); process.exit(1); }
const oldSite = new Function(`return {${siteMatch[1]}}`)();
const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b ?? {}))
    out[k] = v && typeof v === "object" && !Array.isArray(v) ? merge(a[k] ?? {}, v) : v;
  return out;
};
const newSite = merge(oldSite, cfg.site);
// verification tokens are per-domain — never inherit across brands (deep-merge
// would keep the old token under a "verification": {} config)
if (cfg.site?.verification) newSite.verification = cfg.site.verification;
if (cfg.site) {
  edit("lib/content.ts", (s) => {
    s = s.replace(/export const site = \{[\s\S]*?\n\};/, `export const site = ${JSON.stringify(newSite, null, 2)};`);
    // step 3 (partial): trust-center links in navMenus/footerCols data
    if (cfg.site.trustUrl && oldSite.trustUrl !== cfg.site.trustUrl)
      s = s.replaceAll(oldSite.trustUrl, cfg.site.trustUrl);
    return s;
  });
}

// ---------- 3. color tokens (app/globals.css) ----------
if (cfg.colors) {
  edit("app/globals.css", (s) => {
    for (const [name, value] of Object.entries(cfg.colors)) {
      const re = new RegExp(`(--color-${name}:)[^;]*;`);
      if (!re.test(s)) { console.error(`  ! no --color-${name} token; skipped`); continue; }
      s = s.replace(re, `$1 ${value};`);
    }
    return s;
  });
}

// ---------- 4. fonts (app/globals.css) ----------
if (cfg.fonts === "system") {
  edit("app/globals.css", (s) => {
    const dropped = [...s.matchAll(/@font-face \{ font-family: ([\w-]+);[^\n]*\n/g)].map((m) => m[1]);
    s = s.replace(/@font-face \{[^\n]*\n/g, "");
    s = s.replace(/(--font-[\w-]+:)([^;]+);/g, (_, key, stack) => {
      const kept = stack.split(",").map((f) => f.trim()).filter((f) => !dropped.includes(f));
      return `${key} ${kept.join(", ")};`;
    });
    console.log(`  removed ${dropped.length} hotlinked @font-face rules (${[...new Set(dropped)].join(", ")})`);
    return s;
  });
}

// ---------- 5. asset origin (lib/assets.ts) ----------
if (cfg.assetBase) {
  edit("lib/assets.ts", (s) => s.replace(/ASSET_BASE = "[^"]+"/, `ASSET_BASE = "${cfg.assetBase}"`));
}

// ---------- 6. verify.mjs invariants that follow the config ----------
if (cfg.site?.signIn?.href) {
  const host = new URL(cfg.site.signIn.href).host;
  edit("scripts/verify.mjs", (s) => s.replace(/\["console\.gigaml\.com", "Sign in URL \(site\.signIn\.href\)"\]/, `["${host}", "Sign in URL (site.signIn.href)"]`));
}
if (cfg.site?.url) {
  // canonical origin drives the robots/sitemap + SEO-head invariants
  edit("scripts/verify.mjs", (s) => s.replace(/const SITE_URL = "[^"]+"/, `const SITE_URL = "${cfg.site.url.replace(/\/$/, "")}"`));
  if (!cfg.site.verification)
    console.log("  ! site.url changed but site.verification kept — drop the old facebook-domain-verification token unless it's yours");
}

// ---------- 7. provenance + verify ----------
writeFileSync(join(dest, "variant.json"), JSON.stringify({ stampedFrom: "giga-replica", date: new Date().toISOString().slice(0, 10), config: cfg }, null, 2));
const v = spawnSync(process.execPath, [join(dest, "scripts/verify.mjs"), "--src-only"], { stdio: "inherit", cwd: dest });

console.log(`
remaining manual steps (SKILL.md §11):
  2. logo  — replace the <svg> in components/LogoMark.tsx
  4. copy  — rewrite the \`home\` object + page-local data blocks; sweep
             metadata titles:  grep -rn '— Giga\\|- Giga' app/
  5b. tints — per-page accents (\`accents\` map) + FeatureCard tint hexes in page files
  6b. fonts — if not using "system", add your own @font-face + --font-* stacks
  9. verify — update BRAND.routeMarkers/homepageInvariants in scripts/verify.mjs
             as you rewrite copy; keep old-brand regexes in bannedInComponents
  build & check (SKILL.md §9):  npx tsc --noEmit && npx next build && node scripts/verify.mjs`);
process.exit(v.status ?? 1);
