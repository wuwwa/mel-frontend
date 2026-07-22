import Logo from "./Logo";
import { site } from "@/lib/content";
import { Container, Grid } from "@/components/primitives";

/** Mel footer — a lean COMPANY block, not a nav copy (2026-07-14, user: the old Voice/Engine
 *  link columns just repeated the nav). Left: just the mark (the catchphrase under it was cut
 *  2026-07-15, user; the descriptor line went 2026-07-14). Right: the single contact mark.
 *  Fine print below carries the entity and copyright. Light variant; on the field grid so it lines
 *  up with the page above; no top hairline — the pre-footer white bleeds straight in. */
export default function Footer() {
  return (
    <footer data-nav-theme="light" className="bg-white pb-10 pt-20 text-night">
      <Container>
        <Grid className="gap-y-10 pb-16">
          {/* identity — just the mark now (catchphrase cut 2026-07-15, user) */}
          <div className="col-span-4 sm:col-span-8 lg:col-span-6">
            <Logo />
          </div>
          {/* the one contact mark — labelled, not a link-column mirror of the nav */}
          <div className="col-span-4 sm:col-span-8 lg:col-span-3 lg:col-start-10">
            <p className="mb-3 font-mono text-[12px] uppercase tracking-[0.12em] text-ash">{site.contactLabel}</p>
            <a href={site.contactMailto} className="inline-block text-sm transition hover:opacity-60">{site.contactEmail}</a>
          </div>
        </Grid>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-black/10 pt-8 text-sm text-ash">
          <p>{site.copyright}</p>
        </div>
      </Container>
    </footer>
  );
}
