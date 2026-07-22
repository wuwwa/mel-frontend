"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type KeyboardEvent as RKeyboardEvent } from "react";

import { home } from "@/lib/content";
import { Reveal } from "@/components/primitives";
import { registerAudio } from "@/lib/audio-bus";
import {
  type Triple, type PaintEngine, GL_OPTS, orbPaint,
  genPalette, rgb01, mixHex, mixTriple, idleDrift, hueOrder,
} from "@/lib/orb-paint";

type Mood = (typeof home.voice.moods)[number];
type LfPage = (typeof home.voice.longform.pages)[number];

/**
 * The centerpiece: one cloned voice, eight sides of her. The orb stays ONE circle —
 * where you REACH on it maps to which side answers (up = lit-up, down = quiet; left =
 * held, right = leans in — from each side's arousal + lean, nothing is drawn). Hover or
 * aim leans the colour toward that side BEFORE you commit; a press plays her clip, her
 * line surfaces as the caption, and her name signs in beneath it. She greets in text on
 * load ("she speaks first") and voices it from her center. Audio is local, on-device.
 *
 * VISUAL — a CLEAN SOLID DISC (no card, no halo; it floats on the page) whose interior
 * is a smooth, vibrant flowing GRADIENT-SILK / liquid-aurora field, echoing the site's
 * footer-ambient video. The silhouette is a perfect circle cut IN THE SHADER (fwidth
 * smoothstep on distance-from-center, alpha 0 outside) so it stays crisp at any DPR.
 * The interior is a MESH GRADIENT: a few drifting colour anchors (from a palette derived
 * from the active mood accent — anchor + light tint + deep shade + a complementary
 * contrast zone) blended with smooth gaussian weights → big soft flowing colour zones,
 * with NO marbled veins / grain (the earlier domain-warp "Jupiter" look). A gentle
 * low-freq domain warp gives the zones an organic liquid wobble; one soft moving sheen
 * bloom is the satin light catch; a per-pixel hash dither kills banding on the near-black
 * page bg (#0f0d0d, which the disc base matches for a seamless feathered rim). Voice level
 * surges brightness + sheen + drift speed; mood arousal sets the resting flow; idle breathes
 * gently and drifts through her accents. Raw WebGL2 (inline GLSL), supersampled (DPR floored
 * 1.6, capped 2.5). Honors prefers-reduced-motion, pauses offscreen, handles WebGL context
 * loss, and degrades to a 2D-canvas disc when WebGL2 is absent.
 * (The previous watercolor-disc design is shelved in _backlog/MoodPlayer.watercolor-disc.tsx.)
 */

// The paint engine (shader, palette, helpers) lives in lib/orb-paint.ts.
// MoodPlayer renders one full-canvas disc with the neutral DEFAULT_DESIGN
// (handled inside renderGL), so its output is unchanged by the extraction.

// Lightest source the browser can play, chosen once on the client: Opus (≈10–16× smaller
// than our PCM WAV masters) → AAC/m4a (Safari) → the WAV itself. Transcoded variants are
// produced by scripts/transcode-audio.mjs; a missing variant falls back to the WAV via the
// <audio> onError handler, so the rollout is safe even before every clip is transcoded.
function pickAudioExt(): "opus" | "m4a" | "wav" {
  if (typeof document === "undefined") return "wav";
  const a = document.createElement("audio");
  if (a.canPlayType('audio/ogg; codecs="opus"')) return "opus";
  if (a.canPlayType('audio/mp4; codecs="mp4a.40.2"')) return "m4a";
  return "wav";
}
const resolveSrc = (src: string, ext: string) =>
  ext === "wav" ? src : src.replace(/\.wav$/i, "." + ext);

// The disc renders through the PaintEngine SOCKET (orb-paint's contract), so its
// material is swappable without touching any behavior. One alternate exists,
// shelved: the 2026-07-12 galaxy trial (lib/galaxy-paint.ts — restore notes in
// its header re-add the import, a `paint` prop, and the 02 section on the page).
export function MoodPlayer() {
  const engine: PaintEngine = orbPaint;
  const v = home.voice;
  const moods = v.moods as Mood[];
  const warm = moods.find((m) => m.key === "warm") ?? moods[0]; // her home register (greeting/center)

  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqRef = useRef<Uint8Array<ArrayBuffer> | null>(null); // reused FFT buffer (no per-frame churn)
  const rafRef = useRef<number>(0);
  const lastPaintRef = useRef<number>(0); // last RENDERED frame ts — the paint-rate cap
  // Adaptive quality for weak GPUs. Tier 0 = full supersample; each step roughly halves
  // the shader's pixel count (see the dpr floors/caps in draw). Degrade when painted
  // frames persistently miss their budget; RECOVER on sustained clean windows (added
  // 2026-07-12, user: "the innards feel pixelated" — this machine shares its GPU with
  // the TTS engine, so a transient generation burst used to degrade the orb PERMANENTLY:
  // no upgrade path existed and the low tier persisted for the whole session). Recovery
  // is hysteretic so it can't visibly oscillate: a tier comes back only after `4 <<
  // attempts` consecutive all-clean 48-frame windows (≈6s at idle, doubling after every
  // re-degrade, capped at ~2min), and any slow window resets the streak. The settled
  // tier still persists per session tab.
  const tierRef = useRef<number>(0);
  const slowRef = useRef<{ slow: number; total: number }>({ slow: 0, total: 0 });
  const recovRef = useRef<{ attempts: number; clean: number }>({ attempts: 0, clean: 0 });
  const phaseRef = useRef<number>(0);    // slow ambient clock (idle colour drift + breathing)
  const flowRef = useRef<number>(0);     // speed-integrated watercolor flow clock (shader u_time)
  const lastTsRef = useRef<number>(0);   // last rAF timestamp → frame-rate-independent motion
  const levelRef = useRef<number>(0);    // smoothed overall loudness (0..1)
  const energyRef = useRef<number>(0.5); // smoothed mood arousal (calm 0 … lit-up 1)
  const colorRef = useRef<Triple | null>(null); // eased display accent (0..1 rgb) → palette anchor
  const glowEnvRef = useRef<number>(0);  // slow voice "glow" envelope — the inner lantern's swell
  const playEnvRef = useRef<number>(0);  // eased talking-onset envelope (0 idle → 1 speaking, ~270ms)
  // The mood accents the idle orb drifts through (stable across renders → no
  // per-frame array churn in draw()). Real moods only; order = display order.
  // Hue-ordered (2026-07-12 colour-flow pass): the idle walk goes AROUND the
  // wheel in short arcs instead of hopping across it in display order.
  const idleAccentsRef = useRef<string[]>(hueOrder(moods.map((m) => m.accent)));
  const inViewRef = useRef<boolean>(true);   // pause the RAF loop when offscreen
  const reducedRef = useRef<boolean>(false); // honor prefers-reduced-motion
  const playingRef = useRef<boolean>(false); // current playback state for the loop
  const activeRef = useRef<number | null>(null); // active mood index, read by the loop

  // Reach state read by the loop (no re-render needed for the colour to respond).
  const centerRef = useRef<boolean>(false);       // her center/greeting is answering → settle warm
  const previewRef = useRef<number | null>(null); // hovered/aimed zone: side index, -2 center, null
  const focusedRef = useRef<number>(-1);          // keyboard reach focus (side index; -1 = center)
  const greetedRef = useRef<boolean>(false);      // greeting voiced once → her center reads pages after
  // Readings state (see the `reads` memo): which page the next center press
  // reads, which read is playing now (the page turn), and the settle-to-idle
  // colour-release timer armed when a line ends.
  const readIdxRef = useRef<number>(0);
  const readingRef = useRef<number | null>(null);
  const releaseTimerRef = useRef<number>(0);
  // (2026-07-04) One neutral line per mood: no alt repertoire, no Second Touch, no
  // "remembers your path" memory beats / completion sweep. The state those needed was
  // removed here — a press just plays the mood's single clip.
  const startRef = useRef<{ x: number; y: number } | null>(null); // pointer travel origin
  const warmRef = useRef<{ accent: string; arousal: number }>({ accent: warm.accent, arousal: warm.arousal });
  // Audio-independent press "strike": seeded to 1 the instant a press commits, then eased
  // out — so the orb blooms/lights the FRAME you touch it, regardless of fetch/play state
  // (the real voice glow takes over once audio actually starts). Decoupled from `playing`.
  const pressEnvRef = useRef<number>(0);
  // Afterglow: seeded to 1 the instant a line ENDS (onEnded), then eased out — so every
  // finished line closes on one soft luminance breath, a wordless "…there's more" after she
  // speaks. Kept below the voice glow, and reduced-motion suppressed.
  const afterglowRef = useRef<number>(0);
  const extRef = useRef<string>("wav");     // best playable audio format, chosen on mount
  const warmedRef = useRef<boolean>(false); // first-press repertoire warmed once (first in-view)
  // Warmed clips: original .wav src → blob: object URL with the bytes ALREADY in memory.
  // A press then plays with zero network and zero cache revalidation — the fix for
  // "her voice lags a beat behind the first press" (dev serves public/ without usable
  // cache headers, so a bare fetch() warm never reaches the media element).
  const blobUrlsRef = useRef<Map<string, string>>(new Map());
  const warmTimersRef = useRef<number[]>([]); // staggered warm shots — cleared on unmount
  const disposedRef = useRef(false);          // unmounted: late warm fetches revoke, not store
  const lastOrigRef = useRef<string | null>(null);       // original src behind the playing blob

  // Renderer handles. The loop reads these refs only (never the render closure), so
  // a self-scheduling RAF can never animate a stale mood/color.
  const glRef = useRef<object | null>(null); // engine-opaque GL state
  const glCtxRef = useRef<WebGL2RenderingContext | null>(null); // raw context, kept for restore
  const glLostRef = useRef<boolean>(false);
  const recoverRef = useRef<number>(0);   // context-loss watchdog interval id (0 = idle)
  const rebirthsRef = useRef<number>(0);  // fresh-canvas remounts used this visit (capped)
  // Loss handling callable from the DRAW LOOP: some evictions/GPU resets never fire
  // webglcontextlost, so the loop must be able to flag the loss itself (set by the
  // init effect; noop before mount/after cleanup).
  const markLostRef = useRef<() => void>(() => {});
  const ctx2dRef = useRef<CanvasRenderingContext2D | null>(null);
  const modeRef = useRef<"gl" | "2d" | "none" | null>(null);

  const [active, setActive] = useState<number | null>(null); // side answering (null = none/center)
  const [playing, setPlaying] = useState(false);
  const [caption, setCaption] = useState(v.reach.whisperIdle); // on load: her silent presence (whisperIdle "…"); her greeting overwrites it on the first press
  // Reading captions run ~250 chars (a whole page), far past the line-or-two the
  // slot was sized for — they render smaller so caption == audio HOLDS for pages
  // too (the section's law; regression caught by the user 2026-07-12: a reading
  // showed only its title while she spoke fifty words).
  const [captionIsPage, setCaptionIsPage] = useState(false);
  const [, setSignature] = useState("");            // kept wired (set on commit) though not shown
  const [announce, setAnnounce] = useState("");     // aria-live announcement text
  const [glLost, setGlLost] = useState(false);      // GL context lost → show the soft fallback orb (never blank-white)
  // A lost context is welded to its canvas FOREVER (getContext returns the same dead
  // object; WEBGL_lose_context is null once lost, so there is no restoreContext lever).
  // For a context that was BORN lost — created while the GPU was swamped, common on a
  // machine that also runs the TTS engine — the watchdog can never nudge it back. The
  // only exit is a brand-new canvas: bumping this key remounts it and re-inits.
  const [glEpoch, setGlEpoch] = useState(0);
  const rosterId = useId(); // two discs share the page now — the SR roster id must be per-instance

  // Sides we can actually play — a signature clip, not a coming-soon mood.
  const playable = moods.filter((m) => !m.coming && !!m.src);
  // Fixed reach-points on the disc, derived (never DRAWN) from arousal + lean:
  //   ny = up(lit) … down(quiet);  nx = left(held) … right(leans in); the poles sit at center.
  // The same reach always reaches the same side (deterministic — no moving targets).
  const POINTS = playable.map((m) => {
    const ny = Math.max(-0.82, Math.min(0.82, (m.arousal - 0.5) * 1.7));
    const nx = m.lean * 0.6 * (1 - 0.4 * Math.abs(ny));
    return { idx: moods.indexOf(m), key: m.key, nx, ny };
  });
  const r = v.reach;

  // ── The readings (2026-07-12, "just integrate it in"): the retired reading
  // section, folded into the orb. After she's greeted you, pressing her CENTER
  // reads you a page — house, peach, letter, then around again. Each page plays
  // in a different register (data: home.voice.longformBreath.reads) and the
  // reading sets `active` to that register's mood, so the paint drifts into the
  // page's colour exactly as if you'd reached for that side. A hushed page is
  // not turned — she picks it back up from the top next time; only a FINISHED
  // page turns (onEnded). Longform clips are wav-only masters, so their src
  // skips the opus/m4a rewrite.
  const reads = useMemo(() => {
    return home.voice.longformBreath.reads.flatMap(({ pageKey, takeKey }) => {
      const page = home.voice.longform.pages.find((p) => p.key === pageKey) as LfPage | undefined;
      if (!page) return [];
      const takes = page.takes as ReadonlyArray<LfPage["takes"][number]>;
      const take = takes.find((t) => t.key === takeKey) ?? takes[0];
      return [{
        title: page.title,
        src: take.src,
        moodIdx: moods.findIndex((m) => m.key === take.key),
        transcript: (take as { transcript?: string }).transcript ?? page.transcript,
      }];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lazily wire the analyser once, on first user gesture (autoplay policy safe).
  function ensureGraph() {
    if (ctxRef.current || !audioRef.current) return;
    type WindowWithWebkit = Window & { webkitAudioContext?: typeof AudioContext };
    const AC = window.AudioContext || (window as WindowWithWebkit).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const src = ctx.createMediaElementSource(audioRef.current);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.85;
    src.connect(analyser);
    analyser.connect(ctx.destination);
    ctxRef.current = ctx;
    analyserRef.current = analyser;
    freqRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
  }

  // Warm a clip all the way into memory: fetch → blob → object URL. A press then plays
  // from RAM — no network, no cache revalidation, no server in the loop — which is what
  // removes the "her voice starts a beat after the press" first-play lag. (~30–60 KB per
  // Opus clip, so a warmed repertoire is well under a megabyte.) A failed warm just
  // deletes the claim; the press falls back to the plain URL as before.
  // `raw` skips the opus/m4a rewrite (the longform pages are wav-only masters,
  // ~720 KB each — only the NEXT page is ever warmed, never the whole book).
  function warmClip(orig?: string, raw = false) {
    if (!orig || blobUrlsRef.current.has(orig)) return;
    blobUrlsRef.current.set(orig, ""); // claim now → concurrent warms dedupe
    fetch(raw ? orig : resolveSrc(orig, extRef.current))
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
      .then((b) => {
        const u = URL.createObjectURL(b);
        // a fetch resolving after unmount would store a URL the revoke sweep already missed
        if (disposedRef.current) { URL.revokeObjectURL(u); return; }
        blobUrlsRef.current.set(orig, u);
      })
      .catch(() => { blobUrlsRef.current.delete(orig); });
  }

  // Size the drawing buffer to the CSS box × adaptive-tier DPR. Extracted so it can run
  // OUTSIDE the RAF loop (on mount + on every resize), because the buffer must be correct
  // even before the first frame paints — otherwise the <canvas> sits at the HTML-default
  // 300×150 backing store stretched into the 240/340px box (a blurry, off-center disc)
  // until something happens to run draw(). Mirrors draw()'s own inline sizing (kept there
  // as the hot-loop's own guard); both use identical math so they never disagree.
  const syncSize = useCallback((): boolean => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w <= 0 || h <= 0) return false; // layout not settled yet
    const T = tierRef.current;
    // tier-0 raised 1.6–2.5 → 2–3 (2026-07-12, "innards feel pixelated"): on a
    // DPR-1 monitor the 340px orb now renders at 680²+, and the fine paper tooth
    // stops shimmering on CSS upscale. Weak GPUs still degrade a tier as before.
    const ssFloor = T === 0 ? 2 : T === 1 ? 1.15 : 1;
    const ssCap = T === 0 ? 3 : T === 1 ? 1.5 : 1.15;
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, ssFloor), ssCap);
    const W = Math.max(1, Math.round(w * dpr));
    const H = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    return true;
  }, []);

  // The voice-orb visualizer. A clean disc with a flowing watercolor interior.
  // Reads all live state from refs so the self-scheduling RAF never goes stale.
  const draw = useCallback((now: number) => {
    rafRef.current = 0;
    // Hard stop while offscreen — re-kicked by the IntersectionObserver.
    if (!inViewRef.current) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    // Renderer not chosen yet (init effect hasn't run) — wait a frame.
    const mode = modeRef.current;
    if (mode === null) { if (inViewRef.current) rafRef.current = requestAnimationFrame(draw); return; }
    if (mode === "none") return; // nothing to draw on, but never crash

    // PAINT CAP: rAF fires at monitor refresh (144/165Hz screens), but this slow silk
    // gains nothing above 60 — and the shader would burn 2–3× the GPU on a card that
    // also runs the TTS engine. While she's ANSWERING (voice, press, hover-lean) paint
    // at ~60; at plain idle rest the drift is so slow that ~30 is indistinguishable and
    // halves the standing GPU cost for every visitor. Skipping is cheap; all motion is
    // dt-integrated off the last PAINTED frame, so the pace never changes.
    const engaged = playingRef.current || previewRef.current !== null
      || pressEnvRef.current > 0.001 || playEnvRef.current > 0.001 || glowEnvRef.current > 0.001
      || afterglowRef.current > 0.001;
    const capMs = engaged ? 15.5 : 32;
    const since = now - lastPaintRef.current;
    if (since < capMs) {
      if (inViewRef.current) rafRef.current = requestAnimationFrame(draw);
      return;
    }
    // Adaptive degrade: a painted frame arriving a whole 60Hz-frame late (+14ms past the
    // cap) means the GPU/main thread genuinely can't hold this quality. 12 slow frames in
    // a 48-frame window → drop one tier (never mid-stall: >250ms gaps are tab switches /
    // parks, not load). Weak cards settle in a couple of seconds; strong ones never move.
    if (since < 250) {
      const s = slowRef.current;
      s.total++;
      if (since > capMs + 14) s.slow++;
      if (s.total >= 48) {
        const rc = recovRef.current;
        if (s.slow >= 12 && tierRef.current < 2) {
          tierRef.current++;
          // back off the next recovery probe: each re-degrade doubles the clean
          // streak required before we try climbing again (bounded oscillation)
          rc.attempts = Math.min(4, rc.attempts + 1);
          rc.clean = 0;
          try { sessionStorage.setItem("mel-orb-tier", String(tierRef.current)); } catch { /* private mode */ }
        } else if (s.slow === 0 && tierRef.current > 0) {
          // an all-clean window at a degraded tier → one step up once the streak
          // is earned (the buffer resizes on the next frame's W/H check)
          rc.clean++;
          if (rc.clean >= (4 << rc.attempts)) {
            rc.clean = 0;
            tierRef.current--;
            try { sessionStorage.setItem("mel-orb-tier", String(tierRef.current)); } catch { /* private mode */ }
          }
        } else {
          rc.clean = 0; // mixed window: not clean enough to count toward recovery
        }
        s.slow = 0; s.total = 0;
      }
    }
    lastPaintRef.current = now;

    // Time-delta, CLAMPED, so motion is frame-rate-independent (no stutter on frame
    // drops) and never JUMPS on the first frame after a restart. `dts` is "frames at
    // 60fps" so the per-frame constants below hold.
    const last = lastTsRef.current;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    lastTsRef.current = now;
    const dts = dt * 60;

    // Supersample for an extremely crisp disc rim + fine paper tooth: render at no
    // less than 2× CSS (so it stays HD even on non-retina monitors), DPR on retina,
    // capped at 3 to spare laptop GPUs. The adaptive tier lowers both bounds when the
    // GPU can't keep up — each step shrinks the buffer (680² → 391² → 340² at DPR 1);
    // the shader cuts the rim with fwidth, so it stays clean at 1× too.
    const T = tierRef.current;
    // tier-0 raised 1.6–2.5 → 2–3 (2026-07-12, "innards feel pixelated"): on a
    // DPR-1 monitor the 340px orb now renders at 680²+, and the fine paper tooth
    // stops shimmering on CSS upscale. Weak GPUs still degrade a tier as before.
    const ssFloor = T === 0 ? 2 : T === 1 ? 1.15 : 1;
    const ssCap = T === 0 ? 3 : T === 1 ? 1.5 : 1.15;
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, ssFloor), ssCap);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    // Before layout settles the canvas can report 0 size; wait for real dimensions
    // (a 0-size drawing buffer would make WebGL/gradients misbehave).
    if (w <= 0 || h <= 0) { if (inViewRef.current) rafRef.current = requestAnimationFrame(draw); return; }
    const W = Math.max(1, Math.round(w * dpr));
    const H = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }

    const playing = playingRef.current;
    const act = activeRef.current;
    const center = centerRef.current;
    const warmC = warmRef.current;
    const cur = act === null ? null : moods[act];

    // The active mood's ENERGY (calm 0 → lit-up 1) from its measured arousal —
    // integrated into the flow: energetic moods flow faster and splash more, calm
    // ones are slow and wide. Center settles to warm; idle is neutral 0.5. Eased.
    const targetE = cur ? cur.arousal : center ? warmC.arousal : 0.5;
    // Eased VERY gently (≈2.5s settle) so switching moods never visibly surges/slows the
    // flow — the paint's pace drifts to the new mood as a subtle fade, never a swirl.
    energyRef.current += (targetE - energyRef.current) * Math.min(1, 0.02 * dts);
    const energy = energyRef.current;

    // Live voice level (smoothed) — only while a clip is actually playing.
    const analyser = analyserRef.current;
    let target = 0;
    if (analyser && playing) {
      let buf = freqRef.current;
      if (!buf || buf.length !== analyser.frequencyBinCount) {
        buf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        freqRef.current = buf;
      }
      analyser.getByteFrequencyData(buf);
      let sum = 0;
      const used = Math.floor(buf.length * 0.55); // ignore the empty highs
      for (let i = 0; i < used; i++) sum += buf[i];
      target = Math.min(1, (sum / used / 255) * 2.4);
    }
    // Gentle, frame-rate-independent attack/release so the pigment swells and settles
    // smoothly instead of snapping to loud transients.
    const lv = levelRef.current;
    const k = Math.min(1, (target > lv ? 0.22 : 0.1) * dts);
    levelRef.current = lv + (target - lv) * k;
    const level = levelRef.current;

    // Voice → LIGHT, not speed. Two eased envelopes advanced UNCONDITIONALLY (so the
    // lamp settles even across reduced-motion and the play→stop boundary):
    //  • glow — a slow swell tracking loudness (≈208ms attack / ≈476ms release) with a
    //    gentle pow(0.8) knee so quiet speech still reads. This carries the voice.
    //  • playEnv — an eased ~270ms "strike" for the talking onset (the held "she's here"
    //    beat); also repurposes the u_playing uniform from a 0/1 bool to this float.
    {
      const ge = glowEnvRef.current;
      glowEnvRef.current = ge + (level - ge) * Math.min(1, (level > ge ? 0.08 : 0.035) * dts);
      const pe = playEnvRef.current;
      playEnvRef.current = pe + ((playing ? 1 : 0) - pe) * Math.min(1, 0.06 * dts);
      // press strike eases out (~380ms); seeded to 1 on commit, decoupled from playback.
      pressEnvRef.current += (0 - pressEnvRef.current) * Math.min(1, 0.07 * dts);
      // afterglow eases out (~1s tail); seeded to 1 when a line ends (onEnded), so the light
      // lingers a beat after she stops, then settles — a wordless "there's more".
      afterglowRef.current += (0 - afterglowRef.current) * Math.min(1, 0.05 * dts);
    }
    const glow = Math.pow(Math.min(1, glowEnvRef.current), 0.8);
    const playEnv = playEnvRef.current;
    // A press gives only a GENTLE brightness lift (via the glow channel) — NOT a flow speed-up
    // or lantern pop — so a voice change reads as a subtle fade, never a swirl/jolt. The
    // lantern blooms from the real talking envelope (playEnv) once audio starts. Reduced-motion safe.
    const strike = reducedRef.current ? 0 : pressEnvRef.current;
    // read-gate the afterglow like strike, so reduced-motion fully suppresses the breath
    // even when it was SEEDED before the OS toggle (or while the orb was parked offscreen).
    const ag = reducedRef.current ? 0 : afterglowRef.current;
    const glowV = Math.min(1, glow + strike * 0.3 + ag * 0.16);
    const playV = playEnv;

    // Two clocks. `phase` is a slow ambient clock (idle colour drift + breathing).
    // `flow` integrates SPEED — set by mood AROUSAL only, DECOUPLED from loudness, so a
    // loud word never accelerates the paint (the "too fast when talking" fix). Talking
    // adds only a near-invisible eased lift; she lights up, she doesn't speed up.
    // Advance the ambient clocks. Under reduced-motion + idle we keep a MUCH slower
    // drift (a gentle breath) rather than freezing outright — user 2026-07-03: the
    // circle should stay alive like ChatGPT's voice orb, but stay calm for motion-
    // sensitive users. `rm` scales the idle pace right down; full pace while playing.
    {
      const rm = reducedRef.current && !playing ? 0.16 : 1;
      const eSpeed = 0.7 + energy * 0.9;
      phaseRef.current += 0.010 * eSpeed * dts * rm;
      const flowSpeed = 0.5 + energy * 0.6 + playEnv * 0.06;
      flowRef.current += dt * flowSpeed * rm;
    }
    const flow = flowRef.current;

    // Playing → the active mood's accent. Idle → slowly drift through the mood accents
    // (a soft hint of the range). Colour eases so switches glide.
    let targetHex = cur ? cur.accent : center ? warmC.accent
      : idleDrift(idleAccentsRef.current, phaseRef.current);
    // PREVIEW lean: while hovering/aiming (not playing), bias the colour ~halfway toward
    // the previewed side so the paint turns toward your hand BEFORE you commit. No audio
    // on hover — that only happens on a real commit (autoplay + intent).
    const pv = previewRef.current;
    const previewing = pv !== null && !playing;
    if (previewing) {
      const pvHex = pv === -2 ? warmC.accent : moods[pv]?.accent ?? targetHex;
      targetHex = mixHex(targetHex, pvHex, 0.5);
    }
    const tgt: Triple = rgb01(targetHex) ?? [1, 1, 1];
    const cc = colorRef.current;
    if (reducedRef.current && !playing) {
      // Reduced motion: snap (no animated ease) so the lean / committed colour still shows.
      colorRef.current = [tgt[0], tgt[1], tgt[2]];
    } else if (!cc) {
      colorRef.current = [tgt[0], tgt[1], tgt[2]];
    } else {
      // A mood change is a SUBTLE FADE-IN: the committed recolor settles slowly (~2.5s) so
      // the new colour drifts in rather than swirling/snapping. The pre-commit hover lean
      // stays a touch quicker (it's just a soft preview bias toward your hand).
      const ck = Math.min(1, (previewing ? 0.09 : 0.022) * dts);
      // Ease in OKLab (2026-07-12 colour-flow pass): the per-channel sRGB step
      // walked the straight sRGB line to a far target, so a cross-wheel commit
      // (coral → soothing blue) sagged through grey mid-drift. The perceptual
      // step keeps the 2.5s settle inside live colour the whole way.
      colorRef.current = mixTriple(cc, tgt, ck);
    }
    const pal = genPalette(colorRef.current ?? tgt);

    // SILENT context loss: budget evictions / GPU resets don't always fire
    // webglcontextlost. Without this check the loop would skip rendering forever with
    // no fallback — the disc composites as a transparent hole over the night bg (the
    // "almost black screen" report). Flag it here so the soft orb + watchdog engage.
    if (mode === "gl" && !glLostRef.current && glCtxRef.current?.isContextLost()) {
      markLostRef.current();
    }

    if (mode === "gl" && glRef.current && !glLostRef.current) {
      engine.renderGL(glRef.current, W, H, flow, level, glowV, energy, playV, pal);
    } else if (mode === "2d" && ctx2dRef.current) {
      engine.render2D(ctx2dRef.current, W, H, flow, glowV, energy, playV, pal);
    }

    // Keep a LIVING idle whenever the orb is on screen (user 2026-07-03: the circle must
    // animate regardless, like ChatGPT's voice orb — a frozen disc reads as broken). This
    // used to stop rescheduling at reduced-motion + full idle, leaving a static disc; now
    // it always breathes. It stays gentle under prefers-reduced-motion because the idle
    // drift is slow and the paint cap drops to ~30fps at rest (a soft breath, not motion
    // sickness), and the IntersectionObserver still fully parks the loop offscreen.
    if (inViewRef.current) {
      rafRef.current = requestAnimationFrame(draw);
    }
  }, [moods, engine]);

  // (Re)start the loop if it isn't already running and we're visible.
  const kick = useCallback(() => {
    if (!rafRef.current && inViewRef.current) rafRef.current = requestAnimationFrame(draw);
  }, [draw]);

  // Initialise the renderer once (client-only). Acquire WebGL2 on the real canvas (with a
  // short retry while the GPU is busy); adopt the context even if it arrives lost so the
  // watchdog can revive it; only after the retries fail do we fall back to a 2D-canvas disc
  // (which permanently binds the canvas away from WebGL). No throwaway "probe" canvas — a
  // probe would only add to the context-budget pressure that gets contexts lost.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // A WebGL context can vanish at runtime — a GPU reset/TDR (not rare on Windows, more so
    // on a machine also driving a heavy local GPU workload) or eviction under the browser's
    // WebGL context budget. A lost canvas composites as a blank WHITE disc, so without recovery
    // the orb is "just white" until the next reload. Recovery can't lean on the
    // `webglcontextrestored` event alone: the browser does not fire it for budget evictions.
    // So on loss we (a) flag it (the JSX swaps in a soft fallback orb instead of the white),
    // and (b) run a watchdog that nudges the driver to restore and rebuilds the program the
    // instant the context is alive again.
    let disposed = false;
    let retryId = 0;
    // WEBGL_lose_context must be grabbed while the context is HEALTHY — getExtension()
    // returns null once the context is lost, so a watchdog that fetches it on demand can
    // never actually nudge a restore (the original watchdog had exactly that bug).
    let loseExt: WEBGL_lose_context | null = null;

    const rebuild = () => {
      const gl = glCtxRef.current;
      if (!gl || gl.isContextLost()) return;
      if (glRef.current) return;          // already rebuilt (restored event + watchdog can both fire)
      const st = engine.buildGL(gl);
      if (!st) return;
      glRef.current = st; glLostRef.current = false; lastTsRef.current = 0;
      rebirthsRef.current = 0;            // a live orb re-arms the fresh-canvas budget
      if (recoverRef.current) { clearInterval(recoverRef.current); recoverRef.current = 0; }
      setGlLost(false); kick();
    };
    const startWatchdog = () => {
      if (recoverRef.current) return;
      let deadTicks = 0; // consecutive ticks lost with NO restore lever in hand
      recoverRef.current = window.setInterval(() => {
        const gl = glCtxRef.current;
        if (!gl) return;
        if (gl.isContextLost()) {
          if (!loseExt) { try { loseExt = gl.getExtension("WEBGL_lose_context"); } catch { /* still lost */ } }
          if (loseExt) {
            deadTicks = 0;
            try { loseExt.restoreContext(); } catch { /* not all losses restore this way */ }
          } else if (++deadTicks >= 4 && rebirthsRef.current < 3) {
            // Born-lost dead end (see glEpoch): no extension, no event coming, and this
            // canvas can never yield a live context again. Remount it and start over.
            rebirthsRef.current += 1;
            clearInterval(recoverRef.current); recoverRef.current = 0;
            setGlEpoch((e) => e + 1);
          }
        } else rebuild();
      }, 800);
    };
    const markLost = () => {
      glLostRef.current = true; glRef.current = null; setGlLost(true);
      startWatchdog();
    };
    markLostRef.current = markLost; // lets the draw loop flag a SILENT loss (no event fired)
    const onLost = (e: Event) => {
      e.preventDefault();                 // signal that we want the context back
      markLost();
    };
    const onRestored = () => rebuild();

    // Adopt a context we managed to acquire — EVEN IF it is born lost or the program
    // fails to build (a context created while the GPU is mid-reset / over the browser's
    // context budget arrives dead; this machine also drives the TTS engine on the same
    // GPU, so that's not exotic). The old code only wired the loss listeners + watchdog
    // after a SUCCESSFUL first build, so a bad first mount had no recovery path at all —
    // the "orb is broken until a refresh" report. Now the watchdog runs from the start
    // and brings the orb up the moment the driver comes back.
    const adoptGL = (gl: WebGL2RenderingContext) => {
      glCtxRef.current = gl;
      modeRef.current = "gl";
      canvas.addEventListener("webglcontextlost", onLost, false);
      canvas.addEventListener("webglcontextrestored", onRestored, false);
      try { loseExt = gl.getExtension("WEBGL_lose_context"); } catch { /* born lost — watchdog retries */ }
      const st = gl.isContextLost() ? null : engine.buildGL(gl);
      // Success must CLEAR the fallback flag: a retried init (attempt 1+ shows the soft
      // orb) or a fresh-canvas rebirth arrives here with glLost=true, and without the
      // reset the amber fallback would sit on top of a perfectly healthy orb forever.
      if (st) { glRef.current = st; glLostRef.current = false; rebirthsRef.current = 0; setGlLost(false); }
      else { glLostRef.current = true; setGlLost(true); startWatchdog(); }
    };

    const fallback2D = () => {
      try {
        const c2 = canvas.getContext("2d");
        if (c2) { ctx2dRef.current = c2; modeRef.current = "2d"; setGlLost(false); }
        else modeRef.current = "none";
      } catch { modeRef.current = "none"; }
      // No live renderer at all → keep the soft fallback orb rather than a blank hole.
      if (modeRef.current === "none") setGlLost(true);
      kick();
    };

    // getContext("webgl2") returning NULL is usually transient pressure (context budget,
    // GPU busy). A null return does NOT bind the canvas, so retry briefly — the soft
    // fallback orb shows meanwhile — before committing to 2D, which burns the canvas
    // for WebGL for the rest of the visit.
    const tryInit = (attempt: number) => {
      if (disposed) return;
      let gl: WebGL2RenderingContext | null = null;
      try { gl = canvas.getContext("webgl2", GL_OPTS) as WebGL2RenderingContext | null; } catch { /* fall through */ }
      if (gl) { adoptGL(gl); kick(); return; }
      if (attempt < 2) {
        setGlLost(true); // show the soft orb while we wait for the GPU to come back
        retryId = window.setTimeout(() => tryInit(attempt + 1), attempt === 0 ? 800 : 2400);
      } else fallback2D();
    };
    tryInit(0);

    return () => {
      disposed = true;
      markLostRef.current = () => {};
      if (retryId) clearTimeout(retryId);
      canvas.removeEventListener("webglcontextlost", onLost, false);
      canvas.removeEventListener("webglcontextrestored", onRestored, false);
      if (recoverRef.current) { clearInterval(recoverRef.current); recoverRef.current = 0; }
      if (glRef.current) engine.deleteGL(glRef.current);
      glRef.current = null;
      // Release the PROGRAM/buffers (deleteGL above) but do NOT loseContext() here.
      // The context is bound to THIS <canvas> element, and cleanup can re-run against the
      // SAME element without a remount: React StrictMode (dev) does setup→cleanup→setup on
      // mount, and getContext("webgl2") returns the same object every time for one canvas.
      // Forcing the context lost in cleanup therefore killed the context the very next
      // setup reused — it adopted a dead context and sat on the amber fallback until the
      // watchdog rebirthed a fresh canvas ~3.2s later (the "orb almost doesn't load /
      // glitches on nav-back" report). We just drop our refs; the browser reclaims the
      // context when the detached canvas is GC'd on a real unmount. (≤2 GL contexts live
      // per page, so this never pressures the context budget.) A genuine born-lost context
      // on a swamped GPU is still handled on the SETUP side by the retry + watchdog.
      glCtxRef.current = null;
      modeRef.current = null;
    };
    // glEpoch: a bump remounts the canvas (key) and re-runs this whole effect against
    // the fresh element — the only escape from a born-lost context (see above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glEpoch]);

  // Keep the loop's flags current and re-kick on play/mood change.
  useEffect(() => {
    playingRef.current = playing;
    activeRef.current = active;
    kick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, active]);

  // Choose the lightest playable audio format once on the client (server stays "wav"),
  // and restore the session's settled orb-quality tier (a weak GPU probes once, not per page).
  useEffect(() => {
    extRef.current = pickAudioExt();
    try {
      const t = Number(sessionStorage.getItem("mel-orb-tier"));
      if (t === 1 || t === 2) tierRef.current = t;
    } catch { /* private mode */ }
  }, []);

  // Honor prefers-reduced-motion, live (so an OS toggle takes effect immediately).
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = mq.matches;
    const onChange = () => { reducedRef.current = mq.matches; lastTsRef.current = 0; kick(); };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pause/resume the render loop as the player scrolls in/out of view.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      inViewRef.current = e.isIntersecting;
      if (e.isIntersecting) {
        lastTsRef.current = 0; kick();
        // Warm the whole FIRST-PRESS repertoire the moment the orb is on screen. Her
        // greeting goes straight into the media ELEMENT (src + load(), so the decoder
        // pipeline is primed, not just the bytes — the first press anywhere is always
        // the greeting); every side's signature warms into a blob behind it, staggered
        // so nine tiny fetches never contend with the page's real loading.
        if (!warmedRef.current) {
          warmedRef.current = true;
          const a = audioRef.current;
          if (a && !a.src) { a.src = resolveSrc(r.greeting.src, extRef.current); a.load(); }
          const firstPress = [r.greeting.centerSrc, ...playable.map((m) => m.src)];
          firstPress.filter((s): s is string => !!s)
            .forEach((s, i) => warmTimersRef.current.push(window.setTimeout(() => warmClip(s), 250 * (i + 1))));
        }
      } else if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
    }, { threshold: 0.01 });
    io.observe(el);
    return () => io.disconnect();
    // glEpoch: a canvas rebirth swaps the node — the observer must re-bind to the NEW
    // element, or the old one's removal reports isIntersecting=false and parks the
    // loop forever (inViewRef would stick false, so kick() refuses to draw).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glEpoch]);

  // Self-healing net: the loop self-reschedules only while running, and kick() refuses to
  // start if rafRef is already armed — so any single dropped frame (a 0-size first layout, a
  // tab backgrounded mid-frame, a settled reduced-motion loop) can otherwise leave the orb
  // frozen with nothing to wake it. Re-kick (and reset the time delta) whenever the canvas is
  // resized from 0→N or changes box, the window resizes, or the tab is shown again.
  useEffect(() => {
    const canvas = canvasRef.current;
    // wake() also re-syncs the buffer: a 0→N first layout or a window/DPR change must
    // resize the drawing store even if the loop is currently parked (offscreen / settled).
    const wake = () => { syncSize(); lastTsRef.current = 0; kick(); };
    const onVisible = () => { if (document.visibilityState === "visible") wake(); };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(wake) : null;
    if (ro && canvas) ro.observe(canvas);
    syncSize(); // correct the backing store immediately on mount, before the first frame
    window.addEventListener("resize", wake);
    document.addEventListener("visibilitychange", onVisible);
    // BFCache restore (back/forward): effects don't re-run and not every browser fires
    // visibilitychange — pageshow is the one reliable "we're back" signal.
    window.addEventListener("pageshow", wake);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", wake);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", wake);
    };
    // glEpoch: re-bind the ResizeObserver to the reborn canvas node (see the IO effect).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glEpoch]);

  useEffect(() => {
    const a = audioRef.current;
    const unregister = a ? registerAudio(a) : undefined;
    return () => {
      unregister?.();
      disposedRef.current = true;
      warmTimersRef.current.forEach((t) => clearTimeout(t));
      warmTimersRef.current = [];
      if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
      cancelAnimationFrame(rafRef.current);
      ctxRef.current?.close();
      // Release the warmed clips (object URLs pin their blobs until revoked).
      blobUrlsRef.current.forEach((u) => { if (u) URL.revokeObjectURL(u); });
      blobUrlsRef.current.clear();
    };
  }, []);

  // ── Reach: where you press maps to WHICH side answers. Nothing is drawn — the
  //    pointer position is hit-tested to the nearest fixed point (or her center). ──

  // Local point on the disc → a zone: null (outside), -2 (center), or a moods index.
  function hitTest(clientX: number, clientY: number): number | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const hw = rect.width / 2, hh = rect.height / 2;
    const nx = (clientX - (rect.left + hw)) / hw;
    const ny = -(clientY - (rect.top + hh)) / hh; // +y up
    const rr = Math.hypot(nx, ny);
    if (rr > 1.15) return null;   // well outside the disc
    if (rr < 0.22) return -2;     // her center / the whole of her
    let best = -2, bestD = Infinity;
    for (const p of POINTS) {
      const dx = nx - p.nx, dy = ny - p.ny, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = p.idx; }
    }
    return best;
  }

  // Set the previewed zone and render it. kick() also wakes the loop when it is parked
  // at rest (reduced-motion), so the colour-lean still shows.
  function preview(z: number | null) {
    if (previewRef.current === z) return;
    previewRef.current = z;
    kick();
  }

  // Commit a reach: z = -2 (center/greeting) or a moods index. The VISUAL response
  // (caption, name, colour, energy) happens FIRST and synchronously, so she always
  // answers on screen even if audio fails — a clip may not be generated yet, or the
  // device may have no output. Audio is then best-effort, never gating the UI.
  async function commit(z: number | null) {
    if (z === null) return;
    // Tap her center while she's speaking → hush her (stop), don't queue another line.
    // (A side press still barges in; a center press when she's silent greets as before.)
    if (z === -2 && playingRef.current) { audioRef.current?.pause(); return; }
    // Until she's greeted, the FIRST press anywhere on the disc is her hello — so her
    // identity-setting greeting is always the first voiced moment, never a stray mood line.
    if (!greetedRef.current && z !== -2) z = -2;
    // Immediate, audio-independent press strike: the orb answers the touch THIS frame.
    pressEnvRef.current = 1;
    const g = r.greeting;
    let src: string | undefined;
    let srcIsRaw = false; // longform pages are wav-only masters (no opus/m4a variants)
    // a fresh commit supersedes any pending settle-to-idle colour release
    if (releaseTimerRef.current) { clearTimeout(releaseTimerRef.current); releaseTimerRef.current = 0; }
    if (z === -2) {
      const first = !greetedRef.current;
      greetedRef.current = true;
      const rd = !first && reads.length ? reads[readIdxRef.current % reads.length] : null;
      if (rd) {
        // Her center once she's greeted you: she reads you a page. The page's
        // register drives the paint (active = that mood), so the orb turns the
        // reading's colour exactly as if you'd reached for that side.
        readingRef.current = readIdxRef.current % reads.length;
        focusedRef.current = -1;
        // stage the page AFTER this one while she reads (15s of cover, one wav)
        const nxt = reads[(readingRef.current + 1) % reads.length];
        warmTimersRef.current.push(window.setTimeout(() => warmClip(nxt.src, true), 1500));
        if (rd.moodIdx >= 0) { activeRef.current = rd.moodIdx; centerRef.current = false; setActive(rd.moodIdx); }
        else { activeRef.current = null; centerRef.current = true; setActive(null); }
        src = rd.src; srcIsRaw = true;
        setCaption(rd.transcript); setCaptionIsPage(true);
        setSignature(`Mel reads ${rd.title}`);
        setAnnounce(`Mel reads ${rd.title}: ${rd.transcript}`);
      } else {
        activeRef.current = null; centerRef.current = true; focusedRef.current = -1;
        readingRef.current = null;
        const line = first ? g.line : (g.centerLine ?? g.line);
        src = first ? g.src : (g.centerSrc ?? g.src);
        setActive(null);
        setCaption(line); setCaptionIsPage(false);
        setSignature(g.signature); setAnnounce(`Mel, every side: ${line}`);
        // her greeting just taught the center press — stage the first page behind it
        if (first && reads.length) {
          const fp = reads[readIdxRef.current % reads.length];
          warmTimersRef.current.push(window.setTimeout(() => warmClip(fp.src, true), 1200));
        }
      }
    } else {
      // One neutral line per mood — her single clip for this side. No repertoire, no memory
      // beats, no Second Touch (all removed 2026-07-04): a press just plays the mood's line.
      const m = moods[z];
      src = m.src;
      activeRef.current = z; centerRef.current = false; focusedRef.current = z;
      readingRef.current = null;
      setActive(z);
      setCaption(m.line); setCaptionIsPage(false);
      setSignature(`Mel, ${m.label.toLowerCase()}`);
      setAnnounce(`Mel, ${m.label}: ${m.line}`);
    }
    previewRef.current = null;
    kick();
    // Audio — best-effort. A missing clip / failed resume must not freeze the response.
    const a = audioRef.current;
    if (!a || !src) { setPlaying(false); return; }
    try {
      ensureGraph();
      await ctxRef.current?.resume();
      // Play from the warmed blob when we have one; and if the element already holds
      // this exact clip (the pre-loaded greeting, or a repeat), don't reassign src —
      // a reassignment discards the buffered/decoded media and refetches. Just rewind.
      const want = blobUrlsRef.current.get(src) || (srcIsRaw ? src : resolveSrc(src, extRef.current));
      if (a.src !== want && !a.src.endsWith(want)) a.src = want;
      lastOrigRef.current = src;
      a.currentTime = 0;
      await a.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  }

  // Keyboard reach: arrows move focus toward a feeling (the nearest side in that
  // direction); Enter/Space commits the focused side (or her center if none yet).
  function stepFocus(dx: number, dy: number) {
    const cp = focusedRef.current >= 0 ? POINTS.find((p) => p.idx === focusedRef.current) : undefined;
    const cx = cp?.nx ?? 0, cy = cp?.ny ?? 0;
    let best = -1, bestScore = -Infinity;
    for (const p of POINTS) {
      if (p.idx === focusedRef.current) continue;
      const ax = p.nx - cx, ay = p.ny - cy;
      const along = ax * dx + ay * dy;          // progress in the pressed direction
      if (along <= 0.02) continue;
      const perp = Math.abs(ax * -dy + ay * dx); // lateral offset (penalised)
      const score = along - 0.6 * perp;
      if (score > bestScore) { bestScore = score; best = p.idx; }
    }
    if (best < 0) for (const p of POINTS) {       // none ahead → jump to the extreme along dir
      const s = p.nx * dx + p.ny * dy;
      if (s > bestScore) { bestScore = s; best = p.idx; }
    }
    focusedRef.current = best;
    preview(best);
    // Tell screen-reader users where the reach now points (the colour lean is invisible
    // to AT, so without this the taught arrow-reach gives blind users no feedback).
    if (best >= 0) setAnnounce(`Reaching toward ${moods[best].label}. Press Enter to listen.`);
  }

  function onKeyDown(e: RKeyboardEvent) {
    switch (e.key) {
      case "ArrowUp": e.preventDefault(); stepFocus(0, 1); break;
      case "ArrowDown": e.preventDefault(); stepFocus(0, -1); break;
      case "ArrowLeft": e.preventDefault(); stepFocus(-1, 0); break;
      case "ArrowRight": e.preventDefault(); stepFocus(1, 0); break;
      case "Enter": case " ":
        e.preventDefault();
        commit(focusedRef.current >= 0 ? focusedRef.current : -2);
        break;
      case "Escape":
        e.preventDefault();
        if (playingRef.current) audioRef.current?.pause(); // stop her mid-sentence
        focusedRef.current = -1; preview(-2);              // and return focus to her center
        break;
      case "Home":
        e.preventDefault();
        focusedRef.current = -1; preview(-2);              // recenter so Enter greets her again
        break;
    }
  }

  function onPointerDown(e: RPointerEvent) {
    // capture so a press-slide keeps reporting to the orb (guarded — can throw on odd ids)
    try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
    startRef.current = { x: e.clientX, y: e.clientY };
    preview(hitTest(e.clientX, e.clientY)); // touch has no hover → the press starts the lean
    // Warm the AudioContext on the press itself (a valid gesture) so resume() isn't
    // serialized in front of the first word when the press is released.
    ensureGraph();
    void ctxRef.current?.resume();
  }
  function onPointerMove(e: RPointerEvent) { preview(hitTest(e.clientX, e.clientY)); }
  function onPointerUp(e: RPointerEvent) {
    const z = hitTest(e.clientX, e.clientY);
    startRef.current = null;
    if (z !== null) commit(z);                 // release inside the disc/center commits
    if (e.pointerType !== "mouse") preview(null); // touch: drop the lean (no hover state)
  }
  function onPointerLeave() { preview(null); }
  function onPointerCancel() { startRef.current = null; preview(null); }

  return (
    <Reveal>
      {/* No card, no halo — the orb sits directly on the page. Reach toward her. */}
      <div className="relative flex flex-col items-center justify-center pt-10 pb-10 min-[810px]:pt-10 min-[810px]:pb-12">
        {/* No chrome around her at all — the section's one link rides the 01 marker
            rule (SectionMarker meta, page.tsx). The orb IS the invitation. */}
        <button
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerLeave}
          onPointerCancel={onPointerCancel}
          onKeyDown={onKeyDown}
          // AT-synthesized activation (VoiceOver double-tap, switch access) arrives as a
          // detail-0 click with NO pointer or key events — mirror Enter. Real pointer
          // clicks (detail >= 1) are handled by the pointer pair; keyboard Enter/Space
          // preventDefault()s in onKeyDown so no synthetic click follows. No double-fire.
          onClick={(e) => { if (e.detail === 0) commit(focusedRef.current >= 0 ? focusedRef.current : -2); }}
          aria-label={r.ariaLabel}
          aria-describedby={rosterId}
          style={{ touchAction: "none" }}
          className="group relative size-[240px] rounded-full outline-none min-[810px]:size-[340px] focus-visible:ring-2 focus-visible:ring-white/55 focus-visible:ring-offset-4 focus-visible:ring-offset-night"
        >
          {/* Static CSS underlay: the same resting silk, painted by the server-rendered
              DOM with no JS/GL dependency. A healthy orb covers it completely; if canvas
              output never reaches the screen (dead client JS, wedged canvas compositing
              after a GPU reset — the recurring Firefox flavor), a circle still shows
              instead of an invisible hole. Keep it UNDER the canvas and static. */}
          <div aria-hidden
            className="absolute left-1/2 top-1/2 size-[240px] min-[810px]:size-[340px] -translate-x-1/2 -translate-y-1/2 scale-[.95] rounded-full transition-transform duration-150 group-active:scale-[0.97]"
            style={{ background: "radial-gradient(circle at 50% 44%, #c79243, #7a5524 50%, #0f0d0d 100%)", maskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)", WebkitMaskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)" }} />
          {/* the disc — its silhouette is cut crisply in the shader; this CSS radial
              mask is only a gentle backstop feather at the very rim. */}
          <canvas key={glEpoch} ref={canvasRef} aria-hidden
            className="absolute left-1/2 top-1/2 size-[240px] min-[810px]:size-[340px] -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 group-active:scale-[0.97]"
            style={{ maskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)", WebkitMaskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)" }} />
          {/* Soft fallback orb: only while the WebGL context is lost (a lost canvas otherwise
              composites as a blank-white disc). A dim resting silk until GL recovers — never white. */}
          {glLost && (
            <div aria-hidden
              className="orb-fallback absolute left-1/2 top-1/2 size-[240px] min-[810px]:size-[340px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-150 group-active:scale-[0.97]"
              style={{ background: "radial-gradient(circle at 50% 44%, #c79243, #7a5524 50%, #0f0d0d 100%)", maskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)", WebkitMaskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)" }} />
          )}
        </button>

        {/* Her words. On load the big slot carries her silent presence (whisperIdle,
            "…"); her greeting overwrites it on the first press, and each reach
            replaces it with the line that side speaks. FIXED height (vertically centered)
            so the page never reflows as lines change — compressed in the grid pass
            (was 17/14rem; the reclaimed air keeps the whole movement in one viewport). */}
        <div className="mt-8 flex h-[12rem] max-w-[34rem] flex-col items-center justify-center gap-2.5 px-5 text-center min-[810px]:h-[11rem]">
          <p className={captionIsPage
            ? "h-serif text-pretty text-[15px] leading-relaxed text-white/80 min-[810px]:text-[17px]"
            : "h-serif text-pretty text-xl leading-snug text-white/85 min-[810px]:text-2xl"}>
            {/* On load the slot carries her silent presence (whisperIdle "…"). Rather than
                print three dead dots, animate her held breath: one breathing ellipsis (see
                .idle-whisper in globals.css) — decorative, so aria-hidden (the roster/announce
                sr-only spans carry the real a11y text). Any real line replaces it wholesale. */}
            {caption === v.reach.whisperIdle
              ? <span className="idle-whisper" aria-hidden="true">
                  <span className="idle-whisper__breath">
                    <span className="idle-whisper__dot">.</span>
                    <span className="idle-whisper__dot">.</span>
                    <span className="idle-whisper__dot">.</span>
                  </span>
                </span>
              : caption}
          </p>
        </div>

        {/* SR: a static map of her sides (linked to the orb via aria-describedby), plus a
            live announcement of each reach. */}
        <span id={rosterId} className="sr-only">{r.roster}</span>
        <span aria-live="polite" className="sr-only">{announce}</span>
        {/* preload=auto (was none): src stays unset until the orb scrolls into view, so
            nothing loads early — but once the greeting is assigned there, the browser
            buffers AND primes the decode pipeline, making the first press instant. */}
        <audio ref={audioRef} preload="auto" onEnded={() => {
            setPlaying(false);
            if (!reducedRef.current) { afterglowRef.current = 1; kick(); }
            // a FINISHED reading turns the book's page for next time (a hushed one repeats)
            if (readingRef.current !== null) { readIdxRef.current = readingRef.current + 1; readingRef.current = null; }
            // Colour release (2026-07-12 colour-flow pass): the orb used to HOLD the
            // last line's accent forever; once the afterglow has breathed out, let
            // the colour drift back into her slow idle walk through all the sides.
            if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
            releaseTimerRef.current = window.setTimeout(() => {
              releaseTimerRef.current = 0;
              if (!playingRef.current) { centerRef.current = false; setActive(null); kick(); }
            }, 3200);
          }} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} crossOrigin="anonymous"
          onError={() => {
            // A transcoded variant (.opus/.m4a) is missing or undecodable → fall back to the
            // WAV master so playback still works before every clip has been transcoded.
            const a = audioRef.current; if (!a) return;
            const cur = a.currentSrc || a.src;
            // A warmed blob that won't decode: drop it from the warm map (so it is never
            // offered again) and fall back to the clip's WAV master by its ORIGINAL path
            // (a blob: URL carries no filename to rewrite).
            if (cur.startsWith("blob:")) {
              const orig = lastOrigRef.current;
              if (!orig) return;
              const u = blobUrlsRef.current.get(orig);
              if (u) URL.revokeObjectURL(u);
              blobUrlsRef.current.delete(orig);
              a.src = orig; a.currentTime = 0; void a.play().catch(() => {});
              return;
            }
            if (cur && !/\.wav(\?|#|$)/i.test(cur)) {
              const wav = cur.replace(/\.(opus|m4a)(\?|#|$)/i, ".wav$2");
              if (wav !== cur) { a.src = wav; a.currentTime = 0; void a.play().catch(() => {}); }
            }
          }} />
      </div>
    </Reveal>
  );
}
