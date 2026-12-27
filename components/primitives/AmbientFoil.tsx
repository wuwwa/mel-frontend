"use client";

import { useEffect, useRef, useState } from "react";
import { FOIL_GL_OPTS, buildFoilGL, deleteFoilGL, renderFoil, type FoilGL } from "@/lib/foil-paint";

type NavX = Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };

/**
 * AmbientFoil: the procedural iridescent band that closes the homepage. A
 * drop-in sibling of AmbientVideo with no src — it replaces
 * /assets/videos/home/footer-ambient.mp4, a 9 MB clip inherited from the giga.ai
 * asset mirror, with a single-pass WebGL2 shader (lib/foil-paint). The band and
 * the veil over it are unchanged; only what fills the band is new.
 *
 * Hygiene follows HeroOcean, minus the parts that band does not need. Deferred
 * mount (an IntersectionObserver, since unlike the hero this band starts far
 * below the fold), ~30fps throttle, paused offscreen and on a hidden tab, and
 * SKIPPED on phones / save-data / low-mem / reduced-motion / no-WebGL2, where the
 * static CSS bed (.foil-band__bed) is the design.
 *
 * No slow-frame kill switch, unlike the ocean. That switch exists because the
 * ocean runs BESIDE the orb and has to yield to it; by the time a visitor has
 * scrolled this band into view the orb is long offscreen and paused, so this
 * shader never competes with the product for frames.
 */
export function AmbientFoil({ className = "" }: { className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<FoilGL | null>(null);
  const ctxRef = useRef<WebGL2RenderingContext | null>(null);
  const rafRef = useRef(0);
  const flowRef = useRef(0);
  const lastTsRef = useRef(0);
  const drawTsRef = useRef(0);
  const inViewRef = useRef(false);

  const [reduced, setReduced] = useState(true);  // SSR/first paint = still (CSS bed)
  const [wide, setWide] = useState(false);
  const [lite, setLite] = useState(false);
  const [hasGL, setHasGL] = useState(true);
  const [show, setShow] = useState(false);       // deferred mount of the canvas
  const [ready, setReady] = useState(false);     // fade the canvas in over the bed
  const [lost, setLost] = useState(false);       // WebGL context lost: bed shows, await restore

  const skip = reduced || !wide || lite || !hasGL;

  // capabilities (live)
  useEffect(() => {
    const rmq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wmq = window.matchMedia("(min-width: 810px)");
    const sync = () => { setReduced(rmq.matches); setWide(wmq.matches); };
    sync();
    rmq.addEventListener?.("change", sync); wmq.addEventListener?.("change", sync);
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

  // Mount the canvas only once the band is near the viewport. This one starts at
  // the very bottom of a long page, so a visitor who never scrolls there pays
  // nothing: no context, no compile, no frames.
  useEffect(() => {
    if (skip || show) return;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setShow(true); }, { rootMargin: "300px 0px", threshold: 0.01 });
    io.observe(wrap);
    return () => io.disconnect();
  }, [skip, show]);

  // build the GL renderer + run the loop
  useEffect(() => {
    if (!show || skip) return;
    const canvas = canvasRef.current; const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const gl = canvas.getContext("webgl2", FOIL_GL_OPTS) as WebGL2RenderingContext | null;
    if (!gl) { setHasGL(false); return; }
    const st = buildFoilGL(gl);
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
      const dt = Math.min(0.05, lastTsRef.current ? (now - lastTsRef.current) / 1000 : 0);
      lastTsRef.current = now;
      flowRef.current += dt;                       // real seconds: the shader's rates are tuned in them
      if (now - drawTsRef.current >= 32) {         // ~30fps throttle
        drawTsRef.current = now;
        renderFoil(glRef.current, canvas.width, canvas.height, flowRef.current);
        if (!ready) setReady(true);
      }
      rafRef.current = requestAnimationFrame(draw);
    };
    const kick = () => { if (!rafRef.current && inViewRef.current) rafRef.current = requestAnimationFrame(draw); };

    // pause offscreen / tab hidden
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
    // can rebuild. A lost band degrading to the designed bed is an acceptable
    // permanent fallback, so there is no restore watchdog.
    const onLost = (e: Event) => { e.preventDefault(); glRef.current = null; if (rafRef.current) cancelAnimationFrame(rafRef.current); rafRef.current = 0; setLost(true); };
    const onRestored = () => { const g = ctxRef.current; if (!g || g.isContextLost()) return; const st2 = buildFoilGL(g); if (st2) { glRef.current = st2; setLost(false); lastTsRef.current = 0; kick(); } };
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
      if (glRef.current) deleteFoilGL(glRef.current);
      glRef.current = null;
      ctxRef.current?.getExtension("WEBGL_lose_context")?.loseContext();
      ctxRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, skip]);

  return (
    <div ref={wrapRef} aria-hidden className={`foil-band ${ready && !lost ? "is-ready" : ""} ${className}`}>
      {/* The bed: SSR first paint, the whole design on skipped devices, and the
          permanent fallback if GL is missing or dies. The canvas fades in over it. */}
      <div className="foil-band__bed" />
      {!skip && <canvas ref={canvasRef} className="foil-band__canvas" />}
    </div>
  );
}
