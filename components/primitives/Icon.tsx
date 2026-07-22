import type { ReactNode } from "react";

const paths: Record<string, ReactNode> = {
  tune: <path d="M3 6h12M19 6h2M3 12h2M9 12h12M3 18h12M19 18h2M15 4v4M5 10v4M15 16v4" />,
  policy: <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6ZM14 2v6h6M9 15l2 2 4-4" />,
  copilot: <path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2L12 3ZM19 16l.7 2.1L22 19l-2.3.9L19 22l-.7-2.1L16 19l2.3-.9L19 16Z" />,
  chart: <path d="M3 17l6-6 4 4 8-8M21 7v6h-6" />,
  spark: <path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.8 2.8M16.2 16.2L19 19M19 5l-2.8 2.8M7.8 16.2L5 19" />,
  loop: <path d="M21 12a9 9 0 1 1-9-9M21 3v6h-6M9 12l2 2 4-4" />,
  wave: <path d="M3 10v4M7 7v10M11 4v16M15 7v10M19 10v4" />,
  pulse: <path d="M2 12h3l3-8 4 16 3-8h7" />,
  bolt: <path d="M13 2L4.9 12.6h6L11 22l8.1-10.6h-6L13 2Z" />,
  canvas: <path d="M4 4h7v7H4V4ZM13 4h7v7h-7V4ZM4 13h7v7H4v-7ZM13 13h7v7h-7v-7Z" />,
  bulb: <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.4 1 2.3h6c0-.9.4-1.8 1-2.3A7 7 0 0 0 12 2Z" />,
  globe: <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM2 12h20M12 2c2.5 2.6 4 6.1 4 10s-1.5 7.4-4 10c-2.5-2.6-4-6.1-4-10s1.5-7.4 4-10Z" />,
  lock: <path d="M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1ZM8 11V7a4 4 0 0 1 8 0v4M12 15v3" />,
  cursor: <path d="M4 4l7.1 16 2.2-6.7L20 11.1 4 4ZM13.3 13.3L19 19" />,
  play: <path d="M7 4l13 8-13 8V4Z" />,
  // the clipboard pair, for copy affordances: front sheet + the back sheet peeking out
  copy: <path d="M10 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM6 16H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1" />,
  check: <path d="M20 6L9 17l-5-5" />,
};

export type IconProps = { name: string; size?: number; className?: string; style?: React.CSSProperties };

/** Inline stroke icon from the site's small icon set. Unknown names fall back to "spark". */
export function Icon({ name, size = 18, className = "", style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden="true">
      {paths[name] ?? paths.spark}
    </svg>
  );
}
