"use client";

import { useEffect, useRef, useState } from "react";
import { OCEAN_GL_OPTS, buildOceanGL, deleteOceanGL, renderOcean, type OceanGL } from "@/lib/ocean-paint";

type NavX = Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };

// One dead session is enough: if the ocean ever proves too slow beside the orb,
// remember that for the rest of the visit and stay on the CSS bed.
const KILL_KEY = "mel-hero-ocean-off";

/**
 * HeroOcean: the procedural dusk ocean behind the homepage hero ("the surface
 * from below"). A single-pass WebGL2 shader (lib/ocean-paint) does the light;
 * one soft inline-SVG whale drifts by on the compositor thread. Graduated from
 * the /voices-lab study (AmbientOceanGL, retired 2026-07-03) and keeps its
 * hygiene: deferred mount (in-view + idle, after the orb's warmup), ~30fps
 * throttle, paused offscreen/hidden, and SKIPPED on phones / save-data /
 * low-mem / reduced-motion / no-WebGL2, where the static CSS bed
 * (.hero-ocean__bed) is the design. New here: a slow-frame kill switch. If the
 * first stretch of frames can't hold pace beside the orb, the canvas retires to
 * the bed for the rest of the session (sessionStorage), because the ocean is
 * decor and the orb is the product.
 */
export function HeroOcean() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<OceanGL | null>(null);
  const ctxRef = useRef<WebGL2RenderingContext | null>(null);
  const rafRef = useRef(0);
  const flowRef = useRef(0);
  const fadeRef = useRef(0);
  const lastTsRef = useRef(0);
  const drawTsRef = useRef(0);
  const inViewRef = useRef(true);
  const frameCntRef = useRef(0);
  const slowCntRef = useRef(0);

  const [reduced, setReduced] = useState(true);  // SSR/first paint = still (CSS bed)
  const [wide, setWide] = useState(false);
  const [lite, setLite] = useState(false);
  const [hasGL, setHasGL] = useState(true);
  const [killed, setKilled] = useState(false);   // slow-frame kill switch (session-sticky)
  const [show, setShow] = useState(false);       // deferred mount of the canvas
  const [ready, setReady] = useState(false);     // fade the canvas in over the bed
  const [lost, setLost] = useState(false);       // WebGL context lost: bed shows, await restore

  const skip = reduced || !wide || lite || !hasGL || killed;

  // capabilities (live)
  useEffect(() => {
    const rmq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wmq = window.matchMedia("(min-width: 810px)");
    const sync = () => { setReduced(rmq.matches); setWide(wmq.matches); };
    sync();
    rmq.addEventListener?.("change", sync); wmq.addEventListener?.("change", sync);
    try { setKilled(sessionStorage.getItem(KILL_KEY) === "1"); } catch { /* storage denied: run */ }
    const nav = navigator as NavX;
    const c = nav.connection;
    setLite(!!c?.saveData || /(^|-)([23]g)$/i.test(c?.effectiveType ?? "") || (typeof nav.deviceMemory === "number" && nav.deviceMemory < 4));
    try {
      const p = document.createElement("canvas").getContext("webgl2") as WebGL2RenderingContext | null;
      setHasGL(!!p);
      p?.getExtension("WEBGL_lose_context")?.loseContext(); // release the probe from the context budget
    } catch { setHasGL(false); }
    return () => { rmq.removeEventListener?.("change", sync); wmq.removeEventListener?.("change", sync); };
  }, []);

  // Defer the canvas mount to idle. The hero is in view on load by definition,
  // so an IntersectionObserver adds nothing here; idle lands the ocean AFTER
  // the orb's expensive warmup frames.
  useEffect(() => {
    if (skip) return;
    // rIC and setTimeout ids come from separate counters — cancel with the matching API
    // only (clearTimeout(ricHandle) can kill an unrelated timer that shares the number).
    const ric = typeof window.requestIdleCallback === "function";
    const handle = ric
      ? window.requestIdleCallback(() => setShow(true), { timeout: 1500 })
      : (window.setTimeout(() => setShow(true), 250) as unknown as number);
    return () => { if (ric) window.cancelIdleCallback(handle); else window.clearTimeout(handle); };
  }, [skip]);

  // build the GL renderer + run the loop
  useEffect(() => {
    if (!show || skip) return;
    const canvas = canvasRef.current; const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const gl = canvas.getContext("webgl2", OCEAN_GL_OPTS) as WebGL2RenderingContext | null;
    if (!gl) { setHasGL(false); return; }
    const st = buildOceanGL(gl);
    if (!st) { setHasGL(false); return; }
    ctxRef.current = gl; glRef.current = st;
    setLost(false); // a fresh build is never lost; clears a stale flag from a prior loss

    const size = () => {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      // crisp up to DPR 1.6, long edge capped so 4K never allocates a huge buffer
      const scale = Math.min(window.devicePixelRatio || 1, 1.6), cap = 2560;
      let bw = Math.round(w * scale), bh = Math.round(h * scale);
      const long = Math.max(bw, bh);
      if (long > cap) { const k = cap / long; bw = Math.round(bw * k); bh = Math.round(bh * k); }
      if (canvas.width !== bw || canvas.height !== bh) { canvas.width = Math.max(1, bw); canvas.height = Math.max(1, bh); }
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(wrap);

    const draw = (now: number) => {
      rafRef.current = 0;
      if (!inViewRef.current || !glRef.current) return;
      const gap = lastTsRef.current ? (now - lastTsRef.current) / 1000 : 0;
      const dt = Math.min(0.05, gap);
      lastTsRef.current = now;
      // Kill switch: sample the first ~72 in-view frames. A rAF gap over 48ms
      // means the whole page (orb included) can't hold even ~20fps; if a third
      // of the sample is that slow, retire the ocean for this session.
      if (frameCntRef.current < 72 && gap > 0) {
        frameCntRef.current++;
        if (gap > 0.048) slowCntRef.current++;
        if (frameCntRef.current >= 72 && slowCntRef.current >= 24) {
          try { sessionStorage.setItem(KILL_KEY, "1"); } catch { /* best effort */ }
          setKilled(true);
          return;
        }
      }
      flowRef.current += dt * 0.35;                                     // stately drift, slower than the lab
      fadeRef.current += (1 - fadeRef.current) * Math.min(1, dt / 2.0); // ~2s materialize
      if (now - drawTsRef.current >= 32) {                              // ~30fps throttle
        drawTsRef.current = now;
        renderOcean(glRef.current, canvas.width, canvas.height, flowRef.current, fadeRef.current);
        if (!ready && fadeRef.current > 0.02) setReady(true);
      }
      rafRef.current = requestAnimationFrame(draw);
    };
    const kick = () => { if (!rafRef.current && inViewRef.current) rafRef.current = requestAnimationFrame(draw); };

    // pause offscreen (scrolled past the hero) / tab hidden
    const io = new IntersectionObserver(([e]) => {
      inViewRef.current = e.isIntersecting;
      if (e.isIntersecting) { lastTsRef.current = 0; kick(); }
      else if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
    }, { threshold: 0.01 });
    io.observe(wrap);
    const onVis = () => { if (document.hidden) { if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; } } else { lastTsRef.current = 0; kick(); } };
    document.addEventListener("visibilitychange", onVis);

    // Context loss: hide the canvas so the always-present CSS bed shows (the
    // canvas is opaque, alpha:false, so a lost buffer would composite as a flat
    // rectangle), but KEEP the canvas + listeners + ctxRef mounted so onRestored
    // can rebuild. No restore watchdog like the orb has: a lost ocean degrading
    // to the designed bed is an acceptable permanent fallback.
    const onLost = (e: Event) => { e.preventDefault(); glRef.current = null; if (rafRef.current) cancelAnimationFrame(rafRef.current); rafRef.current = 0; setLost(true); };
    const onRestored = () => { const g = ctxRef.current; if (!g || g.isContextLost()) return; const st2 = buildOceanGL(g); if (st2) { glRef.current = st2; setLost(false); lastTsRef.current = 0; kick(); } };
    canvas.addEventListener("webglcontextlost", onLost, false);
    canvas.addEventListener("webglcontextrestored", onRestored, false);

    kick();
    return () => {
      ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost, false);
      canvas.removeEventListener("webglcontextrestored", onRestored, false);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      if (glRef.current) deleteOceanGL(glRef.current);
      glRef.current = null;
      ctxRef.current?.getExtension("WEBGL_lose_context")?.loseContext();
      ctxRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, skip]);

  return (
    <div ref={wrapRef} aria-hidden className={`hero-ocean ${ready && !lost ? "is-ready" : ""}`}>
      {/* The bed: SSR first paint, the whole design on skipped devices, and the
          permanent fallback if GL is missing or dies. The canvas fades in over it. */}
      <div className="hero-ocean__bed" />

      {!skip && <canvas ref={canvasRef} className="hero-ocean__canvas" />}

      {/* One distant whale, a slow traverse on the compositor thread. Present in
          front of the light because a body in the water occludes the rays. */}
      {!skip && (
        <svg className="hero-ocean__whale" viewBox="0 0 220 110" preserveAspectRatio="xMidYMid meet">
          <g fill="#081619"><ellipse cx="118" cy="56" rx="84" ry="27" /><path d="M50,56 C28,38 12,32 2,26 C11,43 11,51 2,70 C12,58 30,55 50,56 Z" /><path d="M150,80 C150,92 158,101 168,107 C162,89 160,82 148,76 Z" /></g>
        </svg>
      )}
    </div>
  );
}
