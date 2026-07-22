import type { ReactNode } from "react";
import { Reveal } from "@/components/primitives";

export type SectionHeadProps = { title: ReactNode; lead?: string; light?: boolean };

/** Serif section heading with optional lead paragraph. */
export function SectionHead({ title, lead, light = false }: SectionHeadProps) {
  return (
    <div className="mx-auto max-w-[1600px] px-5 min-[810px]:px-11 pb-14 pt-24 min-[1680px]:px-5">
      <Reveal><h2 className={`h-serif max-w-[20ch] text-balance text-[clamp(2rem,4.3vw,2.75rem)] ${light ? "text-night" : "text-white"}`}>{title}</h2></Reveal>
      {lead && <Reveal delay={80}><p className={`mt-6 max-w-[60ch] text-[16px] leading-[1.5] ${light ? "text-ash" : "text-fog"}`}>{lead}</p></Reveal>}
    </div>
  );
}
