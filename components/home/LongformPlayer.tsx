/* RETIRED 2026-07-12 (unmounted, retained): the standalone reading section is
   gone - the read-along now lives INSIDE 01 / The voice as "the aside"
   (components/home/LongformBreath.tsx; user: "incorporate it into 01"). To
   restore this section: re-export it in components/home/index.ts, remount its
   Container + the luminance-dip divider in app/page.tsx (see git history),
   move the #read-along anchor back to its Container, and renumber the CTA
   marker 02 -> 03. Its data (home.voice.longform) is still live - the aside
   reads from it. */

"use client";

import {
  useCallback, useEffect, useMemo, useRef, useState,
  type KeyboardEvent as RKeyboardEvent,
} from "react";
import { home } from "@/lib/content";
import { Reveal, SectionMarker } from "@/components/primitives";
import { registerAudio } from "@/lib/audio-bus";
import {
  type Triple, type GLState, GL_OPTS, DEFAULT_DESIGN,
  buildGL, deleteGL, drawOrb, render2D, genPalette, rgb01,
} from "@/lib/orb-paint";

type WordTime = { word: string; start: number; end: number };
type Page = (typeof home.voice.longform.pages)[number];
// takes optionally carry exact word timestamps from the studio (timestamps:true);
// declared as an extension so content.ts can stay a plain literal and omit them.
type Take = Page["takes"][number] & {
  words?: WordTime[];
  wordsDur?: number;
  transcript?: string; // per-take override of the shared page.transcript (the "long breath" page)
};

/**
 * "She reads" — the longform section as a small book, read aloud by the lantern.
 *
 * Three short pages, each read whole in four registers. The control is the LANTERN:
 * the same living orb from "Reach Toward Her", lowered in as a smaller, dimmer sibling
 * (a lamp, not the star). Press it and Mel reads the page — her real voice lighting the
 * silk from within (an AnalyserNode → glow, so the bloom is honest) — press again to let
 * her rest, Escape stops. The orb's rule holds: she lights up, she does not speed up
 * (flow speed comes from the register's arousal, decoupled from loudness).
 *
 * The PASSAGE is the proof. Her words sit flat in the display serif; a reading-light
 * travels word to word as she speaks (each warms from dim to the register's accent),
 * pooling wider where her real timing shows she lingers (paint/dwell — kept verbatim
 * from the proven read-along). The lit/unlit frontier IS the progress: no scrubber.
 *
 * Two choices, two registers of chrome: the PAGE picker is serif italic (titles from a
 * book's contents — "The house", "The peach", "The letter"); the REGISTER chips stay
 * mono-caps (engine controls, not literature). Turning a page stops her and waits —
 * reading a new page is a decision, not an interruption; choosing a register reads it
 * at once. Reduced-motion: the orb freezes to a still lit portrait and the words warm
 * on-time only (timeupdate, no rAF) — flat and legible either way.
 */

// per-mood character of the illumination sweep + how hard the light "breathes".
//  ignite/glowSpread/peak — the reading-light baseline (unchanged, proven).
//  pool — how strongly the glow pools & pulses on a held word for this mood.
const MOODS: Record<
  string,
  { ignite: number; glowSpread: number; peak: number; pool: number }
> = {
  warm: { ignite: 0.6, glowSpread: 1.1, peak: 1.0, pool: 1.0 },
  soothing: { ignite: 1.0, glowSpread: 1.8, peak: 0.85, pool: 1.4 },
  excited: { ignite: 0.35, glowSpread: 0.7, peak: 1.0, pool: 0.6 },
  earnest: { ignite: 0.7, glowSpread: 1.0, peak: 0.95, pool: 1.1 },
  supportive: { ignite: 0.65, glowSpread: 1.1, peak: 0.95, pool: 1.1 },
  curious: { ignite: 0.5, glowSpread: 0.95, peak: 1.0, pool: 0.85 },
  playful: { ignite: 0.45, glowSpread: 0.85, peak: 1.0, pool: 0.95 },
  tenderSorrow: { ignite: 1.0, glowSpread: 1.7, peak: 0.85, pool: 1.4 },
};
const moodOf = (k: string) => MOODS[k] ?? MOODS.warm;

// The lantern recedes from "star" to "lamp": drawOrb's bloom uniform, < 1 = muted/eyeless.
const ORB_BLOOM = 0.62;
// Each register's resting flow speed comes from its mood's measured arousal (the takes
// themselves carry no arousal). Stable module-scope lookup → no per-frame churn.
const AROUSAL: Record<string, number> = Object.fromEntries(
  home.voice.moods.map((m) => [m.key, m.arousal])
);

export function LongformPlayer() {
  const lf = home.voice.longform;
  const [pageIdx, setPageIdx] = useState(0);
  const [takeIdx, setTakeIdx] = useState(0);
  const page = lf.pages[pageIdx] as Page;
  const take = page.takes[takeIdx] as Take;
  const M = moodOf(take.key);

  // ── refs the render loop reads (so a self-scheduling rAF never goes stale) ──
  const audioRef = useRef<HTMLAudioElement>(null);
  const quoteRef = useRef<HTMLQuoteElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const orbCanvasRef = useRef<HTMLCanvasElement>(null);

  const rafRef = useRef<number>(0);
  const inViewRef = useRef<boolean>(true);
  const reducedRef = useRef<boolean>(false);
  const playingRef = useRef<boolean>(false);
  const progressRef = useRef<number>(0);
  const takeRef = useRef<Take>(take);             // current take (accent + key) for the loop
  const paintRef = useRef<(p: number) => void>(() => {}); // latest paint() for the loop
  const pendingPlayRef = useRef<boolean>(false);  // play once the new take's <audio src> commits

  // analyser graph (lazy, on first gesture) → honest loudness for the orb glow
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqRef = useRef<Uint8Array<ArrayBuffer> | null>(null);

  // orb motion state
  const phaseRef = useRef<number>(0);    // slow ambient clock (idle drift / breathing)
  const flowRef = useRef<number>(0);     // speed-integrated flow clock (shader u_time)
  const lastTsRef = useRef<number>(0);   // last rAF ts → frame-rate-independent motion
  const levelRef = useRef<number>(0);    // smoothed loudness (0..1) while playing
  const energyRef = useRef<number>(0.5); // smoothed register arousal
  const glowEnvRef = useRef<number>(0);  // slow voice glow envelope (the inner lantern)
  const playEnvRef = useRef<number>(0);  // eased talking-onset envelope
  const pressEnvRef = useRef<number>(0); // audio-independent press "strike"
  const afterglowRef = useRef<number>(0); // soft "there's more" breath seeded when a page finishes (onEnded); reduced-motion suppressed
  const colorRef = useRef<Triple | null>(null); // eased display accent (0..1 rgb)

  // renderer handles
  const glRef = useRef<GLState | null>(null);
  const glCtxRef = useRef<WebGL2RenderingContext | null>(null);
  // WEBGL_lose_context, fetched at context CREATION — getExtension after a loss is
  // unreliable (MoodPlayer documents it returning null then), so the watchdog uses this.
  const loseExtRef = useRef<{ restoreContext(): void } | null>(null);
  const glLostRef = useRef<boolean>(false);
  const recoverRef = useRef<number>(0);   // context-loss watchdog interval id (0 = idle)
  const ctx2dRef = useRef<CanvasRenderingContext2D | null>(null);
  const modeRef = useRef<"gl" | "2d" | "none" | null>(null);

  const [playing, setPlaying] = useState(false);
  const [focusIdx, setFocusIdx] = useState(0);      // roving tabindex, register radiogroup
  const [pageFocusIdx, setPageFocusIdx] = useState(0); // roving tabindex, page radiogroup
  const [announce, setAnnounce] = useState("");     // aria-live
  const [glLost, setGlLost] = useState(false);      // GL context lost → soft fallback lantern (never blank-white)

  takeRef.current = take;

  // Each take may carry its OWN transcript (the "long breath" page — every register reads a
  // different monologue); page.transcript is the shared fallback the other pages rely on.
  const activeTranscript = take.transcript ?? page.transcript;
  // Keyed on activeTranscript, NOT [page]: on a per-take page a register switch changes takeIdx
  // but not the page ref, so a [page] dep would return the cached FIRST take's word list (stale
  // text). String deps compare by value, so shared-transcript pages don't spuriously recompute.
  const words = useMemo(() => activeTranscript.split(/\s+/).filter(Boolean), [activeTranscript]);

  // each word's [start,end] on a 0..1 timeline, weighted by length (+1 for space)
  const wordSpans = useMemo(() => {
    const lens = words.map((w) => w.length + 1);
    const total = lens.reduce((a, b) => a + b, 0) || 1;
    let acc = 0;
    return words.map((_, i) => {
      const start = acc / total;
      acc += lens[i];
      return { start, end: acc / total };
    });
  }, [words]);

  // THE DWELL: per-word weight in [0,1] for how much she LINGERS (1 = held, 0 = a quick
  // word in a fast run). From the studio word timings (pause-before + word-duration) or,
  // without them, the text's own clause phrasing (deepest at the punctuation where she'd
  // breathe). Drives only the light's pooling — never moves a word.
  const dwell = useMemo(() => {
    const n = words.length;
    if (!n) return [] as number[];
    const w = take.words;
    let raw: number[];
    if (w && w.length) {
      const m = Math.min(w.length, n);
      raw = new Array(n).fill(0);
      let prevEnd = w[0]?.start ?? 0;
      const durs = w.slice(0, m).map((x) => Math.max(0.01, x.end - x.start)).sort((a, b) => a - b);
      const medDur = durs[Math.floor(durs.length / 2)] || 0.2;
      for (let i = 0; i < m; i++) {
        const gap = Math.max(0, w[i].start - prevEnd);
        const dur = Math.max(0.01, w[i].end - w[i].start);
        prevEnd = w[i].end;
        const settle = -Math.min(1, gap / 0.45);
        const lift = Math.max(-0.6, Math.min(0.8, (medDur - dur) / medDur));
        raw[i] = settle * 1.0 + lift * 0.7;
      }
      for (let i = m; i < n; i++) raw[i] = raw[m - 1] ?? 0;
    } else {
      raw = new Array(n).fill(0);
      let clauseStart = 0;
      for (let i = 0; i < n; i++) {
        const ender = words[i];
        const isStop = /[.!?]["']?$/.test(ender);
        const isSoft = /[,;:—]["']?$/.test(ender);
        if (isStop || isSoft || i === n - 1) {
          const len = i - clauseStart + 1;
          for (let j = clauseStart; j <= i; j++) {
            const f = len > 1 ? (j - clauseStart) / (len - 1) : 0.5;
            raw[j] = Math.sin(f * Math.PI) * 0.9;
          }
          raw[i] = isStop ? -1.0 : isSoft ? -0.5 : raw[i];
          clauseStart = i + 1;
        }
      }
    }
    const sm = raw.map((_, i) => {
      const a = raw[i - 1] ?? raw[i];
      const b = raw[i];
      const c = raw[i + 1] ?? raw[i];
      return (a + 2 * b + c) / 4;
    });
    let lo = Infinity, hi = -Infinity;
    for (const v of sm) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const span = Math.max(1e-3, hi - lo);
    return sm.map((v) => 1 - (v - lo) / span);
  }, [take, words]);

  // EXACT word timing (preferred): {t,x} anchors at every real word boundary for
  // frame-exact read-along sync; marks are the fallback for takes without words.
  const timeMarks = useMemo(() => {
    const w = take.words;
    const dur = take.wordsDur;
    if (!w || !w.length || !dur) return null;
    const n = Math.min(w.length, wordSpans.length);
    const pts: { t: number; x: number }[] = [{ t: 0, x: 0 }];
    for (let i = 0; i < n; i++) {
      const t = Math.max(0, Math.min(1, w[i].start / dur));
      pts.push({ t, x: wordSpans[i].start });
    }
    pts.push({ t: 1, x: 1 });
    for (let i = 1; i < pts.length; i++) if (pts[i].t < pts[i - 1].t) pts[i].t = pts[i - 1].t;
    return pts;
  }, [take, wordSpans]);

  function timeToText(p: number) {
    const m = timeMarks ?? take.marks;
    if (!m || m.length < 2) return p;
    if (p <= m[0].t) return m[0].x;
    for (let i = 1; i < m.length; i++) {
      if (p <= m[i].t) {
        const f = (p - m[i - 1].t) / Math.max(1e-4, m[i].t - m[i - 1].t);
        return m[i - 1].x + f * (m[i].x - m[i - 1].x);
      }
    }
    return 1;
  }

  // Paint the per-word reading light (--lit warming + --glow pooling). The lit/unlit
  // frontier is the only progress indicator. Kept verbatim from the proven read-along.
  function paint(progress: number) {
    const x = timeToText(Math.max(0, Math.min(1, progress)));
    const els = quoteRef.current?.querySelectorAll<HTMLElement>(".word");
    const n = words.length || 1;
    const glowOn = playingRef.current && !reducedRef.current;

    const fx = Math.max(0, Math.min(n - 1, x * n));
    const i0 = Math.floor(fx);
    const i1 = Math.min(n - 1, i0 + 1);
    const dwellHead = (dwell[i0] ?? 0) * (1 - (fx - i0)) + (dwell[i1] ?? 0) * (fx - i0);

    const t = audioRef.current?.currentTime ?? 0;
    const breathPulse = 1 - 0.18 * M.pool * dwellHead * (0.5 + 0.5 * Math.sin(t * 1.6));
    const spread = M.glowSpread * (1 + 0.9 * M.pool * dwellHead);
    const peakNow = M.peak * (1 + 0.35 * M.pool * dwellHead) * breathPulse;

    if (els) {
      els.forEach((el) => {
        const i = Number(el.dataset.i);
        const start = wordSpans[i]?.start ?? 0;
        const d = (x - start) * n;
        const lit = d <= 0 ? 0 : Math.min(1, d / M.ignite);
        const glow = glowOn ? Math.max(0, (1 - Math.abs(d) / spread) * peakNow) : 0;
        el.style.setProperty("--lit", lit.toFixed(3));
        el.style.setProperty("--glow", Math.min(1, glow).toFixed(3));
      });
    }
  }
  paintRef.current = paint;

  // The lantern render loop. Reads only refs, so the self-scheduling rAF can never animate
  // a stale register/colour. Renders the orb every frame (idle breathing); paints the words
  // only while she's speaking. Skipped entirely under reduced-motion (a single still frame).
  const frame = useCallback((now: number) => {
    rafRef.current = 0;
    if (!inViewRef.current) return;
    const canvas = orbCanvasRef.current;
    if (!canvas) return;
    const mode = modeRef.current;
    if (mode === null) { if (inViewRef.current) rafRef.current = requestAnimationFrame(frame); return; }
    if (mode === "none") return;

    const last = lastTsRef.current;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    lastTsRef.current = now;
    const dts = dt * 60;

    // A lamp, not the hero — a slightly lower DPR cap to spare the GPU.
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2.25);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w <= 0 || h <= 0) { if (inViewRef.current) rafRef.current = requestAnimationFrame(frame); return; }
    const W = Math.max(1, Math.round(w * dpr));
    const H = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }

    const playing = playingRef.current;
    const tk = takeRef.current;

    // register arousal → resting flow speed (eased ≈1.4s so a register switch glides)
    const targetE = AROUSAL[tk.key] ?? 0.5;
    energyRef.current += (targetE - energyRef.current) * Math.min(1, 0.035 * dts);
    const energy = energyRef.current;

    // live loudness (smoothed) while a clip plays → the honest glow signal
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
      const used = Math.floor(buf.length * 0.55);
      for (let i = 0; i < used; i++) sum += buf[i];
      target = Math.min(1, (sum / used / 255) * 2.4);
    }
    const lv = levelRef.current;
    const k = Math.min(1, (target > lv ? 0.22 : 0.1) * dts);
    levelRef.current = lv + (target - lv) * k;
    const level = levelRef.current;

    // voice → LIGHT, not speed (the orb's rule). Two eased envelopes + the press strike.
    const ge = glowEnvRef.current;
    glowEnvRef.current = ge + (level - ge) * Math.min(1, (level > ge ? 0.08 : 0.035) * dts);
    const pe = playEnvRef.current;
    playEnvRef.current = pe + ((playing ? 1 : 0) - pe) * Math.min(1, 0.06 * dts);
    pressEnvRef.current += (0 - pressEnvRef.current) * Math.min(1, 0.07 * dts);
    // afterglow eases out (~1s tail); seeded when a page ends so the lamp lingers a beat,
    // then settles — the same wordless "there's more" grammar as the voice orb.
    afterglowRef.current += (0 - afterglowRef.current) * Math.min(1, 0.05 * dts);
    const glow = Math.pow(Math.min(1, glowEnvRef.current), 0.8);
    const playEnv = playEnvRef.current;
    const strike = reducedRef.current ? 0 : pressEnvRef.current;
    // read-gate the afterglow like strike, so reduced-motion fully suppresses the breath
    // even when it was SEEDED before the OS toggle (or while the lantern was parked offscreen).
    const ag = reducedRef.current ? 0 : afterglowRef.current;
    const glowV = Math.min(1, glow + strike * 0.5 + ag * 0.16);
    const playV = Math.max(playEnv, strike);

    // flow speed set by arousal, DECOUPLED from loudness; talking adds only a whisper.
    const eSpeed = 0.7 + energy * 0.9;
    phaseRef.current += 0.010 * eSpeed * dts;
    const flowSpeed = 0.5 + energy * 0.6 + playEnv * 0.12;
    flowRef.current += dt * flowSpeed;
    const flow = flowRef.current;

    // colour eases toward the active register's accent (~1s glide on a switch). Under reduced
    // motion the loop runs at most a frame per kick (it never self-reschedules), so SNAP —
    // otherwise the still lit portrait stays stuck near the PREVIOUS register's colour after a
    // switch while she reads the new one (mirrors MoodPlayer's reduced-motion colour snap).
    const tgt: Triple = rgb01(tk.accent) ?? [1, 1, 1];
    const cc = colorRef.current;
    if (reducedRef.current || !cc) colorRef.current = [tgt[0], tgt[1], tgt[2]];
    else {
      const ck = Math.min(1, 0.045 * dts);
      cc[0] += (tgt[0] - cc[0]) * ck;
      cc[1] += (tgt[1] - cc[1]) * ck;
      cc[2] += (tgt[2] - cc[2]) * ck;
    }
    const pal = genPalette(colorRef.current ?? tgt);

    if (mode === "gl" && glRef.current && !glLostRef.current) {
      const st = glRef.current, gl = st.gl;
      if (!gl.isContextLost()) {
        gl.disable(gl.SCISSOR_TEST);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        drawOrb(st, 0, 0, W, H, flow, level, glowV, energy, playV, pal, DEFAULT_DESIGN, ORB_BLOOM);
        gl.bindVertexArray(null);
      }
    } else if (mode === "2d" && ctx2dRef.current) {
      render2D(ctx2dRef.current, W, H, flow, glowV, energy, playV, pal);
    }

    // paint the reading light only while she's speaking (idle words stay settled-dim)
    if (playing) {
      const a = audioRef.current;
      if (a && a.duration) { progressRef.current = a.currentTime / a.duration; paintRef.current(progressRef.current); }
    }

    // keep the lantern breathing whenever it's on screen (consistent with the hero orb —
    // user 2026-07-03: the circle should stay alive, not freeze). Still gentle under
    // reduced-motion: colour SNAPS and the press-strike is suppressed above, so only the
    // slow idle drift remains; the IntersectionObserver fully parks it offscreen.
    if (inViewRef.current) rafRef.current = requestAnimationFrame(frame);
  }, []);

  const kick = useCallback(() => {
    if (!rafRef.current && inViewRef.current) rafRef.current = requestAnimationFrame(frame);
  }, [frame]);

  // A WebGL context can vanish at runtime — a GPU reset/TDR (not rare on Windows) or eviction
  // under the browser's WebGL context budget. A lost canvas composites as a blank WHITE disc,
  // so recovery can't lean on `webglcontextrestored` alone (the browser doesn't fire it for
  // evictions): on loss we flag it (JSX swaps in a soft fallback lantern, never white) and run
  // a watchdog that nudges the driver to restore + rebuilds the moment the context is alive.
  const rebuild = useCallback(() => {
    const gl = glCtxRef.current;
    if (!gl || gl.isContextLost()) return;
    if (glRef.current) return;          // already rebuilt (restored event + watchdog can both fire)
    const st = buildGL(gl);
    if (!st) return;
    glRef.current = st; glLostRef.current = false; lastTsRef.current = 0;
    if (recoverRef.current) { clearInterval(recoverRef.current); recoverRef.current = 0; }
    setGlLost(false); kick();
  }, [kick]);
  const onLost = useCallback((e: Event) => {
    e.preventDefault();                 // signal that we want the context back
    glLostRef.current = true; glRef.current = null; setGlLost(true);
    if (!recoverRef.current) {
      recoverRef.current = window.setInterval(() => {
        const gl = glCtxRef.current;
        if (!gl) return;
        if (gl.isContextLost()) {
          try { loseExtRef.current?.restoreContext(); } catch { /* not all losses restore this way */ }
        } else rebuild();
      }, 800);
    }
  }, [rebuild]);
  const onRestored = useCallback(() => rebuild(), [rebuild]);

  // Lazily choose + build the renderer on first scroll-into-view (NOT on mount), so a
  // never-seen section never spins up a 2nd WebGL2 context. Acquire WebGL2 on the real canvas;
  // a null getContext("webgl2") does NOT bind it, so the 2D fallback below stays reachable — no
  // throwaway "probe" context (that extra short-lived context + lose→create churn only raised
  // the context-budget pressure that gets contexts lost).
  const initRenderer = useCallback(() => {
    if (modeRef.current !== null) return;
    const canvas = orbCanvasRef.current;
    if (!canvas) return;
    try {
      const gl = canvas.getContext("webgl2", GL_OPTS) as WebGL2RenderingContext | null;
      if (gl) {
        const st = buildGL(gl);
        if (st) {
          glCtxRef.current = gl;
          loseExtRef.current = gl.getExtension("WEBGL_lose_context");
          glRef.current = st;
          modeRef.current = "gl";
          canvas.addEventListener("webglcontextlost", onLost, false);
          canvas.addEventListener("webglcontextrestored", onRestored, false);
        }
      }
    } catch { /* fall through to the 2D disc */ }
    if (modeRef.current === null) {
      try {
        const c2 = canvas.getContext("2d");
        if (c2) { ctx2dRef.current = c2; modeRef.current = "2d"; }
        else modeRef.current = "none";
      } catch { modeRef.current = "none"; }
    }
    // No live renderer at all (no WebGL2 AND no 2D — e.g. webgl2 acquired but the program
    // failed to build, which burns the canvas for 2D) → show the soft fallback lantern rather
    // than a blank/transparent hole.
    if (modeRef.current === "none") setGlLost(true);
    // Renderer just became drawable → make sure the loop is running (it may have been parked
    // while modeRef was null, e.g. the canvas mounted after the first kick).
    kick();
  }, [onLost, onRestored, kick]);

  // Lazily wire the analyser once, on first user gesture (autoplay-policy safe). Clips are
  // same-origin (/audio/*), so createMediaElementSource needs no crossOrigin.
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

  useEffect(() => {
    const a = audioRef.current;
    const unregister = a ? registerAudio(a) : undefined;
    reducedRef.current =
      typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    paint(0); // settle the passage to idle (dim, legible)
    return () => {
      unregister?.();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (recoverRef.current) { clearInterval(recoverRef.current); recoverRef.current = 0; }
      // Remove the loss listeners BEFORE loseContext() below — otherwise that synthetic loss
      // re-fires onLost on the still-listening canvas and arms a fresh watchdog interval that
      // nothing will ever clear (a post-unmount timer + closure leak). Mirrors MoodPlayer.
      const c = orbCanvasRef.current;
      c?.removeEventListener("webglcontextlost", onLost, false);
      c?.removeEventListener("webglcontextrestored", onRestored, false);
      if (glRef.current) deleteGL(glRef.current);
      glRef.current = null;
      glCtxRef.current?.getExtension("WEBGL_lose_context")?.loseContext();
      glCtxRef.current = null;
      modeRef.current = null;
      ctxRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pause/resume the lantern loop (and build it the first time) as it scrolls into view.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        inViewRef.current = e.isIntersecting;
        if (e.isIntersecting) { initRenderer(); lastTsRef.current = 0; kick(); }
        else if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
      },
      { threshold: 0.01 }
    );
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initRenderer, kick]);

  // Self-healing net: the loop self-reschedules only while running, and kick() refuses to
  // start if rafRef is already armed — so any single dropped frame (a 0-size first layout, a
  // tab backgrounded mid-frame, a settled reduced-motion loop) can otherwise leave the lantern
  // frozen with nothing to wake it. Re-kick (and reset the time delta) whenever the canvas is
  // resized from 0→N or changes box, the window resizes, or the tab is shown again.
  useEffect(() => {
    const canvas = orbCanvasRef.current;
    const wake = () => { lastTsRef.current = 0; kick(); };
    const onVisible = () => { if (document.visibilityState === "visible") wake(); };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(wake) : null;
    if (ro && canvas) ro.observe(canvas);
    window.addEventListener("resize", wake);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", wake);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kick]);

  // Honor prefers-reduced-motion live; re-render the still portrait on toggle.
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = mq.matches;
    const onChange = () => { reducedRef.current = mq.matches; lastTsRef.current = 0; kick(); };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After a page turn or register switch commits the new <audio src>: settle the fresh passage
  // to idle, re-kick the lantern (so its still portrait re-renders in the new accent under
  // reduced motion), and start her reading only if a register switch asked for it.
  useEffect(() => {
    progressRef.current = 0;
    paintRef.current(0);
    kick();
    if (!pendingPlayRef.current) return;
    pendingPlayRef.current = false;
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = 0;
    ensureGraph();
    void ctxRef.current?.resume();
    a.play().catch(() => { playingRef.current = false; setPlaying(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageIdx, takeIdx]);

  // ── the lantern: press to hear her hold a whole thought; press again to let her rest ──
  function toggle() {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      ensureGraph();
      void ctxRef.current?.resume();
      a.play().catch(() => { playingRef.current = false; setPlaying(false); });
    } else a.pause();
  }
  function onOrbPointerDown() {
    ensureGraph();
    void ctxRef.current?.resume();
    if (!reducedRef.current) { pressEnvRef.current = 1; kick(); } // light up the frame you press
  }
  function onOrbClick() { toggle(); }
  function onOrbKeyDown(e: RKeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      const a = audioRef.current;
      if (a && !a.paused) a.pause();
    }
  }

  // Turning a page stops her and waits (reading a new page is a decision, not an
  // interruption); choosing a register reads it at once.
  function selectPage(i: number) {
    if (i === pageIdx) return;
    const a = audioRef.current;
    if (a) { a.pause(); a.currentTime = 0; }
    pendingPlayRef.current = false;
    setPageFocusIdx(i);
    setPageIdx(i);
    setTakeIdx(0);
    setFocusIdx(0);
    setAnnounce(`${lf.pages[i].title} — ${lf.pages[i].takes[0].label}`);
  }

  function selectTake(i: number) {
    if (i === takeIdx) { toggle(); return; }
    const a = audioRef.current;
    if (a) { a.pause(); a.currentTime = 0; }
    setFocusIdx(i);
    setAnnounce(`Mel — ${page.takes[i].label}`);
    pendingPlayRef.current = true;
    setTakeIdx(i); // the play happens in the effect above, once <audio src> has committed
  }

  // Shared roving-tabindex keyboard handler for both radiogroups: arrowing only moves
  // focus + announces (MANUAL activation — never spam-plays); Enter/Space/click selects.
  function rovingKeyDown(
    e: RKeyboardEvent, count: number, focus: number,
    setFocus: (i: number) => void, announceAt: (i: number) => string
  ) {
    let nf = focus;
    switch (e.key) {
      case "ArrowRight": case "ArrowDown": nf = (focus + 1) % count; break;
      case "ArrowLeft": case "ArrowUp": nf = (focus - 1 + count) % count; break;
      case "Home": nf = 0; break;
      case "End": nf = count - 1; break;
      default: return;
    }
    e.preventDefault();
    setFocus(nf);
    setAnnounce(announceAt(nf));
    const grp = e.currentTarget as HTMLElement;
    const btns = grp.querySelectorAll<HTMLElement>('[role="radio"]');
    btns[nf]?.focus();
  }

  return (
    <Reveal>
      <section
        ref={sectionRef}
        className="relative overflow-hidden py-2"
        style={{ ["--accent" as string]: take.accent }}
      >
        {/* measure-capped but LEFT-ALIGNED with the page grid (mx-auto used to center
            this column, leaving it indented vs. every neighboring section). */}
        {/* the marker rule runs the FULL container width like every other movement;
            only the reading matter below stays measure-capped (loop iter 2) */}
        <SectionMarker no="02" label={lf.eyebrow} />
        <div className="max-w-[68rem]">
          <h2 className="display-2 mt-8 max-w-[18ch] text-balance text-white">
            {lf.heading}
          </h2>

          {/* the contents — her pages, serif italic like a book's table of contents */}
          <div
            role="radiogroup"
            aria-label="Choose a page"
            onKeyDown={(e) => rovingKeyDown(e, lf.pages.length, pageFocusIdx, setPageFocusIdx, (i) => lf.pages[i].title)}
            // 2x2 at phone widths (a free flex-wrap stranded "The long breath" alone on
            // row two); the grid utilities go inert under the >=560px flex context
            className="mt-10 grid grid-cols-2 justify-items-start gap-x-7 gap-y-2 min-[560px]:flex min-[560px]:flex-wrap min-[560px]:items-baseline"
          >
            {lf.pages.map((p, i) => {
              const on = i === pageIdx;
              return (
                <button
                  key={p.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={p.title}
                  tabIndex={pageFocusIdx === i ? 0 : -1}
                  onClick={() => selectPage(i)}
                  className="h-serif rounded px-0.5 text-[clamp(1.15rem,2vw,1.5rem)] italic outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-2 focus-visible:ring-offset-night"
                  style={{
                    color: on ? "#fff" : "rgba(255,255,255,0.38)",
                    textDecoration: on ? "underline" : "none",
                    textDecorationColor: take.accent,
                    textUnderlineOffset: 8,
                    textDecorationThickness: 1,
                  }}
                >
                  {p.title}
                </button>
              );
            })}
          </div>

          {/* the lantern + her page. The orb IS the only control — press to hear her read
              the page, press again to rest, Escape stops (the same gesture the hero orb
              above already taught). */}
          <div className="mt-10 flex flex-col items-center gap-8 min-[810px]:mt-12 min-[810px]:flex-row min-[810px]:items-start min-[810px]:gap-12">
            <button
              type="button"
              onPointerDown={onOrbPointerDown}
              onClick={onOrbClick}
              onKeyDown={onOrbKeyDown}
              aria-label={playing ? "Pause Mel" : "Press the orb to hear Mel read the page"}
              className="group relative size-[132px] flex-none rounded-full outline-none min-[810px]:mt-1 min-[810px]:size-[152px] focus-visible:ring-2 focus-visible:ring-white/45 focus-visible:ring-offset-4 focus-visible:ring-offset-night"
            >
              {/* Static CSS underlay (same rule as the hero orb): a no-JS/no-GL resting
                  lantern the server HTML always paints. The healthy canvas covers it; a
                  canvas whose output never composites (dead JS, GPU-reset wedge) leaves
                  a visible circle instead of nothing. Keep it UNDER the canvas. */}
              <span aria-hidden
                className="absolute left-1/2 top-1/2 size-[132px] min-[810px]:size-[152px] -translate-x-1/2 -translate-y-1/2 scale-[.95] rounded-full transition-transform duration-150 group-active:scale-[0.97]"
                style={{ background: `radial-gradient(circle at 50% 44%, ${take.accent}, #0f0d0d 100%)`, maskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)", WebkitMaskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)" }} />
              <canvas ref={orbCanvasRef} aria-hidden
                className="absolute left-1/2 top-1/2 size-[132px] min-[810px]:size-[152px] -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 group-active:scale-[0.97]"
                style={{ maskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)", WebkitMaskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)" }} />
              {/* Soft fallback lantern: only while the WebGL context is lost/absent (a lost
                  canvas otherwise composites blank-white). A dim resting silk — never white. */}
              {glLost && (
                <span aria-hidden
                  className="absolute left-1/2 top-1/2 size-[132px] min-[810px]:size-[152px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-150 group-active:scale-[0.97]"
                  style={{ background: `radial-gradient(circle at 50% 44%, ${take.accent}, #0f0d0d 100%)`, maskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)", WebkitMaskImage: "radial-gradient(circle closest-side, #000 98%, transparent 100%)" }} />
              )}
            </button>

            {/* HER PAGE: the words, flat, lit by the travelling reading-light */}
            <div className="min-w-0 flex-1">
              <blockquote
                ref={quoteRef}
                key={`${page.key}:${take.key}`}
                aria-label={`Transcript: ${activeTranscript}`}
                className="lf-fade read-along h-serif max-w-full text-pretty break-words text-[clamp(1.4rem,3vw,2.2rem)] leading-[1.7] text-white"
              >
                <span aria-hidden className="align-baseline text-white/25">&ldquo;</span>
                {words.map((w, i) => (
                  <span key={i}>
                    {/* separator only BETWEEN words: an unconditional trailing space let the
                        closing quote float a word-space off "settles." (and gave it a break
                        opportunity to orphan-wrap at narrow widths) */}
                    <span data-i={i} aria-hidden className="word">{w}</span>{i < words.length - 1 && " "}
                  </span>
                ))}
                <span aria-hidden className="align-baseline text-white/25">&rdquo;</span>
              </blockquote>
            </div>
          </div>

          {/* register: the same page, read differently. A real radiogroup, roving
              tabindex, manual activation. */}
          <div
            role="radiogroup"
            aria-label="Choose a register"
            onKeyDown={(e) => rovingKeyDown(e, page.takes.length, focusIdx, setFocusIdx, (i) => page.takes[i].label)}
            className="mt-12 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2 min-[480px]:gap-x-2 min-[810px]:mt-14 min-[810px]:justify-start"
          >
            {page.takes.map((t, i) => {
              const on = i === takeIdx;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={t.label}
                  tabIndex={focusIdx === i ? 0 : -1}
                  onClick={() => selectTake(i)}
                  className="group inline-flex items-center gap-2 rounded-full px-2.5 py-1.5 font-mono text-[12px] uppercase tracking-[0.14em] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-2 focus-visible:ring-offset-night min-[480px]:px-3.5"
                  style={{
                    color: on ? "#fff" : "rgba(255,255,255,0.5)",
                    background: on ? "rgba(255,255,255,0.06)" : "transparent",
                  }}
                >
                  {/* No glyph — the pulse mark was retired sitewide 2026-07-03 (read as
                      a tacky sound-bar icon). Text color + pill background carry the
                      active state on their own. */}
                  <span className="transition-opacity group-hover:opacity-100" style={{ opacity: on ? 1 : 0.85 }}>
                    {t.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <span aria-live="polite" className="sr-only">{announce}</span>

        <audio
          ref={audioRef}
          src={take.src}
          preload="none"
          onPlay={() => { playingRef.current = true; setPlaying(true); kick(); }}
          onPause={() => { playingRef.current = false; setPlaying(false); }}
          onEnded={() => {
            playingRef.current = false;
            setPlaying(false);
            progressRef.current = 0;
            paint(0);
            if (!reducedRef.current) { afterglowRef.current = 1; kick(); }
          }}
          onTimeUpdate={(e) => {
            const a = e.currentTarget;
            if (a.duration) progressRef.current = a.currentTime / a.duration;
            paint(progressRef.current); // also the reduced-motion path (no rAF)
          }}
        />
      </section>
    </Reveal>
  );
}
