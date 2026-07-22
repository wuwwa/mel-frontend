"use client";

import { useEffect, useRef } from "react";

type NavX = Navigator & { connection?: { saveData?: boolean } };

/**
 * Decorative ambient loop that only downloads and decodes while ON SCREEN. A bare
 * `<video autoPlay loop>` starts fetching at page load and keeps a decoder running for
 * the whole visit — even scrolled far away — which taxes exactly the machines that can
 * least afford it. Here an IntersectionObserver drives playback instead: play() on
 * approach (200px early, so a frame is up before the strip enters), pause() when gone.
 * Muted looping video may autoplay without a gesture, so play() never needs one.
 *
 * Two "hold still" signals are honored: a reduced-motion visitor gets no motion, and a
 * save-data (metered) visitor spends no bytes on decor. In either case we never observe
 * or play — `preload="none"` means the clip is not even fetched, and the poster frame is
 * the whole picture. The markup is identical either way, so this client-only gate carries
 * no hydration risk.
 */
export function AmbientVideo({ src, poster, className = "" }: { src: string; poster?: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const save = !!(navigator as NavX).connection?.saveData;
    if (reduce || save) return; // hold the poster, fetch nothing
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void v.play().catch(() => { /* decode/policy hiccup — stays on the poster */ });
      else v.pause();
    }, { rootMargin: "200px 0px", threshold: 0.01 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  // poster keeps a real frame up before decode / if autoplay is policy-blocked (never a black box)
  return <video ref={ref} className={className} src={src} poster={poster} muted loop playsInline preload="none" aria-hidden />;
}
