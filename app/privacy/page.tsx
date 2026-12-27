import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { site } from "@/lib/content";
import { privacy } from "@/lib/privacy";
import { Reveal, Container, Grid, SectionMarker } from "@/components/primitives";

export const metadata: Metadata = pageMeta({
  title: "Privacy policy",
  description: "How Mel collects, uses, and protects your information.",
  path: "/privacy",
});

/**
 * /privacy. Minimal: a calm header, then a tight definition list, one line per topic, on a
 * single readable column. Still covers the standard bases. Content in lib/privacy.ts (its own
 * file, clear of concurrent content.ts edits). Shared Nav + Footer come from app/layout.tsx.
 */
export default function PrivacyPage() {
  return (
    <main className="bg-night">
      <section data-nav-theme="dark" className="relative bg-night pt-40 pb-28 text-white">
        <Container>
          <Grid>
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
              <SectionMarker no="01" label="Privacy" />
            </Reveal>
            <Reveal delay={60} className="col-span-4 mt-10 sm:col-span-8 lg:col-span-8">
              <h1 className="display-3">Privacy policy</h1>
              <p className="mt-3 font-mono text-[12px] uppercase tracking-[0.12em] text-white/55">Last updated {privacy.updated}</p>
              <p className="mt-6 measure text-fog">{privacy.intro}</p>
            </Reveal>
          </Grid>

          <Grid className="mt-12">
            <dl className="col-span-4 border-t border-white/10 sm:col-span-8 lg:col-span-9">
              {privacy.items.map((it) => (
                <div key={it.term} className="grid gap-x-8 gap-y-1 border-b border-white/10 py-5 sm:grid-cols-[11rem_1fr]">
                  <dt className="font-mono text-[12px] uppercase tracking-[0.12em] text-white/55">{it.term}</dt>
                  <dd className="measure text-[15px] leading-relaxed text-fog">{it.def}</dd>
                </div>
              ))}
              <div className="grid gap-x-8 gap-y-1 border-b border-white/10 py-5 sm:grid-cols-[11rem_1fr]">
                <dt className="font-mono text-[12px] uppercase tracking-[0.12em] text-white/55">Contact</dt>
                <dd>
                  <a href={site.contactMailto} className="text-[15px] text-white underline underline-offset-4 transition hover:text-fog">
                    {site.contactEmail}
                  </a>
                </dd>
              </div>
            </dl>
          </Grid>
        </Container>
      </section>
    </main>
  );
}
