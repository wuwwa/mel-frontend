"use client";

import { useEffect, useRef, type ReactNode } from "react";

export type RevealProps = { children: ReactNode; delay?: number; className?: string };

/**
 * Fade-up entrance wrapper. Animates each element in as it scrolls into view
 * (IntersectionObserver, one-shot), so the page feels alive as you move down it
 * rather than firing every reveal at load before the reader gets there. Anything
 * already in the initial viewport reveals immediately. Honors reduced-motion by
 * showing instantly. `delay` staggers siblings; `className="reveal-lg"` gives
 * the hero's larger 0.7s/16px rise.
 */
export function Reveal({ children, delay = 0, className = "" }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduce = typeof window !== "undefined"
      && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { el.classList.add("visible"); return; }

    // Already in (or above) the viewport on load → reveal on the next frame. The double-rAF lets
    // the hidden styles paint first so the fade-up transition plays. The timeout is a SAFETY NET:
    // rAF is paused on a hidden/backgrounded tab and can be starved on a heavy page (the orb's WebGL
    // loop + the hero ocean), and — unlike the scroll path below — this branch has no fallback, so
    // without it an in-view element can get stuck invisible (the hero and an in-view-on-load orb
    // take THIS path: that's the "circle sometimes doesn't load"). add("visible") is idempotent,
    // so the net never double-fires or suppresses the normal transition.
    const inViewNow = el.getBoundingClientRect().top < window.innerHeight * 0.92;
    if (inViewNow) {
      const id = requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("visible")));
      const t = window.setTimeout(() => el.classList.add("visible"), 250);
      return () => { cancelAnimationFrame(id); clearTimeout(t); };
    }

    // Otherwise reveal as it scrolls in. A small POSITIVE bottom margin triggers
    // the fade-up just before the element enters, so it's never seen blank — and
    // a scroll listener is a safety net in case the observer lags on a heavy page
    // (44 reveals + the canvas RAF), so content can never get stuck hidden.
    const show = () => { el.classList.add("visible"); io.disconnect(); window.removeEventListener("scroll", onScroll); };
    const onScroll = () => { if (el.getBoundingClientRect().top < window.innerHeight * 0.95) show(); };
    const io = new IntersectionObserver(([e], obs) => { if (e.isIntersecting) { el.classList.add("visible"); obs.disconnect(); window.removeEventListener("scroll", onScroll); } }, { rootMargin: "0px 0px 8% 0px", threshold: 0.01 });
    io.observe(el);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { io.disconnect(); window.removeEventListener("scroll", onScroll); };
  }, []);

  return <div ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}
