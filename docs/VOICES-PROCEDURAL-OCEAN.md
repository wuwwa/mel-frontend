# Procedural (video-free) ethereal ocean — design study (GRADUATED)

**Status: GRADUATED 2026-07-03.** The study won, bigger than planned: the shader was re-graded
into a dusk palette and promoted to the HOMEPAGE HERO (`components/home/HeroOcean.tsx`), and the
`/voices` + `/voices-lab` routes were retired outright (the page duplicated the homepage orb;
WhaleAmbient and its YouTube embed went with it, all recoverable from git). Everything below is
the historical record of the study; the shader/renderer/preview-harness notes still apply to the
hero incarnation (`lib/ocean-shader.ts`, `lib/ocean-paint.ts`, `scripts/ocean-preview.mjs`).

**Built so far:** `lib/ocean-shader.ts` (GLSL, single source) · `lib/ocean-paint.ts` (WebGL renderer)
· `components/home/AmbientOceanGL.tsx` (deferred/skip/pause/loss lifecycle + soft SVG whale + CSS bed)
· `app/voices-lab/page.tsx` (preview route, noindex) · CSS in `globals.css`.

**SELF-PREVIEW LOOP (how to iterate the shader without a browser dependency):**
`node scripts/ocean-preview.mjs [t] [name]` renders ONE deterministic frame of `lib/ocean-shader.ts`
to a static page and screenshots it over the Chrome DevTools Protocol (headless `--screenshot` HANGS
in this sandbox; CDP does not). `OCEAN_RAW=1` = bare shader; default = composited under the real
grade + a dark orb placeholder. PNG → scratchpad. GOTCHAS LEARNED: (1) software-WebGL (swiftshader,
headless) won't rasterize an attribute-LESS `gl_VertexID` draw — the harness uses a buffer triangle;
production uses `gl_VertexID` like the orb (works on real GPUs). (2) `pow(negative, n)` → NaN → black;
clamp bases. (3) keep the two shader `export const`s at column 0 (the harness extracts them with a
^-anchored regex). The lab route's ocean only renders on a REAL GPU (swiftshader can't do the
orb's/ocean's attribute-less draw), so tune the shader via the harness, eyeball the page on real HW.

## The feel to match
The graded backdrop reads as **"moving light in deep water"** — leaning god-ray shafts, caustic
shimmer, a depth-fog gradient, slow drift, drifting marine "snow", and the slow drift of large
**whale-like shadows**. The four CSS overlays that finish the grade — `.voices-grade` (multiply
duotone), `.voices-scrim`, `.voices-vignette`, `.voices-dither` — plus the orb well + warm halo are
**technique-agnostic and stay byte-for-byte**. Only the "frame" layer (poster `<img>` + iframe)
gets replaced.

## Decision: Approach D
A **WebGL2 single-pass fragment shader for the LIGHT** + **whales as a separate compositor-thread
inline-SVG layer** (never in the shader).

| Approach | Feel | Perf (beside orb) | Effort | Verdict |
|---|---|---|---|---|
| **D — shader light + SVG whales** | 9.5 | 6.5 | L | **Winner** |
| A — shader light + in-shader whale | 9 | 6.5 | L | D minus the whale fix |
| B — Canvas2D pre-baked sprites | 7.5 | 8 | L | Fallback if a 2nd WebGL context is vetoed |
| C — pure CSS/SVG, no JS loop | 6 | 9.5 | M | **The mobile/reduced-motion bed + ship-first stopgap** |

**Why D:** only a fragment shader reproduces *moving light honestly* (god-rays + caustics that lean
and shimmer frame to frame); B/C can only scroll/cross-fade frozen light and are convincing solely
because the grade hides it — they're the floor, not the target. Cost is a 2nd live GPU pass, but
it's hard-bounded and **only ever runs on a wide desktop tab** (mobile/save-data/low-mem/reduced-
motion are skipped to a CSS bed — exactly today's posture). It's **fully owned and lighter than the
~1MB iframe** (~3–4KB shader + glue, 1–2 SVG paths, zero network), seamless by construction.

## Whale verdict — keep, but as SVG not shader
The production grade already crushes the real whales to **drifting dark masses** (brightness .5 +
blur 2.5px + multiply grade), so the feel needs *a soft shadow, not anatomy*. A wrong procedural/SDF
whale is uncanny-prone and taxes every fragment. Render **1–2 owned humpback silhouettes**, fill
`#061015`, opacity ~.05–.085, `filter: blur(12–20px)`, on transform-only `@keyframes` parallax
drift, at **z-index:1 under the multiply grade** so they tint identically. Behind a `showWhales`
flag (default on, desktop). `display:none` <810px; `animation:none` under reduced-motion. The
spell stands without them, so the flag is the safety valve.

## Architecture (future build)
- **CREATE `lib/ocean-paint.ts`** — sibling of `orb-paint.ts`. Reuse the full-screen-triangle `VERT`,
  `compileShader`, and the `snoise`/`hash12` GLSL. Preferred: make those `export`s in `orb-paint.ts`
  and factor the noise into an exported `NOISE_GLSL` const (one source of truth) — **pure additive
  exports that leave the orb's FRAG output byte-identical**. `buildGL` can't be reused (hardwires the
  orb FRAG) → add `buildOceanGL`/`deleteOceanGL` following the same shape.
- **CREATE `components/home/AmbientOceanGL.tsx`** — a 1:1 lifecycle clone of `WhaleAmbient`'s
  gate/defer/pause/context-loss state machine; renders the canvas + the SVG whale layer + the four
  existing overlays.
- **MODIFY** `components/home/index.ts` (export), `app/globals.css` (append canvas/whale/bed rules;
  overlays unchanged), `app/voices/page.tsx` (one-line swap `<WhaleAmbient/>`→`<AmbientOceanGL/>`,
  and drop the 4 preconnect/dns-prefetch hints once committed). **MoodPlayer untouched.**

### The shader (ocean-paint FRAG, `#version 300 es`, uv = `gl_FragCoord.xy/u_res`, y-up: 1=surface)
Uniforms: `u_res`, `u_time`, `u_aspect`, `u_fade` (+ stubbed `u_whale`, default 0). One pass:
1. vertical **depth-fog** gradient deep→mid→lit + a surface ceiling glow.
2. **god-rays**: `sx = uv.x + (1.-uv.y)*0.18` (shafts lean as they sink); two scrolling `snoise`
   bands, `pow4` to crisp; weighted to the top.
3. **caustics**: product of two ridged `snoise` layers, `pow3` → filament lacework, top-weighted.
4. **drift-fog**: one slow low-freq `snoise` breathing the whole volume so it never loops/snaps.
5. **marine snow**: 3 parallax depths of cell-hash motes that sink + sway.
6. seat the deep + per-pixel **dither** (the orb-paint trick).
Output a moderately bright, slightly-oversaturated cool ocean **on purpose** — the multiply grade +
scrim + vignette finish it (same contract the iframe has at `brightness(.5)` before the overlays).

### Coexistence (the load-bearing constraint)
- Own canvas, `getContext('webgl2', {...GL_OPTS, alpha:false})`, `powerPreference:'high-performance'`
  (same discrete GPU as the orb → no cross-adapter blit). One program, one empty VAO, **no textures/FBO**.
- Internal buffer = `clientW*0.7 × clientH*0.7`, capped 1280 long-edge, **DPR ignored** (orb
  supersamples; ocean does the opposite — blur+grade hide the upscale). **30fps throttle** via a
  timestamp accumulator. Per frame: viewport + useProgram + ~5 uniforms + one `drawArrays(TRIANGLES,0,3)`.
- **Gate (skip → CSS bed, never create the canvas):** `reduced || !wide(≥810) || lite || !hasWebGL2`.
- **Defer:** IntersectionObserver in-view → `requestIdleCallback(start,{timeout:1500})` (after the orb's warmup).
- **Pause:** offscreen IO + `visibilitychange` → `cancelAnimationFrame`. Context-loss → reveal CSS bed → rebuild on restore.
- **Reduced-motion Tier 1 (capable desktop):** draw exactly one frame at `t≈8.0`, never start rAF (owned motionless still). **Tier 2 (mobile/constrained):** no canvas, pure CSS bed.

### Perf budget
One draw call, ~5 uniforms, no textures. ~300–400 ALU/px. 1440×900 @ 0.7× ≈ 0.63 Mpx @ 30fps.
Dev 4070: <~0.7ms/frame. Iris-Xe-class (worst non-skipped): **est. ~2–3ms/frame — MEASURE beside the
orb on a mid laptop iGPU before shipping** (load-bearing gate; if it bites: internal scale 0.5,
fewer god-ray/snow iterations). VRAM ~2.5MB. Payload ~3–4KB + <10KB SVG, vs ~1MB iframe + poster.

## Risks
- **2nd live GPU context** beside the supersampled orb — bounded + desktop-only, but the ~2–3ms iGPU
  figure is an estimate; **measure**.
- **Art direction**, not tech: wrong shader constants read as "busy noise" or "a video" — tune **in
  situ** under the real grade + beside the orb (this is the bulk of the quality work).
- The `orb-paint.ts` export refactor must leave the orb visually **byte-identical** — verify.
- Whales become "stickers" if too opaque/sharp — keep blurred + low-opacity + flag-gated.
- 4K overdraw / canvas upscale — confirm it still reads as deep water, not upscaled noise.
- Two-tier fallback must be airtight so constrained devices never create the canvas (orb stays sole context).

## Phasing (overall ~L, ~1–2 focused days)
- **Phase 0 (S, ~2–3h):** ship Approach C's CSS/SVG bed as the skip/mobile/reduced-motion fallback —
  also the permanent fallback the GL path degrades to, so it's never wasted, and it's something to
  weigh against the live embed immediately with zero GPU risk.
- **Phase 1 (M–L):** export `compileShader`/`VERT`/`NOISE_GLSL` (verify orb unchanged); build
  `ocean-paint.ts` + `AmbientOceanGL.tsx`; get the single-pass shader drawing at 0.7×/30fps. A/B via
  the one-line swap.
- **Phase 2 (M, iterative):** tune the shader constants in situ under the grade beside the orb.
- **Phase 3 (S):** author the SVG whales + drift keyframes; `showWhales` flag; **measure iGPU frame
  time** beside the orb; confirm reduced-motion still + no-canvas mobile path; drop the resource hints.

Each phase is independently shippable; the live `WhaleAmbient` stays untouched throughout (swap is
one line), so this can be A/B'd against production at any point.
