# Component library

Reusable building blocks for the Mel showcase site (built on the Giga replica's component kit). All components are typed,
documented with JSDoc, and split server/client so pages stay mostly static.

## Conventions
- Server components by default; `"use client"` only where state/observers are needed
  (Reveal, Counter, Nav, Footer, MoodPlayer, AudioSample, ReadingProgress).
- All copy/data lives in `lib/content.ts` — components take data via props.
- Brand chrome strings (name, tagline, copyright, CTAs, social/trust URLs) live in the `site` object there; shared components never hard-code them.
- Containers: sections `max-w-[1600px] px-5 min-[810px]:px-11 min-[1680px]:px-5`; nav inner `max-w-[2000px]` (wider on purpose).
- Assets hotlink to the production site via `img(path)` (Next image optimizer URL) and `asset(path)`.
- Sections must set `data-nav-theme="dark" | "light"` so the fixed Nav recolors on scroll.
- Design tokens (colors `night/ember/sage/fog/ash`, fonts serif/sans/mono/article) are in
  `app/globals.css` under `@theme`, plus utilities `.h-serif`, `.eyebrow`, `.pill`, `.reveal`.

## Inventory

### primitives/
| Component | Type | Purpose |
|---|---|---|
| `Eyebrow` | server | Mono uppercase label with colored dot (`dot` prop per page accent) |
| `Reveal` | client | Fade-up on mount, load-staggered like live (`delay` ms; `className="reveal-lg"` for the hero 0.7s/16px variant) |
| `Counter` | client | Animated count-up number (`value`, `suffix`) |
| `Icon` | server | Inline stroke icon set (`name`: tune, policy, copilot, chart, spark, loop, wave, pulse, bolt, canvas, bulb, globe, cursor, play) |

### home/
| Component | Type | Purpose |
|---|---|---|
| `Hero` | server | Procedural dusk-ocean backdrop (`HeroOcean`) + serif headline + `MoodMarquee` pinned at the bottom |
| `HeroOcean` | client | The hero's underwater ambient: single-pass WebGL2 dusk ocean (`lib/ocean-paint.ts`) with a painted CSS bed on phones / reduced-motion / save-data / no-GL / lost-context, one blurred drifting SVG whale, 30fps cap, idle mount after the orb warms, and a session-sticky slow-frame kill switch. Graduated from the retired `/voices-lab` study |
| `MoodMarquee` | server | Hero banner: the repeating "Mel" wordmark band pinned at the hero's base (CSS loop, hover-pause). (Its old atom, the per-mood `MoodMark` emblem set, is parked in `_backlog/MoodMark.tsx`) |
| `MoodPlayer` | client | The "Reach Toward Her" orb — press a region and that side of her answers (up/down/left/right derived from each mood's arousal+lean); one orb, no selector bar |
| `LongformPlayer` | client | RETIRED 2026-07-12, unmounted (restore steps in its header) — was the standalone reading section; the readings now live inside MoodPlayer's center press |
| `LongformBreath` | client | RETIRED 2026-07-12, unmounted — the interim coda title row; same integration superseded it |
| `CtaSection` | server | Homepage closing CTA with ambient video |

### subpage/  (product/marketing page kit)
| Component | Type | Purpose |
|---|---|---|
| `PageHero` | server | Centered hero: accent eyebrow w/ icon, serif h1, lead left / mini-trio right, optional bg photo + media block |
| `SectionHead` | server | Serif section heading + optional lead (`light` for white pages) |
| `FeatureCard` | server | Rounded media card, centered text, per-page `tint` gradient |
| `Timeline` | server | "How it works" columns; `gradientBar` for the blue→pink→orange bar; `accent` |
| `CtaBlock` | server | Closing CTA — `variant="light"` (ambient video) or `"dark"` (rounded card + giant wordmark, for product pages) |
| `Ticker` | server | Infinite horizontal marquee of arbitrary nodes |
| `AudioSample` | client | Play/pause pill for an audio file |
| `RangeWaves` | client | The "same sentence, eight ways" exhibit: one playable row per mood drawn from the take's REAL waveform (lib/waveforms.json via scripts/gen-waveforms.mjs); accent floods the wave in time |
| `Roadmap` | server | The industry-standard phase timeline (v4 2026-07-19): one progress line, a node per phase, mono PHASE NN kicker + product-style name + clipped noun line + status word. Horizontal ≥sm, vertical rail on phones; segments draw in sequence on scroll-in, the current node pulses; phases/accent passed as data. (v3's readback exhibit + horizon ledger were cut the same day: "extremely high level") |

### article/
| Component | Type | Purpose |
|---|---|---|
| `ReadingProgress` | client | Top scroll-progress bar + "READING NN%" indicator |

### root
| Component | Type | Purpose |
|---|---|---|
| `Nav` | client | Fixed nav (top-5, 54px); recolors via `data-nav-theme`; click-open scrim dropdowns from `navMenus`; <810px: logo + burger + black fade-in menu |
| `Footer` | client | Route-aware variants: dark (product), minimal (news), light (default) |
| `Logo` | server | Brand lockup: `LogoMark` + optional wordmark from `site.name` |
| `LogoMark` | server | The mark SVG only — the single-file logo slot for rebranding (SKILL.md §11) |

## Adding a page
1. Add copy/data to `lib/content.ts`.
2. Compose from `subpage/` kit; set `data-nav-theme` per section; first section gets `pt-40`.
3. Pick the footer variant by adding the route to the lists in `Footer.tsx` if it's not the default.
4. `npx tsc --noEmit`, then `npx next build`, then `node scripts/verify.mjs` (update the
   `BRAND` block at the top of the script whenever routes **or copy** change).

## Parity-round additions (2026-06-12)
| Component | Type | Purpose |
|---|---|---|
| `SectionFade` | server | Edge-free darkening band for section boundaries (`height`/`strength`/`peak`) — see SKILL.md §12 |
| `WordmarkSignoff` | server | The giant poster "Mel" that closes a dark page, gradient-filled so it dissolves into the white footer (`strength`). Used by `/studio`, `/request` and `CtaBlock variant="dark"` — added 2026-07-19, replacing three near-identical inline copies (two of which hard-cut the letterforms at the footer edge) |
| ~~`PromoCard`~~ | — | **REMOVED** — was a corner announcement card that expanded into an inline YouTube player; deleted from the Mel build |

Changed props: `PageHero.mediaDissolve` (mask off, e.g. voice), `FeatureCard.tint`, `Timeline.accent/gradientBar`, `CtaBlock.variant("light"|"dark")/eyebrow`, `Eyebrow.style`. `Footer` variants are route-driven (dark/minimal/light).
