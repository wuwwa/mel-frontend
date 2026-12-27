// Build wrapper — collision-proof + cold-manifest-race tolerant.
//
// WHY THIS EXISTS (two distinct Next-15 footguns it neutralizes):
//
// 1. DEV-SERVER CORRUPTION (the "Cannot find module './NNN.js'" 500 that "happens
//    a lot"). A plain `next build` writes the DEFAULT `.next` dir — the SAME dir a
//    running `next dev` server uses. Building while dev is live corrupts that
//    server's webpack chunk cache and it 500s with:
//      Cannot find module './331.js'  (Require stack → .next/server/webpack-runtime.js)
//    FIX: this wrapper ALWAYS builds into an ISOLATED distDir (.next-build) via the
//    DIST_DIR env that next.config.ts honors. So `npm run build` can NEVER touch a
//    live dev server's `.next`. (output:"export" writes the full static site INTO
//    that distDir; we then mirror it to ./out — the documented export location.)
//
// 2. COLD-MANIFEST RACE. The first `next build` against a cold distDir intermittently
//    fails the static export of `/` with "Could not find files for /_error in
//    build-manifest.json" / "TypeError: a[d] is not a function". The /_error chunk
//    isn't in the freshly-written manifest yet on the first pass; a warm second
//    build always succeeds. So we retry ONCE. A real code/SSR error fails on the
//    retry too — this only papers over the known race, not genuine failures.
//
// PREFLIGHT (the decisive guard): a `next build` and a live `next dev` for the same
// project corrupt each other through Next's SHARED compiler caches — empirically,
// neither an isolated distDir, an .mjs config, nor skipping the out/ mirror prevents
// it (the dev server's `.next/server/webpack-runtime.js` ends up referencing chunk
// IDs the build renumbered → "Cannot find module './NNN.js'" 500). This is a known
// Next limitation, not a config we can flip. So we DETECT a running dev server and
// REFUSE to build, rather than silently corrupt it. Recover a corrupted dev server
// with `npm run dev:fresh`. Override the guard (you accept the dev server will break)
// with FORCE_BUILD=1.
//
// Override the isolated dir with DIST_DIR=... ; skip the out/ mirror with NO_OUT=1.

import { spawnSync } from "node:child_process";
import { rmSync, cpSync, existsSync } from "node:fs";
import { createConnection } from "node:net";

const DIST = process.env.DIST_DIR || ".next-build";
const OUT = "out";
const ATTEMPTS = 2;
const DEV_PORTS = [3000, 3001, 3002];

function portInUse(port) {
  return new Promise((resolve) => {
    const s = createConnection({ host: "127.0.0.1", port });
    let done = false;
    const finish = (v) => { if (done) return; done = true; s.destroy(); resolve(v); };
    s.on("connect", () => finish(true));   // something is listening
    s.on("error", () => finish(false));    // ECONNREFUSED etc. — closed (also destroys the socket)
    const t = setTimeout(() => finish(false), 500);
    t.unref?.();                           // don't keep the process alive on this timer
  });
}

async function preflight() {
  if (process.env.FORCE_BUILD) return;
  const live = [];
  for (const p of DEV_PORTS) if (await portInUse(p)) live.push(p);
  if (live.length) {
    console.error(
      `\n[build] REFUSING to build: a dev server appears to be running on port ${live.join(", ")}.\n` +
      `        A production build and a live 'next dev' corrupt each other's caches\n` +
      `        (the recurring "Cannot find module './NNN.js'" 500). Stop the dev server\n` +
      `        first, or run 'npm run dev:fresh' afterward to recover it.\n` +
      `        To build anyway (will break the dev server): FORCE_BUILD=1 npm run build\n`,
    );
    process.exit(2);
  }
}

function build() {
  const r = spawnSync("npx", ["next", "build"], {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, DIST_DIR: DIST },
  });
  return r.status === 0;
}

function mirrorToOut() {
  if (process.env.NO_OUT) return;
  if (!existsSync(DIST)) {
    console.error(`[build] expected export at ${DIST}/ but it's missing — not mirroring to ${OUT}/.`);
    return;
  }
  // Replace out/ wholesale so deletions propagate (stale clips/routes don't linger).
  // Do NOT swallow the rm error: on Windows a `serve out` (or other process) holding
  // out/ open makes rmSync fail, and copying into a half-deleted dir leaves a corrupt,
  // silently-stale out/ (a real footgun). Fail loudly with the likely cause instead.
  try {
    rmSync(OUT, { recursive: true, force: true });
  } catch (e) {
    console.error(
      `\n[build] could NOT clear ${OUT}/ (${e.code}) — likely a process is holding it open\n` +
      `        (e.g. 'npx serve out'). The fresh build is in ${DIST}/; ${OUT}/ was left UNTOUCHED\n` +
      `        to avoid a half-written, silently-stale ${OUT}/. Stop that process and re-run.\n`,
    );
    process.exit(3);
  }
  cpSync(DIST, OUT, { recursive: true });
  console.log(`[build] mirrored ${DIST}/ → ${OUT}/ (the static export to serve).`);
}

// Routes that are dev/A-B only and must NEVER reach a public deploy. They stay in
// the source tree (so `next dev` can render them for ongoing study) and are noindex +
// sitemap-excluded, but `output:"export"` still emits their HTML — directly reachable
// by URL. So we delete those artifacts from the mirrored ./out after every build.
// Keep this list in sync with any route whose page.tsx sets robots:{index:false}.
// Override (keep them in out/, e.g. to QA the study against a real server) with KEEP_DEV_ROUTES=1.
const NON_PUBLIC_ROUTES = []; // empty right now (/voices-lab deleted 2026-07-03; /business
// lived here for a few hours on 2026-07-30 before the register toggle replaced the route —
// see components/home/VoiceSection.tsx)
function stripNonPublic() {
  if (process.env.NO_OUT || process.env.KEEP_DEV_ROUTES) return;
  for (const route of NON_PUBLIC_ROUTES) {
    for (const ext of ["html", "txt"]) {
      const f = `${OUT}/${route}.${ext}`;
      if (existsSync(f)) { rmSync(f, { force: true }); console.log(`[build] stripped dev route from export: ${f}`); }
    }
    // Nested-route form (out/<route>/index.html) if the export ever uses it.
    if (existsSync(`${OUT}/${route}`)) { rmSync(`${OUT}/${route}`, { recursive: true, force: true }); console.log(`[build] stripped dev route dir from export: ${OUT}/${route}/`); }
  }
}

await preflight();

for (let i = 1; i <= ATTEMPTS; i++) {
  if (build()) {
    if (i > 1) console.log(`\n[build] succeeded on attempt ${i} (recovered from the cold-manifest race).`);
    mirrorToOut();
    stripNonPublic();
    console.log(`[build] done. Built in ${DIST}/ — no dev server was running, so nothing to corrupt.`);
    process.exit(0);
  }
  if (i < ATTEMPTS) console.log(`\n[build] attempt ${i} failed; retrying once (warm ${DIST})...\n`);
}

console.error("\n[build] failed after retry — this is a real build error, not the cold-manifest race.");
process.exit(1);
