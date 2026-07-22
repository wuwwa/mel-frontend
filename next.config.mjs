import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

/**
 * Static export: `npm run build` (scripts/build.mjs) emits a fully static site
 * into ./out that any static file server can serve (e.g. `npx serve out`).
 * All images/video/fonts are hotlinked from the production site, so no image
 * optimizer is needed.
 *
 * WHY .mjs, NOT .ts (deliberate — this is a robustness fix): a `next.config.ts`
 * forces Next to run its `next-config-ts` TRANSPILE step on every invocation,
 * and that transpile/config-load touches the DEFAULT `.next` dir BEFORE `distDir`
 * is even read. So `next build` would corrupt a live `next dev` server's `.next`
 * (→ the recurring "Cannot find module './NNN.js'" 500) even when DIST_DIR is set.
 * A plain `.mjs` config needs no transpile step, so a build never writes the dev
 * server's `.next`. Keep this file as `.mjs`.
 *
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  output: "export",
  // Pin the workspace root to THIS folder. A stray package-lock.json one level up
  // made Next infer the wrong root and warn on every dev/build; this silences it
  // and keeps file tracing scoped to the app.
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  // Validation/export builds run in an ISOLATED distDir (DIST_DIR=.next-build,
  // set by scripts/build.mjs) so the build output never clobbers a running
  // `next dev` server's `.next`. Belt-and-suspenders with the .mjs config above.
  ...(process.env.DIST_DIR ? { distDir: process.env.DIST_DIR } : {}),
};

export default nextConfig;
