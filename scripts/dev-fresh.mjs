// `npm run dev:fresh` — recover a dev server corrupted by a concurrent build
// (the "Cannot find module './NNN.js'" 500), or just start from a clean cache.
// Deletes the dev server's `.next` (regenerable, gitignored) then starts `next dev`.
// Next rebuilds `.next` from scratch on launch, so the stale/renumbered chunks that
// cause the 500 are gone. Pass a port: `npm run dev:fresh -- -p 3001`.

import { spawnSync, spawn } from "node:child_process";
import { rmSync } from "node:fs";

console.log("[dev:fresh] clearing .next (corrupt/stale dev cache)…");
try {
  rmSync(".next", { recursive: true, force: true });
  console.log("[dev:fresh] .next removed.");
} catch (e) {
  // next dev updates .next IN-PLACE — it does NOT wholesale-replace it — so a stale/
  // corrupt .next we couldn't delete may NOT get fixed. The usual cause is a dev
  // server still holding the dir; bail so the user stops it rather than "recovering"
  // onto the same broken cache.
  console.error(
    `\n[dev:fresh] could NOT remove .next (${e.code}) — a process is likely still holding it\n` +
    `            (a running 'next dev'). Stop every dev server for this project, then re-run\n` +
    `            'npm run dev:fresh'. Not starting dev on the un-cleared cache.\n`,
  );
  process.exit(1);
}

// pass through any extra args (e.g. -p 3001)
const extra = process.argv.slice(2);
console.log(`[dev:fresh] starting next dev ${extra.join(" ")}…`);
const child = spawn("npx", ["next", "dev", ...extra], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
child.on("exit", (code) => process.exit(code ?? 0));
