import type { CSSProperties, ReactNode } from "react";

export type EyebrowProps = {
  children: ReactNode;
  style?: CSSProperties;
  /** Accent color of the pulse mark. Defaults to the ember orange used across the site. */
  dot?: string;
  className?: string;
};

/** Mono uppercase label with a small waveform "pulse" mark (see .eyebrow::before in
 *  globals.css — it replaced the old colored dot) — appears above every section heading. */
export function Eyebrow({ children, dot = "var(--color-ember)", className = "", style }: EyebrowProps) {
  return (
    <p className={`eyebrow ${className}`} style={{ ["--dot" as string]: dot, ...style }}>{children}</p>
  );
}
