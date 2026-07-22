"use client";

import { useEffect, useState } from "react";

/**
 * Fixed reading-progress chrome for long-form articles: a thin bar across the
 * top of the viewport tracking scroll depth, plus a "READING NN%" mono
 * indicator in the top-right that appears once the reader starts scrolling.
 */
export function ReadingProgress() {
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0);
      setVisible(window.scrollY >= 200);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[70]">
        <div className="h-[3px] bg-night transition-[width] duration-150 ease-out" style={{ width: `${progress}%` }} />
      </div>
      <p
        aria-hidden="true"
        className={`pointer-events-none fixed right-5 top-4 z-[70] font-mono text-[10px] uppercase tracking-wide text-night transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0"}`}
      >
        Reading {String(Math.round(progress)).padStart(2, "0")}%
      </p>
    </>
  );
}
