import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { contactPage, site, asset } from "@/lib/content";
import { Reveal, Container, Grid, SectionMarker, WordmarkSignoff } from "@/components/primitives";
import { ContactReel } from "@/components/contact/ContactReel";
import { MessageForm } from "@/components/contact/MessageForm";

export const metadata: Metadata = pageMeta({
  title: "Contact",
  description: "Get in touch with Mel. Name, email, message. A person reads it and answers by email.",
  path: "/contact",
});

/**
 * /contact (2026-07-26, owner: "the contact form should be its own page"). The general door:
 * Name, Email, Message, Send.
 *
 * NOT a second copy of /request beat 02, which asks for one specific thing (the voice on this
 * site) with one email field and is owner-approved as it stands. Both post to the same
 * endpoint and the same inbox; `source` carries the path so the two are told apart there.
 *
 * THE ARMATURE is /request's, column for column: marker on the field grid, headline and the
 * one action stacked in the left six, a portrait reel in the right. The band around the
 * fields is the install command's own frame (see components/contact/MessageForm), and the
 * reel is the same ContactReel at the same 0.75x that both beats of /request use, so the two
 * pages read as one spread used twice. The clip is the owner's, added 2026-07-26.
 *
 * Copy in lib/content.ts `contactPage`. Shared Nav + Footer come from app/layout.tsx.
 *
 * REACHED FROM THE FOOTER (2026-07-26, owner: "just in the footer"). The footer's one contact
 * mark was the bare address and is now "Send a message" pointing here, which is why this page
 * carries the address itself. Not in the nav, deliberately.
 */
export default function ContactPage() {
  return (
    <main className="bg-night">
      <section data-nav-theme="dark" className="relative bg-night pt-40 text-white">
        <Container>
          <Grid>
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
              <SectionMarker no="01" label={contactPage.eyebrow} />
            </Reveal>
          </Grid>
          <Grid className="mt-10 items-start">
            {/* left: the headline, then the one action */}
            <Reveal delay={60} className="col-span-4 sm:col-span-8 lg:col-span-6">
              <h1 className="display-1 text-balance">{contactPage.title}</h1>
              {/* Reveal wraps the form so the band's hairlines inherit the .cmd-rule draw,
                  exactly as the install command's do on /request (the animation hangs off
                  .reveal.visible). */}
              <div className="mt-14 lg:mt-16">
                <Reveal delay={100}>
                  <MessageForm />
                </Reveal>
                {/* The direct address, for anyone who would rather not use a form. It sits
                    under the form's own note, at that footnote scale, and it is here because
                    the footer stopped printing the address on 2026-07-26 — the footer mark is
                    a link to this page now, so this is the only copy left on the site outside
                    /privacy. Label + address, no prose. */}
                <Reveal delay={160}>
                  <div className="mt-10">
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/55">
                      {contactPage.direct.k}
                    </p>
                    <p className="mt-3 border-t border-white/10 pt-4">
                      <a
                        href={site.contactMailto}
                        className="font-mono text-[13px] text-white underline underline-offset-4 transition hover:text-white/60"
                      >
                        {site.contactEmail}
                      </a>
                    </p>
                  </div>
                </Reveal>
              </div>
            </Reveal>
            {/* right: the reel, in /request's own reel slot, on the same component at the same
                0.75x — once through on scroll-in, hover loops, poster only under
                reduced-motion / save-data. NO base-fade: /request beat 01 fades a dark
                cinematic frame into the night because its clip ends on bright grass, and this
                one is night at every edge already.
                The frame keeps the clip's NATIVE 464x832 instead of the 4:5 the other two
                reels use. A ~1:1.79 portrait inside a 4:5 box is cropped to its middle, which
                throws away the height of the building — the one thing the shot is about.
                (Was 28/55 for tower-night, the 448x880 clip this replaced on 2026-08-01;
                same principle, different native ratio. See contactPage.video in content.ts.)
                FOUR columns from col 9 (owner 2026-08-01: "the video should be bigger... they
                feel too far apart"). It was three from col 10, which left THREE empty columns
                between the form and the reel — at this page's width that gap read as a split
                rather than a spread, and the tall narrow frame read as a swatch. Widening and
                starting one column earlier fixes both with one move: the frame grows ~35% and
                the channel between the columns drops to two. The right edge stays flush with
                the container the way every other spread's does. (The earlier "slightly
                smaller" call, owner 2026-07-26, was against a full six-column frame; three
                columns overshot it.)
                Slowed to 0.6x here, passed explicitly rather than changed in the component:
                0.75 is also /request's rate on both of its beats, and that page is settled. */}
            <Reveal delay={140} className="col-span-4 mt-14 sm:col-span-8 lg:col-span-4 lg:col-start-9 lg:mt-0">
              <div className="overflow-hidden rounded-2xl ring-1 ring-white/10">
                <ContactReel
                  src={asset(contactPage.video.src)}
                  poster={asset(contactPage.video.poster)}
                  rate={0.6}
                  className="aspect-[29/52] w-full object-cover"
                />
              </div>
            </Reveal>
          </Grid>
        </Container>

        {/* Poster sign-off — the same dissolve into the footer that /request and /studio use. */}
        <WordmarkSignoff className="mt-24" />
      </section>
    </main>
  );
}
