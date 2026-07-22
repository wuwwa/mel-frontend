#!/usr/bin/env node
/**
 * build-bundled.mjs — the export that goes INSIDE the Docker image.
 *
 * The site is built twice on purpose. One build serves mel-voice.fly.dev and has the whole
 * nav; the other is baked into the container, where `deploy-refresh.sh` curates it down to
 * studio.html + 404.html because the marketing site is 30 MB of images and video the console
 * never touches. Those two want different navs: in the bundled one, Home / Engine / Request /
 * the logo all pointed at pages that are not in the image, so three of four nav targets hit a
 * stock Next 404 with the header drawn white-on-white above it.
 *
 * So: NEXT_PUBLIC_MEL_BUNDLED=1 (read by components/Nav.tsx), built into out-bundled/ so it
 * cannot be confused with the public export sitting in out/.
 *
 *   node scripts/build-bundled.mjs
 *   MEL_OUT_BYO=<repo>/out-bundled bash deploy-refresh.sh --byo --push-public
 *
 * Same dev-server guard as scripts/build.mjs: it shells out to that script, which refuses to
 * run while a dev server is up rather than corrupting its .next.
 */
import { execFileSync } from "node:child_process";
import { existsSync, rmSync, renameSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "out");
const DEST = join(ROOT, "out-bundled");
const KEEP = join(ROOT, ".out-public-during-bundled-build");

// out/ is the PUBLIC export and is what fly and the personal image use. Park it rather than
// let this build overwrite it -- getting those two crossed would put a nav with no Home on
// the public site, which is the exact failure this script exists to prevent.
const parked = existsSync(OUT);
if (parked) {
  rmSync(KEEP, { recursive: true, force: true });
  renameSync(OUT, KEEP);
}

try {
  execFileSync("node", [join(ROOT, "scripts", "build.mjs")], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_MEL_BUNDLED: "1", NEXT_PUBLIC_MEL_BACKEND: "" },
  });
  rmSync(DEST, { recursive: true, force: true });
  renameSync(OUT, DEST);
  console.log(`[build-bundled] done → ${DEST}`);
} finally {
  if (parked) {
    rmSync(OUT, { recursive: true, force: true });
    renameSync(KEEP, OUT);
    console.log("[build-bundled] restored the public export in out/");
  }
}
