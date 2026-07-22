"use client";

import { useEffect, useRef } from "react";

type NavX = Navigator & { connection?: { saveData?: boolean } };

/**
 * The /contact reel. Unlike the always-looping AmbientVideo, this plays through ONCE when it
 * scrolls into view, then rests on its final frame. Hovering (pointer intent) makes it loop for
 * as long as the pointer stays; on leave it finishes the current pass and settles again. Muted +
 * playsInline so it autoplays without a gesture; `preload="none"` + poster keep a real frame up
 * and fetch nothing until it is actually needed.
 *
 * `rate` < 1 slows the drift so the short clip breathes over a longer beat (default 0.75, so
 * ~5.2s becomes ~7s). The one forward pass is the whole experience for touch / keyboard / no-hover
 * visitors; hover-loop is a pure pointer enhancement layered on top, never the only way in.
 *
 * Reduced-motion / save-data visitors get the poster only, and hover does nothing — the "hold
 * still" / "spend no bytes" preference wins over pointer intent. The markup is identical either
 * way, so this client-only gate carries no hydration risk.
 */
export function ContactReel({
  src,
  poster,
  className = "",
  rate = 0.75,
}: {
  src: string;
  poster?: string;
  className?: string;
  rate?: number;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const staticRef = useRef(false); // reduced-motion / save-data: never play

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const save = !!(navigator as NavX).connection?.saveData;
    if (reduce || save) {
      staticRef.current = true; // hold the poster, fetch nothing, ignore hover
      return;
    }

    v.playbackRate = rate;
    let finished = false; // the one in-view forward pass has completed
    const onEnded = () => { finished = true; }; // fires only when not looping
    v.addEventListener("ended", onEnded);

    // Play once on approach (200px early), pause when gone to free the decoder. A pass that
    // was interrupted mid-way (scrolled off before ending) resumes on return; a completed pass
    // stays at rest unless the pointer has asked it to loop.
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        if (v.loop || !finished) { v.playbackRate = rate; void v.play().catch(() => { /* decode/policy hiccup — stays on the frame */ }); }
      } else {
        v.pause();
      }
    }, { rootMargin: "200px 0px", threshold: 0.01 });
    io.observe(v);

    return () => { io.disconnect(); v.removeEventListener("ended", onEnded); };
  }, [rate]);

  const onEnter = () => {
    const v = ref.current;
    if (!v || staticRef.current) return;
    v.loop = true;
    v.playbackRate = rate;
    void v.play().catch(() => { /* already resting; harmless */ });
  };
  const onLeave = () => {
    const v = ref.current;
    if (!v || staticRef.current) return;
    v.loop = false; // let the current pass finish, then rest on the last frame
  };

  return (
    <video
      ref={ref}
      className={className}
      src={src}
      poster={poster}
      muted
      playsInline
      preload="none"
      aria-hidden
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    />
  );
}
