import type { ReactNode } from "react";

export type TickerProps = { items: ReactNode[]; mono?: boolean; speed?: number };

/** Infinite horizontal ticker (multilingual greetings, workflow loops, transcript chips). Pure CSS. */
export function Ticker({ items, mono = false, speed = 35 }: TickerProps) {
  const row = [...items, ...items, ...items];
  return (
    <div className="marquee overflow-hidden" style={{ maskImage: "linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)", WebkitMaskImage: "linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)" }}>
      <div className="marquee-track flex w-max items-center gap-14 py-6" style={{ animationDuration: `${speed}s` }}>
        {row.map((it, i) => (
          <div key={i} className={`flex-none ${mono ? "font-mono text-[12px] uppercase tracking-wide" : ""}`}>{it}</div>
        ))}
      </div>
    </div>
  );
}
