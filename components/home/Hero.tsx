import { home, asset, site, srcSet } from "@/lib/content";
import { Reveal, Container, Grid, SectionMarker } from "@/components/primitives";
import { MoodPlayer } from "./MoodPlayer";

export function Hero() {
  const h = home.hero;
  return (
    <section id="voice" data-nav-theme="dark" className="hero relative flex min-h-[100svh] flex-col overflow-hidden bg-black text-white">
      <div aria-hidden className="absolute inset-0 z-0">
        <div className="hero-ocean__bed absolute inset-0" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={asset(h.bg)}
          srcSet={srcSet(asset(h.bg), h.bgWidths, h.bgFullWidth)}
          sizes="100vw"
          alt=""
          aria-hidden
          fetchPriority="high"
          className="absolute inset-0 size-full object-cover object-center min-[810px]:brightness-[0.85]"
        />
        <div className="hero__veil absolute inset-0" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-b from-transparent to-black" />
      </div>

      <Container className="hero__copy relative z-10 flex flex-col justify-end">
        <Grid>
          <Reveal className="col-span-4 sm:col-span-8 lg:col-span-7">
            <SectionMarker no="00" label={site.name} />
          </Reveal>
          <Reveal className="reveal-lg col-span-4 mt-10 sm:col-span-8 lg:col-span-11">
            <h1 className="display-1 text-balance text-white">
              {h.h1[0]}<br />{h.h1[1]}
            </h1>
          </Reveal>
          <Reveal delay={120} className="reveal-lg col-span-4 mt-5 sm:col-span-6 sm:col-start-3 lg:col-span-4 lg:col-start-9">
            <p className="text-base leading-normal text-white/80">{h.sub}</p>
          </Reveal>
        </Grid>
      </Container>

      <div className="hero__sky">
        <MoodPlayer voice={home.voice} />
      </div>
    </section>
  );
}
