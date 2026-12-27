import Link from "next/link";
import Logo from "./Logo";
import { site } from "@/lib/content";
import { Container, Grid } from "@/components/primitives";

/** Mel footer — a lean COMPANY block, not a nav copy (2026-07-14, user: the old Voice/Engine
 *  link columns just repeated the nav). Left: just the mark (the catchphrase under it was cut
 *  2026-07-15, user; the descriptor line went 2026-07-14). Right: the single contact mark.
 *  Fine print below carries the entity and copyright. Light variant; on the field grid so it lines
 *  up with the page above; no top hairline — the pre-footer white bleeds straight in. */
export default function Footer() {
  // The bundled build (the studio app inside the Docker image) draws its own one-line
  // foot; the site's white company footer under a full-viewport instrument reads as a
  // second page. Same mechanism as Nav — set only by scripts/build-bundled.mjs.
  if (process.env.NEXT_PUBLIC_MEL_BUNDLED === "1") return null;
  return (
    <footer data-nav-theme="light" className="bg-white pb-10 pt-20 text-night">
      <Container>
        <Grid className="gap-y-10 pb-16">
          {/* identity — just the mark now (catchphrase cut 2026-07-15, user) */}
          <div className="col-span-4 sm:col-span-8 lg:col-span-6">
            <Logo />
          </div>
          {/* The one contact mark — not a link-column mirror of the nav. It was the bare
              address until 2026-07-26; it now points at /contact, where the form and that
              same address both live (owner: link the new page, "just in the footer"). Still
              ONE mark: keeping the mailto beside it would rebuild the link column that was cut
              in July, and would put two ways to say the same thing in a lean company block.
              The CONTACT eyebrow over it was cut 2026-08-01, the day after the mark became a
              button: with an address the eyebrow was label + value, but a control names its
              own action, so the column stacked two mono-uppercase lines saying the same thing
              twice. */}
          <div className="col-span-4 sm:col-span-8 lg:col-span-3 lg:col-start-10">
            {/* A CONTROL, not a caption (owner, 2026-08-01: "this should be a button"). It was
                `text-sm` body copy with only a hover-opacity change — black on white, no
                underline, no border, the same size and weight as the copyright line below it,
                so the footer's one action had no affordance at all and read as a caption under
                its own label.
                THE SHAPE IS /request's DOOR, inverted for the light ground: the same border +
                mono + uppercase + tracking that `contact.setup.openStudio` uses. It is NOT a
                `.pill` — the "Ask about the work" pills were retired 2026-07-03 when the site
                stopped asking, and a filled marketing pill in the company footer is the "soft
                CTA reads cheap" failure that the 2026-07-26 copy pass fixed in words. This
                gives the mark a border, not a voice. The copy is untouched. */}
            <Link
              href={site.contactCta.href}
              className="inline-block border border-black/20 px-6 py-3 font-mono text-[12px] uppercase tracking-[0.12em] text-night transition hover:border-black/50"
            >
              {site.contactCta.label}
            </Link>
          </div>
        </Grid>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-black/10 pt-8 text-sm text-ash">
          <p>{site.copyright}</p>
        </div>
      </Container>
    </footer>
  );
}
