import { img } from "@/lib/content";
import { Eyebrow, Reveal } from "@/components/primitives";

export type FeatureCardProps = {
  label: string;
  title: string;
  body: string;
  image: string;
  tall?: boolean;
  /**
   * Per-page tint: a CSS color the card's gradient wash is built from
   * (live site tints cards amber on agent-canvas, green on insights, purple on voice).
   */
  tint?: string;
};

/** Large rounded media card: centered mono label + heading + copy over a tinted gradient, UI capture below. */
export function FeatureCard({ label, title, body, image, tall = false, tint }: FeatureCardProps) {
  return (
    <Reveal className="h-full">
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10"
        style={{ background: tint ? `linear-gradient(180deg, color-mix(in oklab, ${tint} 26%, transparent), rgba(0,0,0,.25) 70%)` : "rgba(0,0,0,.2)" }}>
        <div className="flex flex-col items-center p-7 text-center min-[810px]:p-9">
          <Eyebrow className="text-fog" dot={tint ?? "var(--color-ember)"} style={{ fontSize: 12 }}>{label}</Eyebrow>
          <h3 className="mt-5 font-display text-[30px] font-light leading-[1.25] text-white">{title}</h3>
          <p className="mt-3 max-w-[52ch] text-[14px] font-light leading-[1.5] text-fog">{body}</p>
        </div>
        <div className={`relative mx-3 mb-3 flex-1 overflow-hidden rounded-xl ${tall ? "min-h-[460px]" : "min-h-[320px]"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image.startsWith("http") ? image : img(image)} alt={title} loading="lazy" className="absolute inset-0 size-full object-cover object-top" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[40%] bg-gradient-to-t from-black/70 to-transparent" />
        </div>
      </div>
    </Reveal>
  );
}
