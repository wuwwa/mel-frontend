# Mel — design system and working skill

This document teaches a future session to make changes that look like the existing site.
Every pattern below exists in the code and is referenced by file. When in doubt, imitate an
existing page.

The one-sentence philosophy: **a warm, dark editorial site — big medium-weight grotesk
statements, a light serif for the voice's own words, and terminal-style mono labels over a
warm near-black — where all copy lives in one data file and pages are thin compositions of a
small, strict component kit.**

Current anatomy (routes, homepage sections, the orb) is in `README.md` and
`components/README.md`. This file is the design system.

---

## 1. Ground rules

1. **Copy lives in `lib/content.ts`, not in components.** Components receive copy as props.
   Brand chrome strings (name, canonical `url`, tagline, copyright, CTAs) live in the `site`
   object there. `scripts/verify.mjs` greps `components/` for hard-coded brand strings.
2. **Asset paths route through `lib/assets.ts`** (`img()`, `asset()`, `srcSet()`, re-exported
   from `lib/content.ts`). Everything is self-hosted from `public/`. Paths are data in
   `content.ts`; `verify.mjs` checks that every one exists.
3. **Every top-level section declares `data-nav-theme="dark" | "light"`** so the fixed nav
   recolours as it scrolls (`components/Nav.tsx`).
4. **The first section of every page gets `pt-40`** to clear the fixed nav.
5. **Server components by default.** `"use client"` only for state, observers or WebGL.
6. **Every page exports `metadata` via `pageMeta(...)`** from `lib/seo.ts` (canonical, og,
   twitter). A new public route also needs an `app/sitemap.ts` entry and a route marker in
   `verify.mjs`.
7. **Tokens, not hexes.** Colours come from `@theme` in `app/globals.css`; `verify.mjs`
   rejects the accent hexes in components.

---

## 2. Design tokens — `app/globals.css` `@theme`

### Colours

| Token | Value | Use |
|---|---|---|
| `night` | `oklch(0.163 0.003 30)` | the dark ground — a *warm* near-black (hue 30), never pure black |
| `night-2` | `oklch(0.21 0.004 30)` | elevated dark surfaces |
| `ember` | `#e8a23c` | THE accent: focus rings, active states, the console's highlights |
| `sage` | `#6cc04a` | success only (the copy-command check) |
| `fog` | `rgba(255,255,255,0.64)` | muted text on dark |
| `ash` | `#6f6b66` | muted text on light (warm grey, night's hue) |
| `ring` | `oklch(0.68 0.17 230)` | the global `:focus-visible` outline |

Everything else is white/black alpha. Dim text on dark is **never below `text-white/55`**
(~6:1 on night; WCAG AA needs 4.5:1). Borders: `border-white/10`–`/15` on dark,
`border-black/10` on light.

### Typography — three OFL families, self-hosted

`app/fonts.ts` loads them through `next/font/google` (downloaded at build, served from the
site, size-adjusted fallbacks). It sets `--ff-sans`, `--ff-mono`, `--ff-serif` on `<html>`;
the tokens map onto those. Change a typeface in `app/fonts.ts` only.

| Token | Family | Job |
|---|---|---|
| `--font-sans` | Inter | body (set on `body`) |
| `--font-grotesk` | Inter (opsz axis → Inter Display at large sizes) | the display ladder `.display-1..4`, the wordmark |
| `--font-mono` | Geist Mono | section markers, eyebrows, nav, labels, the console — 10–12px uppercase |
| `--font-serif` | Newsreader (variable, light 300) | `.h-serif` only: the voice's words (console title) |

The register rule: **the site speaks grotesk, the voice reads serif.** Headlines are never
bold; hierarchy comes from size.

### Display ladder (globals.css)

| Class | Size | Use |
|---|---|---|
| `.display-1` | `clamp(3.25rem, 8.2vw, 7rem)`, lh 1, −0.025em | the poster: hero openers, closing statements |
| `.display-2` | `clamp(1.875rem, 3.4vw, 3rem)` | spread titles |
| `.display-3` | `clamp(1.375rem, 1.9vw, 1.625rem)` | sub-heads |
| `.display-4` | `1.25rem` | small titles |
| `.lead` | 20/32 | standfirst |
| `.measure` / `-narrow` / `-wide` | 66 / 46 / 75ch | line-length caps |

All are weight 500. Line-heights land on the 8px baseline. Use the ladder instead of ad-hoc
`text-[clamp(...)]`.

---

## 3. Layout

- **`<Container>` and `<Grid>`** (`components/primitives/Grid.tsx`) are the only wrappers:
  1600px cap, gutters 16 → 32 → 64; a 4 / 8 / 12-column field grid. Place children with
  `col-span-*` / `col-start-*`. Asymmetry comes from column placement, not lopsided padding.
- **`<SectionMarker no="01" label="…" />`** opens a section: a hairline rule with the mono
  `01 / LABEL` under it, an optional `meta` link on the right.
- **Vertical rhythm** uses even spacing steps only (`gap-2/4/6/8`, `py-16/24/32`).
- **Backgrounds:** full-bleed photos are `<img>` or CSS backgrounds with a `maskImage`
  gradient fade into `night`. Large photos need pre-cut widths and a `srcSet` (see
  `home.hero.bgWidths`).
- **Radii:** `rounded-2xl` outside, `rounded-xl` inset, `rounded-full` for pills. No others.
- **Shadows are rare** and only on floating elements.

---

## 4. Component kit

Barrels: `@/components/primitives`, `@/components/home`, `@/components/subpage`. Full
inventory: `components/README.md`.

- **primitives/** — `Container`/`Grid`, `SectionMarker`, `Reveal` (entrance fade-up),
  `Eyebrow`, `Counter`, `Icon` (24px stroke set), `PlayGlyph`, `SectionFade` (melts a section
  boundary; never use a one-sided translucent overlay), `AmbientVideo` (plays only on
  screen, `preload="none"`, nothing for reduced-motion/save-data), `AmbientFoil` (procedural
  WebGL band), `WordmarkSignoff`.
- **home/** — `Hero` (holds the `MoodPlayer` orb), `CtaSection`.
- **subpage/** — `PageHero`, `SectionHead`, `FeatureCard`, `Timeline`, `CtaBlock`, `Ticker`,
  `Roadmap`.
- **contact/** — `CommandLine` (the install commands, plain selectable text), `ContactForm`,
  `MessageForm`, `ContactReel`.
- **studio/** — `StudioConsole` + `studio-console.css` (scoped under `.mel-studio`).
- **Pills** (`.pill-light`, `.pill-dark`, `.pill-ghost`) are the only button styles.

---

## 5. Motion and interaction

- Easing: `cubic-bezier(.16,1,.3,1)` for entrances, `cubic-bezier(0,0,.2,1)` for hovers and
  chrome, 0.2–0.5s. Nothing bounces.
- **Entrances:** `Reveal` adds `.visible` (`.reveal` = 0.5s / 12px rise; `.reveal-lg` =
  0.7s / 16px for heroes). Stagger 60–160ms.
- **Marquees:** pure CSS translateX loop (~40s), pause on hover.
- **Hovers:** opacity shifts and sibling dimming (`group-has-[a:hover]/x:opacity-25
  hover:opacity-100!`); pills shift background, not opacity.
- **Focus:** global `:focus-visible` ring in globals.css. Never `outline-none` without a
  replacement: inputs use `focus-visible:outline-2 focus-visible:outline-offset-4
  focus-visible:outline-ember`; the console uses `var(--ember)`.
- **Reduced motion:** globals.css collapses transitions and animations; JS animation (the
  orb, the foil, counters) must check `prefers-reduced-motion` too.
- **WebGL** (orb, foil): cap supersampling at 2x, run only while on screen, keep a painted
  CSS fallback for no-GL / lost-context / save-data.

---

## 6. Audio

Every clip is a `.wav` master plus `.opus` and `.m4a` siblings
(`node scripts/transcode-audio.mjs`). `lib/voice-player.ts` plays them all: Opus, then m4a, then
wav. It stops each line on a short fade. The rules are in `docs/VOICE.md`.

---

## 7. Build and preview

- `npx tsc --noEmit` — fast type check.
- `npm run build` — writes `out/`. Never run raw `next build` beside a live `next dev`.
- `node scripts/verify.mjs` — source hygiene, media paths, route HTML, SEO heads. Update
  its `BRAND` block when routes or marker copy change.
- `node scripts/screenshots.mjs --widths 1440 --tile 900` — headless screenshots of `out/`
  into `shots/` (ignored). Look at them after any visual change.
- `npm run build && node scripts/make-og.mjs` — re-render `public/og/og-default.png` from
  `scripts/og-card.html`.
- `node scripts/new-variant.mjs <dest> --config brand.json` — stamp a rebranded copy (see
  `brand.config.example.json`): `site` object, colour tokens, verify invariants. Swap the
  logo in `components/LogoMark.tsx` and the fonts in `app/fonts.ts` by hand.

---

## 8. Checklist for any change

- [ ] Copy in `lib/content.ts`, not in a shared component
- [ ] Section has `data-nav-theme`; first section `pt-40`
- [ ] `<Container>` + `<Grid>`; type from the display ladder or `.h-serif`
- [ ] Muted text `text-fog` / `text-white/55` (dark) or `text-ash` (light)
- [ ] Every focusable element shows a focus ring
- [ ] Asset paths via `img()` / `asset()` / `srcSet()`; new audio transcoded
- [ ] `metadata` via `pageMeta`; new routes in `app/sitemap.ts` and `verify.mjs`
- [ ] `tsc` clean, `npm run build`, `node scripts/verify.mjs`, screenshots checked
