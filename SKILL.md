# Giga replica — design philosophy & working skill

This document teaches a future session to make changes that are indistinguishable from
the existing site. It is grounded in this codebase (audited against live giga.ai on
2026-06-11). When in doubt, imitate an existing page — every pattern below already
exists in the code and is referenced by file.

The one-sentence philosophy: **a warm, dark editorial site — literary serif headlines
and terminal-style mono labels over near-black warm grey, punctuated by one orange
dot — where all copy lives in one data file and pages are thin compositions of a
small, strict component kit.**

> **NOTE — current Mel site structure supersedes the Giga-replica page/section references in this doc.**
> The design system below (tokens, typography, color, animation, layout idioms) is still canonical and
> must be imitated. Only the *site anatomy* — routes, page recipes, homepage section list, component
> inventory — has moved on. The live product is **Mel**, an ad / landing showcase for the Iris on-device
> voice engine, built ON this design system but its own product. Current reality:
> - **Routes (the only ones):** `/` and `/how-it-works` (the `/voices` + `/voices-lab` pair was retired
>   2026-07-03; the procedural ocean became the homepage hero). The giga.ai routes (agent-canvas, insights,
>   voice-experience, browser-agent, doordash, hallucinations, news, careers, contact, privacy-policy,
>   terms-of-service) are **not** Mel routes.
> - **Homepage (`app/page.tsx`) = three sections only:** Hero → MoodPlayer → CtaSection. The readings
>   live inside the orb (2026-07-12): after her greeting, center presses read short pages aloud.
> - **MoodPlayer = ONE "Reach Toward Her" orb** — press a region and that side of her answers
>   (up = lit-up, down = quiet, left = held, right = leans in). Eight sides/moods of one voice; shared
>   engine `lib/orb-paint.ts`. NOT tap-to-cycle, NOT a grid of orbs, NO selector bar.
> - **The homepage hero = a procedural dusk ocean** (HeroOcean.tsx, WebGL + painted CSS bed fallback).
>   (An earlier infinite draggable grid of orbs was built then scrapped — never live.)
> - Components named below as homepage sections — PromoCard, LogoMarquee, StatsBand, GroupIntro,
>   VoicePanel, ProductPanel, Spotlight, MoodSpectrum — are **historical/removed** from the Mel home.

---

## 1. Ground rules (never violate)

1. **Copy lives in `lib/content.ts`, not in components.** Shared/structured copy
   (nav, footer, homepage, badges, logos) is data; components receive it via props.
   Brand chrome strings — site name, tagline, copyright, sign-in/demo CTAs, social
   URLs, trust URL, blog breadcrumb, CTA defaults — live in the `site` object there;
   shared components import it rather than hard-coding strings.
   Page-specific copy may live in the page file (see `app/careers/page.tsx`'s
   `values`/`benefits` arrays or the `form` block atop `app/contact/ContactForm.tsx`)
   but never inside a shared component.
2. **Assets route through `lib/assets.ts` — never hard-code asset URLs.**
   `img(path)` → Next image-optimizer URL (photos/UI captures); `asset(path)` →
   direct file URL (SVGs, audio, video); `remote(url)` → third-party absolute
   URLs (all re-exported from `lib/content.ts`). By default they hotlink the
   production CDN (`ASSET_BASE`); flipping `SELF_HOST` serves the same paths
   from `public/` once `node scripts/download-assets.mjs` has mirrored them
   (run it outside the sandbox — the CDN is unreachable from inside).
   `scripts/verify.mjs` fails on literal hotlinks in app/ or components/.
3. **Every top-level section declares `data-nav-theme="dark" | "light"`** so the fixed
   nav recolors as it scrolls (`components/Nav.tsx` watches these). Forgetting this
   leaves the nav unreadable over the wrong background.
4. **First section of every page gets `pt-40`** to clear the fixed nav (20px offset + 54px bar).
5. **Server components by default.** `"use client"` only for state/observers — the
   full list today: Reveal, Counter, Nav, Footer, ProductPanel, VoicePanel, PromoCard,
   AudioSample, ReadingProgress. Keep new interactivity in small client islands.
6. **Unreplicated routes link to the live site as absolute URLs** (`https://giga.ai/...`).
   Current examples: `/omni-channel`, `/news/leadership`, `/news/product`, and the two
   newest article slugs (see `app/news/page.tsx`, marked `external: true`).
7. **The contact form is intentionally inert** (`app/contact/ContactForm.tsx`) — the
   production form is a third-party Surface iframe. Don't wire it up. Its copy
   (fields, button, note) is the `form` data block at the top of that file.
8. **Every page exports `metadata` via `pageMeta(...)` from `lib/seo.ts`** —
   `{ title, description, path, image? }`. It emits the full live-matching head:
   canonical, og:title/description/url/site_name/type/image, twitter summary
   card. (Next merges metadata per *top-level* key, so a page that set only
   `title` would silently keep the homepage's og block — the helper prevents
   that.) Site-wide head bits stay in `app/layout.tsx` (metadataBase, favicons,
   `site.verification` tokens); `app/robots.ts` + `app/sitemap.ts` emit
   robots.txt/sitemap.xml into the export, all driven by `site.url`.
   og:image: default card `/og/og-default.png`; browser-agent + hallucinations
   have their own `/og/og-*.png`; news articles pass their CMS hero URL.
   (All verified against live head-for-head, 2026-06-11.)

---

## 2. Design tokens — `app/globals.css` `@theme`

### Colors

| Token | Value | Use |
|---|---|---|
| `night` | `oklch(0.163 0.003 30)` | the dark background — a *warm* near-black (hue 30), never pure black |
| `night-2` | `oklch(0.21 0.004 30)` | elevated dark surfaces (floating promo card, chat mocks) |
| `ember` | `#ff4d00` | THE brand accent. Eyebrow dot, hero pill dot, article pull-quote rule, "Live" dots |
| `sage` | `#6cc04a` | one job only: the green "COMPLIANT" eyebrow dot in the footer |
| `fog` | `rgba(255,255,255,0.64)` | muted text on dark backgrounds |
| `ash` | `#6f6b66` | muted text on light backgrounds (warm grey, matches night's hue) |
| `ring` | `oklch(0.68 0.17 230)` | the global `:focus-visible` outline (live's own value) |

Everything else is built from white/black alphas, not new colors:
- Dark-surface borders: `border-white/10` (cards), `border-white/12`–`/15` (column dividers).
- Light-surface borders: `border-black/10` (cards/rules), `border-black/15` (form controls).
- Dark card fill: `bg-black/20` or `/25` over `bg-night`.
- Light hover fill: `bg-black/[.04]` (nav dropdown items).

### Per-page accents (`accents` in `lib/content.ts`)

agent-canvas `#ff8a4d` (amber) · insights `#4fd1a5` (green) · voice `#8b9cf5` (periwinkle)
· browser-agent `#5b8def` (blue). These color: the PageHero label+icon, FeatureCard
`tint` gradients (darker variants like `#b06a2e`, `#2e7a5e`, `#5e5aa8` for card washes),
Timeline tags, and Eyebrow dots on that page. DoorDash red `#ff3008` appears only in the
Spotlight gradient. The Timeline `gradientBar` is `from-[#5b8def] via-[#e86bb3] to-[#ff8a4d]`.

### Typography — five families, five jobs

| CSS var | Family | Job |
|---|---|---|
| `--font-serif` | emilioDisplay (300) | ALL display headlines, via `.h-serif` only |
| `--font-sans` | gigaSansText | body default (set on `body`) |
| `--font-display` | gigaSansDisplay | card/feature titles (`font-display`, 20–26px, `tracking-tight`) |
| `--font-mono` | geistMono | eyebrows, labels, dates, stats labels — always 10–12px uppercase |
| `--font-article` | sourceSerif4 | long-form article body text only (blog posts) |

Fonts are `@font-face` hotlinks to production's own files in `globals.css` — don't
substitute or self-host.

`.h-serif` = serif + weight 300 + `letter-spacing:-0.03em` + `line-height:1.15`.
Headlines are **never bold**; hierarchy comes from size, not weight.

### Type scale (the actual clamps in use)

| Role | Size | Where |
|---|---|---|
| Homepage h1 | `clamp(2.75rem,4.6vw,5.5rem)` | `home/Hero.tsx` |
| Page h1 | `clamp(2.5rem,5vw,3.75rem)` | `subpage/PageHero.tsx`, careers, contact |
| CTA h2 (light & dark) | `clamp(2.5rem,7.5vw,3.75rem)` | `CtaBlock`, `CtaSection` (steep vw: 40px mobile → 60px from ~800px) |
| Section h2 | `clamp(2rem,4.3vw,2.75rem)` | `SectionHead`, `Timeline`, intros |
| Homepage group h2 | `clamp(2.5rem,4vw,3rem)` | `GroupIntro` |
| Article h1 | `clamp(2.2rem,4.6vw,3.4rem)` | `components/article.tsx` |
| Article h2 | `clamp(1.6rem,2.8vw,2.2rem)` | same |
| Card titles | `text-[30px]` FeatureCard / `text-[26px]` ProductPanel, `font-display tracking-tight` | FeatureCard, ProductPanel |
| Body/lead | `text-[15px] leading-relaxed` (hero sub + stats copy are `16px`) | leads, panel copy |
| Card body | `text-[14px]`–`[14.5px] leading-relaxed` | FeatureCard, minis |
| Mini titles | `text-[14.5px]`–`[15px] font-medium` | hero trios |
| Mono labels | `text-[11px] uppercase tracking-wide` | everywhere |
| Stats | `text-[44px] font-display tracking-[-0.03em]` | StatsBand, Spotlight |

Headlines constrain line length with `max-w-[Nch]` (12–24ch) + `text-balance`;
paragraphs with `max-w-[40ch]`–`[60ch]`. Pick the nearest existing value.
All clamps above were re-measured against live at 375/810/1024/1280/1680 on
2026-06-11 (the original desktop-only audit overshot every cap).

---

## 3. Layout idioms

- **Container:** `mx-auto max-w-[1600px] px-5 min-[810px]:px-11 min-[1680px]:px-5` —
  used by every section. (Live's `max-w-section` token = 1600px; padding is 20px on
  mobile, 44px from 810px, then back to 20px past 1680px where the centered cap takes
  over.) The nav inner is deliberately wider — `max-w-[2000px]` — so on wide monitors
  the header keeps growing past the content and reads as fluid (see §7). The doordash
  page is the one exception: its containers are `w-[92%] max-w-[1600px]` with no px
  padding, matching live. Articles use `max-w-[745px] px-6` (`components/article.tsx`,
  live `max-w-article` = 745px); the doordash case study uses `max-w-[760px]` for its
  article column.
- **The breakpoint is `min-[810px]`** for layout splits (not `md:`). `sm:` is used for
  the 3-column mini trios, `lg:` only for gutter width and the doordash TOC, `md:` only
  in nav/footer/promo-card chrome.
- **Signature grid #1 — intro split:** eyebrow + serif h2 left, content right.
  GroupIntro is `grid min-[810px]:grid-cols-[1fr_2fr]` (live is 1:2, not 1:1);
  PageHero lead/minis and the CTA blocks are `min-[810px]:flex min-[810px]:justify-between`
  with max-width-constrained children (matches live, which content-sizes the columns);
  browser-agent SectionIntro keeps `min-[810px]:grid-cols-2`.
- **Signature grid #2 — divider trio:** 3 columns separated by left borders, not gaps.
  The left border rail stays on mobile too (live keeps it): GroupIntro minis stack
  single-column with `border-l border-white/10 pl-6`; PageHero minis stay 3-up and
  scroll horizontally on mobile (`grid-cols-[repeat(3,240px)]` in an `overflow-x-auto`
  wrapper, `minmax(139px,190px)` tracks from 810px). StatsBand counters stack below
  810 and keep the rail. (Timeline non-gradientBar mode unchanged.)
- **Card pairs:** `grid gap-5 min-[1024px]:grid-cols-2` (FeatureCard pairs on product
  pages — live stacks them all the way to 1024, not 810; browser-agent trio uses
  `min-[1024px]:grid-cols-3`).
- **Section rhythm:** big sections `pt-24`–`pt-28`, `pb-10` on a page's last dark block
  before the CTA; `SectionHead` carries `pb-14 pt-24`. Vertical gaps inside grids: `gap-10`–`gap-16`.
- **Panel inset pattern:** dark cards wrap media in an inner rounded box inset by the
  card's padding: outer `rounded-2xl border border-white/10 bg-black/20`, inner
  `m-3 mt-0 …` or `mx-3 mb-3 min-h-[320–460px] overflow-hidden rounded-xl`. Radii are
  always `rounded-2xl` outside / `rounded-xl` (or `rounded-lg` for small floats) inside.
  No other radii except `rounded-full` for pills/dots/badges.
- **Backgrounds:** full-bleed photos are CSS `background-image` divs with a
  `maskImage: linear-gradient(...)` fade into `night` (Hero fades up, PageHero fades
  down), usually with reduced opacity (`opacity-60`–`80`).
- **Shadows are rare and dramatic**, only on floating elements:
  `shadow-[0_24px_60px_-18px_rgba(0,0,0,.6)]` (stacked UI captures),
  `shadow-[0_18px_50px_-12px_rgba(0,0,0,.7)]` (promo card),
  `shadow-[0_24px_60px_-20px_rgba(0,0,0,.35)]` (nav dropdown). Light cards get at most
  `shadow-[0_1px_2px_rgba(0,0,0,.04)]` (Spotlight) — never material-style elevation.

---

## 4. Component kit — what to reach for

Import barrels: `@/components/primitives`, `@/components/home`, `@/components/subpage`,
`@/components/article`. Full inventory with server/client split: `components/README.md`.

### primitives/

- **`Eyebrow`** — the mono label with colored dot that sits above almost every heading.
  `<Eyebrow className="text-fog" dot="#4fd1a5">How it works</Eyebrow>`. `className`
  carries the text color (`text-fog` dark / `text-ash` light); `dot` takes the page accent
  (defaults ember). The `.eyebrow` CSS class alone is used where it must be a link (hero pill).
- **`Reveal`** — wrap *every* section-level element in it (see §5 for stagger rules).
- **`Counter`** — animated stat number. Only inside a mono-label + big-number stack:
  label `font-mono text-[11px] uppercase text-fog`, number `font-display text-[44px]`.
- **`Icon`** — 24px-viewBox stroke icons (`strokeWidth 1.6`). Names: tune, policy,
  copilot, chart, spark, loop, wave, pulse, bolt, canvas, bulb, globe, cursor, play.
  Add new icons to `primitives/Icon.tsx` in the same single-path stroke style.

### subpage/ — the product-page kit (dark pages)

- **`PageHero`** — every product page opens with it: centered accent label+icon,
  centered serif h1, then lead-left / mini-trio-right grid, optional `bg` photo and
  `media` block. See `app/agent-canvas/page.tsx` for the fullest usage.
- **`SectionHead`** — serif h2 (+optional lead) between card groups. `light` on white pages.
- **`FeatureCard`** — the workhorse: centered eyebrow/title/copy over a `tint` gradient
  wash, UI capture below (`tall` → `min-h-[460px]`). Used in pairs.
- **`Timeline`** — "HOW IT WORKS" tag/title/body columns; `gradientBar` for the
  agent-canvas style colored bar, otherwise border-divided trio; `accent` colors tags.
- **`CtaBlock`** — every page ends with one (only home and doordash use the long copy
  override). `variant="dark"` on product pages (rounded card + giant fading wordmark
  rendered from `site.name`), default light elsewhere (ambient video). Title/copy/eyebrow
  overridable per page.
- **`Ticker`** — infinite marquee for arbitrary nodes (insights loop cards,
  voice transcript chips). `speed` = seconds per loop.
- **`AudioSample`** — play/pause pill for hotlinked audio (voice-experience hero).

### home/ — homepage-only sections

**Current Mel homepage (`app/page.tsx`) = three sections: Hero → MoodPlayer → CtaSection.**
Hero = full-bleed photo + serif headline + a MoodMarquee pinned at the bottom; MoodPlayer =
the "Reach Toward Her" single orb (shared `lib/orb-paint.ts` engine, eight sides of one
voice) which ALSO carries the readings — after her greeting, each center press reads a short
page aloud (data: `home.voice.longformBreath.reads`); CtaSection closes. (LongformPlayer,
the standalone reading section, was retired into the orb 2026-07-12 — on disk, restore
steps in its header.)

*Historical (Giga-replica) homepage sections — REMOVED from the Mel home, retained here only as
design-system reference:* Hero (+PromoCard, LogoMarquee), StatsBand, GroupIntro, VoicePanel,
ProductPanel, Spotlight (former anatomy: Hero → StatsBand → dark wrapper [GroupIntro +
ProductPanel] ×2 + [GroupIntro + VoicePanel] → Spotlight → CtaSection).
**`ProductPanel`** (root) was the auto-advancing step accordion + crossfading media card —
5s per step, pauses on hover and offscreen, `mediaSide` alternates left/right.

### article/ kit (`components/article.tsx` + `article/ReadingProgress.tsx`)

Light long-form shell for blog posts: `Article` (800px column) › `ArticleHeader`
(Blog / Product & Technology breadcrumb, serif title, mono date, rounded hero image) ›
`Lead` (21px standfirst) › `P`/`H2`/`H3`/`UL`/`OL` (body is `font-article` 17px) ›
`Quote` (ember left-rule, italic) › `Tbl` (bordered rows, emphasized first column).
Add `<ReadingProgress />` for long technical pieces (see `app/hallucinations/page.tsx`;
it pairs with night-colored top bar + "READING NN%" mono chip).
The doordash case study (`app/doordash/page.tsx`) is its own pattern: sticky `Contents`
TOC left (`lg:grid-cols-[260px_1fr]`), summary box (`bg-black/[.02]` rounded), share
buttons, anchor-linked H2s with `scroll-mt-32`.

### Pills (buttons) — `.pill` in globals.css

`pill-light` (white, on dark), `pill-dark` (black, on light), `pill-ghost`
(`#171615` + white/10 border, on dark cards). Primary CTA is always a pill;
secondary action is plain text or underline. No other button styles exist.

---

## 5. Animation & interaction conventions (verified against live, 2026-06-11)

Live's signature easing is `cubic-bezier(.16,1,.3,1)` (fast-out, long settle) for
entrances and `cubic-bezier(0,0,.2,1)` (ease-out) for hovers/chrome at 0.2–0.5s.

- **Entrances run at page load, not on scroll.** Live animates whole sections with a
  `page-reveal` keyframe (0.5s, 12px rise + fade, `backwards` fill) staggered 0.08s per
  section, and hero elements with `hero-rise` (0.7s, 16px; pill at 0ms, headline/sub/CTA
  at +120ms). Below-fold content has already settled before the reader reaches it.
  Our `Reveal` (primitives/Reveal.tsx) reproduces this by adding `.visible` on mount
  (double-rAF) with per-element `delay` — `.reveal` = 0.5s/12px, `.reveal-lg`
  (hero) = 0.7s/16px, both in globals.css. Keep stagger steps in the 60–160ms range.
- **Eyebrow dots pulse.** Live runs `pulse-dot` 2s ease-out infinite — an expanding
  6px box-shadow ring in the dot color. Ours is on `.eyebrow::before` (globals.css),
  ring color derived from `--dot` via `color-mix`. The hero pill dot pulses white the
  same way (it shares `.eyebrow`).
- **Nav dropdowns are click-driven** (not hover): panel `w-[406px]`, `rounded-[10px]`,
  black/40 scrim + `backdrop-blur-[20px]`, white text, entering with `.menu-enter`
  (0.2s ease-out scale .95→1 + fade, origin-top); chevron rotates 180° while open;
  closes on outside click / Escape / item select. See `components/Nav.tsx`.
- **Marquees**: pure CSS translateX loop, ~40s per list cycle (live logo marquee:
  40s linear infinite, list doubled with `--marquee-shift: -50%`; ours triples the
  list and shifts ‑⅓ — same effective speed). Pause on hover; edge fade via mask.
- **Counters**: live's homepage stats band is *static* (90% renders instantly — no
  count-up); only the DoorDash spotlight DWR figure animates, via a very slow JS
  ticker (~1%/s, even dipping below 0 at start; final value unobservable). We keep
  the stats band static and run our `Counter` (1.5s ease-out cubic, fires at 60%
  visibility) on the spotlight — a deliberate, snappier divergence.
- **Hovers are subtle, 0.2–0.5s ease-out**: opacity shifts (`hover:opacity-60`–`100`),
  scrim fills (`hover:bg-white/10` in the dropdown), news-card images
  `group-hover:scale-[1.02]` over 0.5s (live value). Nothing bounces or springs.
- **Step accordion** (ProductPanel): `grid-template-rows 0fr→1fr` body expand, 5s
  auto-advance paused on hover/offscreen, progress line via `panelbar` scaleX,
  media crossfade `.media-item` (0.55s opacity + 12px translate).
- **prefers-reduced-motion**: globals.css carries live's exact rule (measured) —
  `*, ::before, ::after { scroll-behavior:auto; transition/animation-duration:.01ms;
  animation-iteration-count:1 }` — and the JS `Counter` snaps to its final value
  under reduced motion. Never add JS animation that bypasses these.
- **Mobile menu (<810)**: live fades in (JS-driven opacity) a solid-black fixed panel
  `inset 0 0 12px` under the nav bar; mono 11px uppercase group labels (no dot),
  40px-tall 16px items ("Smart Insights" mobile title; Careers gets an orange
  "(We're hiring!)" suffix), then a white "Talk to us" pill. No sign-in link, no
  group borders. Ours reproduces it with the CSS `.fade-in` (0.3s ease-out) — see
  `components/Nav.tsx`; mobile titles/badges are `mobileTitle`/`badge` fields on
  `navMenus` items.
- **Focus**: live ships a global `:focus-visible` ring — `outline: 2px solid
  var(--color-ring); outline-offset: 2px; border-radius: 4px` — replicated in
  globals.css with the `ring` token.
- **Verified-unknowns** (live behavior not capturable in this audit): the dropdown's
  exit animation (we unmount instantly; live has a 0.2s `exit` keyframe) and the DWR
  counter's final value/duration. Treat current replica behavior as canonical until
  measured.
---

## 6. Voice & copy style

- **Sentence case everywhere** — headlines, titles, buttons ("Talk to us", "See open
  roles"). Only mono eyebrows/labels are uppercase (via CSS, written in sentence case
  in content).
- Headlines are confident, concrete, often second-person: "Solve your biggest support
  problems without breaking a sweat", "The more tickets you handle, the better you get".
  Eyebrow + h2 pairs: terse label ("Custom agents") + benefit statement ("Built to
  handle complexity").
- Mini/feature descriptions are clipped benefit phrases **without trailing periods**
  ("Designed to help you hit KPIs"); card bodies and leads are full sentences with
  periods. Keep that distinction.
- Giga is the actor: "Giga logs in like a human agent and completes tasks end-to-end."
  Short declaratives; em-dashes and colons over subordinate clauses. Numbers are
  specific (90%, 99 languages, two weeks).
- CTA vocabulary is fixed: "Talk to us" (demo CTA), "See a demo" (nav), "Explore
  [Product]", "Learn more", "Try the demo", "Watch (1:30)".
- Product names capitalized: Agent Canvas, Smart Insights, Voice Experience, Browser
  Agent, Atlas (the built-in AI developer), Copilot.

---

## 7. Nav & footer rules

- **Nav** (`components/Nav.tsx`): fixed at `top-5` (20px below the viewport top),
  54px tall, inner capped at `max-w-[2000px] px-5` (wider than the 1600px content cap —
  the header visibly outgrows sections on wide screens). Transparent; recolors via the
  `data-nav-theme` probe at y=40 with `transition-colors duration-300`. Dropdowns are
  click-to-open dark scrim panels (see §5). Menus come from `navMenus` in content.ts — Product has 5 items
  (Omnichannel last, external), Company has 3 (Careers, News, Trust Center). Right side:
  Sign in → `https://console.gigaml.com/`, "See a demo" pill → `/contact` (pill flips
  light/dark with theme). **Below 810px the bar is logo + hamburger only** — menu
  cluster, sign-in, and the demo pill are all `hidden min-[810px]:...` (one breakpoint,
  matching live; the pill needs a wrapper div because unlayered `.pill` would beat the
  `hidden` utility). Burger `aria-label` toggles "Open menu"/"Close menu".
- **Footer** (`components/Footer.tsx`) — three route-driven variants:
  - `dark`: routes in `DARK_ROUTES` (the four product pages) — night bg, badges + columns.
  - `minimal`: any `/news*` path — tagline "AI that talks like a human.", **Company
    column swaps Contact→News** (`minimalCols`), no badges, no social, bottom bar shows
    "Built in San Francisco" instead of social icons.
  - `light`: everything else — badges + columns + X/LinkedIn social.
  - Product column order everywhere: Agent Canvas, Insights, Voice Experience,
    Browser Agent, Omnichannel. Compliance badges all link to `https://trust.giga.ai/`
    and render live's 48px badge **images** (`img` field on `complianceBadges`,
    hotlinked via `asset()`); the text-circle fallback (auto-shrinking for codes
    longer than 4 chars) kicks in when `img` is absent — keep it for rebrands.
  - Link columns are 1-col below 810, then `min-[810px]:grid-cols-3` with `gap-12`;
    the logo/columns split also flips at 810 (was `md:`).
  - New dark page? Add its route to `DARK_ROUTES`.

---

## 8. Page anatomy recipes

**Product page** (copy agent-canvas or insights):
`PageHero` (accent, bg dunes photo, minis, media) → dark wrapper `data-nav-theme="dark"
bg-night pb-10` → `SectionHead` + FeatureCard pair (×2) → `Timeline` or Ticker section →
`<CtaBlock variant="dark" />`. Add route to Footer `DARK_ROUTES`. Set `metadata`
via `pageMeta` (title pattern `"Page Name — Giga"`, ground rule 8) and add the
route to `app/sitemap.ts`.

**Marketing/light page** (careers, contact): white sections, `text-night`, eyebrow
`text-ash`, h1 `clamp(2.6rem,5vw,4.4rem)`, ends with light `CtaBlock` (careers overrides
its title/eyebrow to "Join our team").

**Blog article**: `Article` shell + article kit; minimal footer happens automatically
under `/news/...`; ends with `CtaBlock` using the long homepage copy string.
News index card data lives at the top of `app/news/page.tsx`.

**Case study**: follow `app/doordash/page.tsx` (TOC, summary box, share row, pull
quotes, footnote asterisk, light CtaBlock with long copy).

---

## 9. Build & preview workflow

- `npx tsc --noEmit` for fast validation; `npx next build` emits the static site to
  `out/` (config: `output: "export"` in `next.config.ts`).
- `node scripts/verify.mjs` — run after every build: checks sources for NUL-byte sync
  corruption, greps shared components for hardcoded brand strings/colors/stale widths,
  and smoke-checks every route's HTML in `out/` (present, complete, expected content).
  `--src-only` skips the export checks (useful before building). All brand-coupled
  expectations live in the `BRAND` block at the top of the script — update it whenever
  routes **or copy** change.
- `node scripts/download-assets.mjs [--fonts|--dry-run]` — mirrors every
  hotlinked asset into `public/` (scans the out/ export + globals.css, so build
  first; run on a machine with open network access). Then set `SELF_HOST = true`
  in lib/assets.ts and rebuild. `--fonts` also rewrites the @font-face URL
  prefix in globals.css to `/fonts/` (reversible — filenames are preserved).
- `node scripts/new-variant.mjs <dest> [--config brand.json]` — stamps a new
  brand variant: copy + the mechanical §11 steps + verify. Config shape:
  `brand.config.example.json`. Default dest convention: `variants/<name>` (gitignored).
- `node scripts/screenshots.mjs` — renders `out/` in headless Chrome and saves
  a route×width screenshot grid to `shots/` (gitignored) for visual review:
  375/810/1440/1920 by default. Zero npm deps (raw DevTools protocol over
  Node's built-in WebSocket); finds a browser via `--exe`/`$SHOTS_BROWSER`,
  the playwright cache, or OS install paths. `--tile 1600` for viewport tiles
  (easier to eyeball than one 12000px-tall PNG); `--stub-remote` where the
  asset CDN is unreachable (Cowork sandbox) — grey-stubs hotlinked images and
  drops hotlinked fonts so layout stays testable; emulates
  prefers-reduced-motion so entrances/marquees don't smear captures.
  Run it after every visually risky change and *look at the output*.
- **Version control:** `.git` cannot live in the synced folder (gotcha 7). Use
  `scripts/repo.sh` — `init` restores from `./giga.bundle` when present (else
  starts empty), `git <…>` is a passthrough with worktree = project folder,
  `save` persists all refs to `./giga.bundle` (run it after every commit or the
  history dies with the sandbox). On a normal machine, plain git works:
  `git clone giga.bundle <dir>` or run git directly in the folder.
- `preview/` is a file://-viewable copy of `out/`: same files with `"/_next` rewritten
  to `"./_next` in root HTML and `"../_next` in one-level-deep HTML. Route links stay
  absolute. Regenerate it after every build. Prefer HTTP serving (`npx serve out`) —
  file:// causes a prefetch error storm that delays hydration ~30s.
- Verbatim live-page fetches (ground truth) lived in the session outputs folder —
  ephemeral; re-fetch from giga.ai when needed. Live site can't be fetched with plain
  HTTP tools from the sandbox (hangs) — use browser tooling.

### Cowork environment gotchas (hard-won, 2026-06-11)

1. **Size-changing edits corrupt in the sandbox**: host→sandbox sync keeps the old byte
   length (grown files arrive truncated, shrunk files NUL-padded). Fix: write the full
   file to `Foo.new.tsx` (new files sync intact), then `mv` over the original in the
   sandbox shell. Applies to *every* file the sandbox reads — including SKILL.md and
   scripts/ — not just sources.
2. **`npm install` inside the mounted folder fails** (ENOTEMPTY renames). Build from a
   copy under `/tmp` with its own node_modules. Hard-linking node_modules (`cp -al`)
   is *not permitted* in the sandbox; a symlink (`ln -s /tmp/giga/node_modules nm`)
   works fine for both `tsc` and `next build`. If installing fresh, stage the batches
   (react → typescript/tailwind → next) under the 45s cap.
3. **Run builds/typechecks in the foreground with `timeout`, not nohup+poll.** Each
   bash call runs in its own PID namespace: `ps`/`pgrep` cannot see other calls'
   processes, pollers match their own command line (even with the `[t]sc` bracket
   trick — the pattern appears escaped in the wrapper's cmdline), and an empty nohup
   log is indistinguishable from a killed process. Both fit the cap on this project:
   `timeout 41 npx tsc --noEmit; echo EXIT=$?` (~35s) and
   `timeout 43 npx next build` (~40s with warm node_modules).
4. **`next build`'s type-check phase can hang** in the sandbox. Patch the /tmp copy's
   next.config.ts with `typescript:{ignoreBuildErrors:true},
   eslint:{ignoreDuringBuilds:true}` and run `tsc --noEmit` separately — never commit
   that patch to the real `next.config.ts`.
5. **Deleting files on the mount needs user permission**; overwrite with
   `cp -r src/. dest/` instead. Old hashed `_next/` chunks accumulate harmlessly.
6. **`.git` cannot live on the mount.** git's lockfile commits (write
   `config.lock`/ref lock, then rename while an mmap of the old file is held)
   arrive as NUL bytes, and `unlink()` returns EPERM — reproducible on a bare
   `git init`, not fixable with `core.fsync=all` (traced 2026-06-11). Keep the
   repo on sandbox disk and persist it through a bundle: `scripts/repo.sh
   init|git|save`. Native git on the host's copy of the folder works normally.
7. **`pkill -f` is a footgun**: the pattern matches your own bash -c wrapper. String
   concatenation only helps if the literal pattern appears *nowhere else* in the same
   command — `pkill -f "$pat"` in a command that later types `npx tsc --noEmit`
   literally will still self-match and exit 143. Prefer foreground `timeout` (gotcha 3)
   so there's nothing to kill.

---

## 10. Fidelity checklist for any change

- [ ] Copy added to `lib/content.ts` (or page-local data block), not hard-coded in shared components
- [ ] Section has `data-nav-theme`; first section `pt-40`
- [ ] Container `max-w-[1600px] px-5 min-[810px]:px-11 min-[1680px]:px-5`; splits at `min-[810px]` (nav alone uses `max-w-[2000px]`)
- [ ] Serif via `.h-serif` + clamp + `max-w-[Nch]`, never bold
- [ ] Eyebrow above the heading, correct dot color for the page accent
- [ ] Muted text `text-fog` (dark) / `text-ash` (light); borders white/10 / black/10
- [ ] `rounded-2xl` outer, `rounded-xl` inset media, `Reveal` with staggered delays
- [ ] Asset URLs via the `img()`/`asset()`/`remote()` helpers (lib/assets.ts), with the eslint-disable comment for `<img>`
- [ ] Footer variant still correct for the route; metadata via `pageMeta` (title `"… — Giga"`, correct `path`); new routes added to `app/sitemap.ts`
- [ ] `tsc --noEmit` clean; rebuild `out/` and regenerate `preview/`
- [ ] Layout-affecting change? `node scripts/screenshots.mjs` and eyeball the grid

---

## 11. Adapting this replica to a new brand or use

The codebase is deliberately re-skinnable: pages are thin compositions of the kit,
all chrome strings sit in one object, and all colors/fonts are tokens. A rebrand is
a content+token swap, not component surgery. **This guide was executed end-to-end on
2026-06-11 against a throwaway copy (fictional brand, new tokens, system fonts,
swapped logo): the re-skin built clean with zero brand leaks in shared chrome.**
Concretely (and note `scripts/new-variant.mjs --config brand.json` automates
the mechanical parts of steps 1, 3, 5, 6, 7 and 9 from a JSON config — see
`brand.config.example.json`; the list below remains the reference for what
changes and why):

1. **Brand chrome — `lib/content.ts` → `site`.** Name, **canonical origin
   (`url` — drives every canonical/og:url plus robots.txt and sitemap.xml)**,
   tagline, copyright, sign-in and demo CTAs (label+href), social URLs, trust
   URL, blog breadcrumb, **`verification` meta tokens (set `{}` — never ship
   the old brand's domain-verification)**, and the default closing-CTA copy
   all live here. Nav (including its home aria-label), Footer, Logo's wordmark,
   CtaBlock (including the giant fading wordmark), the article kit, and layout
   metadata read from it — change it once, it changes everywhere.
2. **Logo mark — `components/LogoMark.tsx`.** The single logo slot: a pure-SVG
   component with no layout logic. Replace the `<svg>` (keep the `className`
   pass-through, `aria-hidden`, and a square viewBox). No other file contains
   logo artwork; the wordmark text comes from `site.name`.
3. **Navigation & footer — `navMenus`, `footerCols`, `footerColsMinimal`,
   `complianceBadges`** in `lib/content.ts`. Pure data; add/remove items freely.
   Badge circles auto-shrink their text for codes longer than 4 characters.
4. **Page copy** — the `home` object in `lib/content.ts` plus page-local data blocks
   at the top of each `app/*/page.tsx` (careers values/benefits, news post lists,
   doordash stats/TOC, the contact `form` block in `ContactForm.tsx`). No copy hides
   inside `components/` (`scripts/verify.mjs` enforces this). Each page also sets its
   own `pageMeta` title/description with the brand name — sweep them with
   `grep -rn '— Giga\|- Giga' app/` — and the news pages pass live-CMS og `image`
   URLs that a rebrand must replace or drop (falls back to `/og/og-default.png`;
   ship your own card at that path). Article lastmod dates live in `app/sitemap.ts`.
5. **Colors — `app/globals.css` `@theme`.** Swap `night/night-2` (backgrounds),
   `ember` (accent dot — drives eyebrows, pulses, article rules via
   `var(--color-ember)`), `sage`, `fog/ash` (muted text). Components reference
   tokens, not hexes. Per-page accents are passed as props (`accents` map +
   `accent`/`tint` props), so product-line colors are data too. Remaining
   content-coupled colors live in page files (FeatureCard tints, gradientBar,
   spotlight red) and move with their copy.
6. **Fonts — `@font-face` + `@theme` in globals.css.** Delete or replace the ~15
   hotlinked `@font-face` blocks *and* the five `--font-*` stacks; every component
   uses the font vars (`.h-serif`, `font-display`, `font-mono`, `font-article`).
   System/Google stacks work — nothing else references font families.
7. **Assets — know the difference between plumbing and links.** All asset
   plumbing lives in `lib/assets.ts` (`ASSET_BASE`, `SELF_HOST`, the
   `img()`/`asset()`/`remote()` helpers — re-exported through `lib/content.ts`);
   external **link** URLs (sign-in console, trust center, social, the external
   Omnichannel/news routes, blog category) are data handled in steps 1 and 3.
   For a non-replica use: `node scripts/download-assets.mjs --fonts` (outside
   the sandbox), flip `SELF_HOST = true`, then replace the mirrored files in
   `public/` with your own art at the same paths. Note the build never
   validates asset URLs — broken ones only show at runtime.
8. **Routes** — copy the nearest page recipe (§8): product page = PageHero +
   FeatureCards + Timeline + dark CtaBlock; marketing page = light sections +
   light CtaBlock; article = `Article` kit. Add dark routes to Footer's
   `DARK_ROUTES`. First section `pt-40`, every section `data-nav-theme`.
9. **Verify — `npx tsc --noEmit`, build, then `node scripts/verify.mjs`.** Update the
   `BRAND` block at the top of verify.mjs (route markers, homepage invariants,
   banned-in-components regexes) whenever routes **or copy** change. After a rebrand,
   *keep* the old brand's URLs/name in `bannedInComponents` — they now guard against
   the old brand leaking back into shared components. A marker failure after a
   rebrand usually means page-local copy (step 4) wasn't rewritten — that's the
   check working, not a false alarm.

What is *not* yet parameterized (acceptable residue): the round-circle *style* of the
compliance badges (the 46px-circle layout itself, though its text now adapts to code
length), the inert-form behavior of `ContactForm` (its copy is data; its non-submission
is by design, ground rule 7), and per-page `metadata` titles (page copy — sweep by
grep, step 4).

---

## 12. Parity-round additions (2026-06-12) — read before touching animations

Everything below was measured from the live DOM (computed styles / getAnimations / element geometry), not eyeballed. When extending pages, reuse these primitives instead of re-deriving.

### Components added or changed
- **`SectionFade`** (`components/primitives/SectionFade.tsx`) — THE way to melt section boundaries. Transparent → black(strength) at `peak`% → transparent band (default 560px) that straddles the joint (extends 25% above its section). Place as first child of a `relative isolate` section. NEVER use a one-sided translucent overlay: an overlay that starts at non-zero opacity draws a visible line at its edge.
- **`ProductPanel`** — 8s per step (`STEP_MS`). Advancement is timer-driven with pause-aware remaining-time carry; the 1px progress bar (top edge of active step) uses the same `inView && !paused` gate via `animationPlayState`, so bar and step can't drift. Do not reintroduce `setInterval` + separate CSS animation. Note: IntersectionObservers AND timers fully suspend in background tabs — test motion with the tab focused.
- **`PromoCard`** — click expands in place to an inline YouTube iframe (no modal, no navigation), dismissible in both states. YouTube id lives in `content.ts` (`hero.promo.youtubeId`).
- **`CtaBlock variant="dark"`** wordmark uses a mask fade (`black 41% → transparent`), not bg-clip.
- **`Eyebrow`** accepts `style` (FeatureCard labels are 12px vs the global 11px).
- **`Footer`** light variant has NO top hairline (the pre-footer video veil ends at solid white).

### Gradient/mask inventory (live values, replicated)
- Homepage has exactly 4 background gradients: hero bottom fade (`transparent → black/40 50% → black`), stats ease (`black 1% → night`, on the wrapper with an `isolate` + `-z-10` veil — negative z-index children vanish behind the parent bg unless the parent isolates), DoorDash scrim (`to top, #fe2c02 .95 → 0 at 50%`), CTA video veil (`white → white/72 45% → white`; both edges solid white so the video has no visible edges).
- Product pages: hero photo mask `black 54% → transparent 70%`; hero media figure mask `black 45% → transparent 80%` (PageHero `mediaDissolve`, off for voice); card image scrims `to top from-black/70`, bottom 40%.

### Hover system (extracted from live classes)
- Sibling dimming: container `group/<name>`, items `group-has-[a:hover]/<name>:opacity-25 hover:opacity-100!` + `transition-opacity duration-150`. Used in footer columns, nav dropdown (opacity-25, scrim `hover:bg-white/15`), news card grids (opacity-40).
- Buttons: bg shifts, not opacity — `pill-light → #e8e4dc`, `pill-dark → #2b2723`, ghost → `white/12` + border brighten.
- Rows: frosted hover `hover:bg-white/60 hover:backdrop-blur-[20px]` (light, careers jobs) / `hover:bg-white/[.05]` (dark, panel steps).
- Nav menus open on hover (120ms close grace), close on click/Escape/outside; glass pills behind both nav clusters (`bg-white/10 backdrop-blur-[20px]` dark / `bg-black/[.05]` light).

### Typography (live computed @1920 — keep these exact)
| Element | Spec |
|---|---|
| hero h1 | 88px serif 300, lh 1.2, ls −0.03em |
| section h2 | 44–48px serif 300, ls −0.02em (`.h-serif` base: −0.02em / 1.25) |
| panel title | 30px sans 400, lh 1.33 |
| card title | 30px sans 300, lh 1.25; card label 12px mono; card body 14px/300 |
| body/lead/step | 16px / lh 1.5 (steps 500) |
| minis + timeline items | 14px/400 title AND desc — differentiate by color (white vs fog), not weight |
| stats | label 11px mono; figure 44px interText 400 (`.num-display`), STATIC (no counters on live; only DoorDash 88% animates) |
| stat cells | `w-[200px] pl-[14px] border-l` |
