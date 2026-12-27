#!/usr/bin/env node
/**
 * make-og.mjs — render scripts/og-card.html to public/og/og-default.png (1200×630).
 *
 * The card carries COPY, so it has to be regenerable. Before this existed, og-card.html's
 * header promised "node scripts/make-og.mjs" and no such file was ever written, so the
 * shipped PNG drifted years away from its source: it still advertised "ONE VOICE, EIGHT
 * MOODS" and "A voice with a pulse." after both were struck everywhere else. Edit the HTML,
 * run this, commit both.
 *
 * Zero npm dependencies — same approach as screenshots.mjs: drive a headless Chrome over the
 * DevTools protocol. Chrome is found the same way, and --exe overrides it.
 *
 *   npm run build && node scripts/make-og.mjs
 *   node scripts/make-og.mjs --exe "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
 *
 * Fonts come from the build: next/font (app/fonts.ts) writes them to out/_next/static/media
 * with an @font-face rule per file in out/_next/static/css. This script copies those rules
 * and the --ff-* variables into the card, stages it inside ./out so the font URLs resolve
 * off the filesystem, renders via a file:// URL, then removes the staged copy.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "scripts", "og-card.html");
const EXPORT = join(ROOT, "out");
const CSS_DIR = join(EXPORT, "_next", "static", "css");
const STAGED = join(EXPORT, "_og-card.staged.html");
const OUT = join(ROOT, "public", "og", "og-default.png");
const WIDTH = 1200, HEIGHT = 630;

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };

function findChrome() {
  const fromFlag = flag("--exe") || process.env.SHOTS_BROWSER;
  if (fromFlag && existsSync(fromFlag)) return fromFlag;
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  return null;
}

const exe = findChrome();
if (!exe) {
  console.error("make-og: no Chrome found. Pass --exe <path> or set SHOTS_BROWSER.");
  process.exit(1);
}
if (!existsSync(SRC)) {
  console.error("make-og: missing " + SRC);
  process.exit(1);
}

if (!existsSync(CSS_DIR)) {
  console.error("make-og: no built CSS in " + CSS_DIR + ". Run `npm run build` first.");
  process.exit(1);
}
// Pull the next/font rules out of the built CSS: every @font-face, and the
// `.__variable_x{--ff-*:...}` classes re-scoped to :root. The font URLs are root-relative
// (/_next/static/media/x.woff2); under file:// that is the drive root, so rebase them onto
// the staged card in out/.
const css = readdirSync(CSS_DIR).filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(join(CSS_DIR, f), "utf8")).join("\n");
const faces = (css.match(/@font-face\{[^}]*\}/g) || [])
  .map((r) => r.replaceAll("url(/_next/", "url(./_next/").replaceAll("url(../media/", "url(./_next/static/media/")
    // swap would let the one-shot screenshot fire on the fallback face; block waits for the file
    .replace("font-display:swap", "font-display:block"));
const vars = (css.match(/\.__variable_\w+\{--ff-[^}]*\}/g) || [])
  .map((r) => r.replace(/^\.__variable_\w+/, ":root"));
if (!faces.length || vars.length < 3) {
  console.error("make-og: could not find the next/font rules in " + CSS_DIR);
  process.exit(1);
}
writeFileSync(STAGED, readFileSync(SRC, "utf8").replace("/*NEXT_FONTS*/", [...faces, ...vars].join("\n")));
mkdirSync(dirname(OUT), { recursive: true });

const url = pathToFileURL(STAGED).href;
const args = [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-sandbox",
  "--force-device-scale-factor=1",
  "--allow-file-access-from-files",          // the @font-face files are file:// siblings
  "--window-size=" + WIDTH + "," + HEIGHT,
  "--virtual-time-budget=4000",              // let the woff2 files load and lay out
  "--screenshot=" + OUT,
  url,
];

const proc = spawn(exe, args, { stdio: ["ignore", "pipe", "pipe"] });
let stderr = "";
proc.stderr.on("data", (d) => { stderr += d.toString(); });
proc.on("exit", (code) => {
  rmSync(STAGED, { force: true });
  if (code !== 0 || !existsSync(OUT)) {
    console.error("make-og: chrome exited " + code + "\n" + stderr.split("\n").slice(-8).join("\n"));
    process.exit(1);
  }
  console.log("make-og: wrote " + OUT + " (" + WIDTH + "x" + HEIGHT + ")");
  console.log("make-og: re-run `npm run build` so the export picks up the new card.");
});
