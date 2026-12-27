/**
 * Asset plumbing. Every image, video and audio file the site shows is ours and
 * is self-hosted from public/ under the same path. Components never hard-code
 * asset URLs: they call these helpers with paths stored in lib/content.ts, so
 * a future CDN only needs a change here. `scripts/verify.mjs` enforces this.
 *
 * Fonts are not routed through this module: app/fonts.ts self-hosts them via
 * next/font.
 */

/** Photos and UI captures. `_w` is the intended render width; the file is
 *  served as-is from public/ (responsive variants are explicit `srcset`s). */
export const img = (path: string, _w?: number) => path;

/** Direct files: SVGs, audio, video. */
export const asset = (path: string) => path;

/** `srcset` for an image with pre-cut width variants next to it in public/:
 *  `/x.webp` + `[1280, 1920]` → `/x-1280.webp 1280w, /x-1920.webp 1920w, /x.webp <full>w`.
 *  `full` is the master's own width; the master itself is the last candidate. */
export const srcSet = (path: string, widths: readonly number[], full: number) =>
  [...widths.map((w) => `${path.replace(/(\.\w+)$/, `-${w}$1`)} ${w}w`), `${path} ${full}w`].join(", ");
