"use client";

import { useEffect, useRef, type ReactNode } from "react";

export type RevealProps = { children: ReactNode; delay?: number; className?: string; appear?: boolean };

/**
 * Fade-up entrance wrapper. Animates each element in as it scrolls into view
 * (IntersectionObserver, one-shot), so the page feels alive as you move down it
 * rather than firing every reveal at load before the reader gets there. Anything
 * already in the initial viewport reveals immediately. Honors reduced-motion by
 * showing instantly. `delay` staggers siblings; `className="reveal-lg"` gives
 * the hero's larger 0.7s/16px rise.
 *
 * `appear={false}` renders already revealed — no entrance at all, from the first
 * paint. For remounts that are STATE swaps, not arrivals (the 02 range section
 * re-keys on a persona turn): the entrance belongs to scrolling into a section
 * once, and replaying it on a swap reads as a page reload.
 */
export function Reveal({ children, delay = 0, className = "", appear = true }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Pre-revealed (appear={false}): the className already carries `visible`; the
    // add() is just belt-and-braces, and no observers are wired at all. Mount-time
    // decision, deliberately not reactive — callers change it only across remounts.
    if (!appear) { el.classList.add("visible"); return; }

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
    // appear is a mount-time decision (see above) — re-running on a flip is unwanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={ref} className={`reveal ${appear ? "" : "visible"} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}
