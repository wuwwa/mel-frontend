import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { contact, asset } from "@/lib/content";
import { Reveal, Container, Grid, SectionMarker, WordmarkSignoff } from "@/components/primitives";
import { ContactReel } from "@/components/contact/ContactReel";
import { CommandLine } from "@/components/contact/CommandLine";
import { ContactForm } from "@/components/contact/ContactForm";

export const metadata: Metadata = pageMeta({
  title: "Run Mel",
  description:
    "One line installs Mel. The voice engine ships as a single container that runs on one consumer NVIDIA GPU, entirely on your own machine. The voice heard on this site is requested by email.",
  path: "/request",
});

/**
 * /request (renamed from /contact 2026-07-19; nav said "Request", the URL now agrees).
 *
 * The flush-left spread, unchanged since 2026-07-14 and deliberately so: headline and one
 * action stacked in the left column, a short cinematic reel (two people crossing a hillside at
 * last light) in the right column with its base faded into the night. The reel plays through
 * ONCE on scroll-in and rests on its last frame; hover loops it (ContactReel), and it runs at
 * 0.75x so the short clip breathes longer. It is decorative and honors reduced-motion /
 * save-data (poster only). A 2026-07-19 poster reshape of this beat — desert-dusk wallpaper,
 * action moved to the right column — was rejected by the owner the same day. Do not
 * re-propose it; this spread is the keeper.
 *
 * WHAT CHANGED 2026-07-19: the one action in that left column used to be an email field and a
 * Send button, and the owner replied by hand with the build. It became the install command
 * itself — "cause it's an all-in-one command now. Instead of saying email ... we could just
 * put the script in that area". The image is public at wuwwa/mel and mel-voice.fly.dev/get is
 * live, so the form was gatekeeping something anyone can already run. Under the command sit
 * the minimum requirements at footnote scale (owner: "in a much smaller area").
 *
 * WHAT CHANGED 2026-07-20 — THE PAGE IS TWO BEATS AGAIN, and the form is back in the second.
 * The product decision behind it: the image that ships is the BYO edition (bring your own
 * voice). It carries the engine and no voice, and the Studio re-anchors all eight moods to one
 * clip from whoever is running it. So the voice on this site (the owner's own recordings) is
 * not inside the download, and there is something real to request again. Owner: "I want back a
 * contact form of sorts ... the narrative would be: Request for the voice model displayed on
 * this site", plus "very subtly indicate that the thing the end-user is downloading would be
 * a BYO".
 *   - The BYO indication is ONE ROW in the requirements sheet: `Voice / Your own clip, 3 to 40
 *     seconds`. A table cell has no cadence, so it cannot sound written, and a clip listed
 *     among the things you supply can only mean the image does not contain one. Nothing else
 *     on the page states it, deliberately.
 *   - Beat 01's eyebrow moved from "Request" to "Install", because the section actually
 *     holding the request is now 02. Route, nav CTA and sitemap are unchanged.
 *   - NOT LIVE YET (owner: "it hasn't shipped yet but it will"). The one-liner currently pulls
 *     the voice-baked image, so the Voice row and beat 02 must not deploy before the BYO image
 *     does. Sequencing in CONTACT-FORM.md.
 *   - The ship blocker returns with the form: NEXT_PUBLIC_CONTACT_ENDPOINT must be set at
 *     build time or every submit lands in the error branch (which does fall back to the
 *     direct address, so it degrades honestly rather than silently).
 *
 * A separate "02 / Setup" beat carried the install command for most of 2026-07-19, in several
 * shapes (bordered code box → full-width line → full-bleed black band on a white half). It was
 * cut because with the command up in 01 it was the same instruction a second time. The 02 here
 * is not a revival of it: it holds no command, no spec table and no instruction.
 *
 * STILL PARKED, restorable in one render each: contact.setup.title ("Run it.", the display
 * headline the old 02 used) and the bird-branch watercolor (contact.setup.video), which is now
 * the only unused image asset and is free for beat 02 if it ever wants a right column.
 *
 * Copy in lib/content.ts `contact`. The command is click-to-copy.
 */
export default function RequestPage() {
  return (
    <main className="bg-night">
      <section data-nav-theme="dark" className="relative overflow-hidden bg-night pt-40 text-white">
        <Container className="relative z-10">
          <Grid>
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
              <SectionMarker no="01" label={contact.eyebrow} />
            </Reveal>
          </Grid>
          <Grid className="mt-10 items-start">
            {/* left: the headline, then the one action — the command that used to be a form */}
            <Reveal delay={60} className="col-span-4 sm:col-span-8 lg:col-span-6">
              <h1 className="display-1 text-balance">{contact.title}</h1>
              <div className="mt-14 lg:mt-16">
                {/* Two how-to lines, deliberately QUIET (owner: "very subtle instructions").
                    Sans, not mono: everything else small on this page is mono, and mono here
                    would read as terminal output rather than someone telling you what to do.
                    An <ol> because they are ordered, but the markers stay off — visible "1./2."
                    would rebuild the numbered-step grid this page has already rejected once.
                    They sit above the command because line two points down at it. */}
                <Reveal delay={100}>
                  <ol className="mb-7 space-y-1.5 text-[13px] leading-relaxed text-white/40">
                    {contact.setup.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                </Reveal>
                <CommandLine command={contact.setup.terminal.command} copy={contact.setup.copy} />
                {/* The security note. It sits directly under the command, not with the steps
                    above it, because it is about the line you just read rather than about what
                    to do next — and because anyone who scrolls straight to the code should meet
                    it without having to look back up. Sans and dim like the steps, a size below
                    them: it is a caveat, not an instruction, and it must not compete with the
                    command. Kept off the mono scale on purpose — mono here would read as more
                    terminal output. */}
                <Reveal delay={120}>
                  <p className="mt-6 max-w-[52ch] text-[12px] leading-relaxed text-white/35">
                    {contact.setup.disclaimer}
                  </p>
                </Reveal>
                {/* The fine print as a SPEC BLOCK, not a line: the Steam system-requirements
                    shape (label column, value column) at 11px. Rows are hairline-separated so
                    the eye reads down the labels the way it does on a storefront or a datasheet.
                    The label column is a fixed 88px — wide enough for "Graphics", narrow enough
                    to leave the values a real measure inside six columns. */}
                <Reveal delay={140}>
                  <div className="mt-12">
                    <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/40">
                      {contact.setup.requirements.k}
                    </p>
                    <dl className="mt-3 border-t border-white/10 font-mono text-[11px] sm:text-[12px] [font-variant-ligatures:none]">
                      {contact.setup.requirements.rows.map((r) => (
                        <div key={r.k} className="flex gap-4 border-b border-white/10 py-2">
                          <dt className="w-[88px] shrink-0 text-white/40">{r.k}</dt>
                          <dd className="text-white/70">{r.v}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-7 font-mono text-[11px] uppercase tracking-[0.16em] text-white/40">
                      {contact.setup.recommended.k}
                    </p>
                    <dl className="mt-3 border-t border-white/10 font-mono text-[11px] sm:text-[12px] [font-variant-ligatures:none]">
                      {contact.setup.recommended.rows.map((r) => (
                        <div key={r.k} className="flex gap-4 border-b border-white/10 py-2">
                          <dt className="w-[88px] shrink-0 text-white/40">{r.k}</dt>
                          <dd className="text-white/70">{r.v}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-4 font-mono text-[11px] leading-relaxed text-white/40 sm:text-[12px]">
                      {contact.setup.download}
                    </p>
                  </div>
                </Reveal>
                {/* The second action, for someone who has already run the line. The raw address
                    used to ride alongside in ember; cut 2026-07-19 (owner) — the button already
                    goes there, so printing the URL beside it was the same fact twice, and it put
                    a third type treatment under a beat that is meant to be command + spec only. */}
                <Reveal delay={200}>
                  <div className="mt-8">
                    {/* Plain link to /studio, and that is the whole design.
                        It was http://localhost:8080/studio, which is a dead link for anyone
                        who has not installed yet. Probing for a local engine first LOOKED
                        like the fix and is not: this page is served over https, and a
                        browser will not let an https page reach http://localhost, so the
                        probe fails even on a machine that IS running Mel. Verified on the
                        deployed site 2026-07-21 with an engine live on 8080 — the button sat
                        disabled anyway. A control that can never enable is worse than a plain
                        link.
                        /studio resolves correctly in both places this page ships: on the
                        public site it is the studio page, and inside the Docker image it is
                        the console served by the container itself. */}
                    <a
                      href={contact.setup.openStudio.href}
                      className="inline-block border border-white/25 px-6 py-3 font-mono text-[12px] uppercase tracking-[0.12em] text-white transition hover:border-white/50"
                    >
                      {contact.setup.openStudio.label}
                    </a>
                  </div>
                </Reveal>
              </div>
            </Reveal>
            {/* right: a cinematic reel, its base melting into the page */}
            <Reveal delay={140} className="col-span-4 mt-14 sm:col-span-8 lg:col-span-5 lg:col-start-8 lg:mt-0">
              <div className="relative overflow-hidden rounded-2xl ring-1 ring-white/10">
                <ContactReel
                  src={asset(contact.video.src)}
                  poster={asset(contact.video.poster)}
                  className="aspect-[4/5] w-full object-cover"
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{ background: "linear-gradient(to top, rgba(20,17,15,0.72) 0%, rgba(20,17,15,0) 46%)" }}
                />
              </div>
            </Reveal>
          </Grid>

          {/* ── 02 / REQUEST ──────────────────────────────────────────────────────────────
              The beat the owner asked for on 2026-07-20: the email form is back, and what it
              requests is the voice on this site, which the BYO image does not carry. It sits
              BELOW beat 01 rather than inside it because 01's left column already runs
              headline → steps → command → disclaimer → spec sheet → button, and because the
              two are different asks; the page had ~500px of empty column under the spec sheet
              and this is what goes there.
              Five earlier beat-02 drafts were rejected for restating the install. This one
              cannot: it holds no command, no spec table and no instruction.
              It repeats 01's armature column for column (type left in six, reel right in five)
              so the page reads as one spread used twice, and the gesture is that the email
              field wears the install command's own frame: one line you copy out, one line you
              type into.
              THE REEL is the bird-branch watercolor, parked since 2026-07-19 and unused since.
              The owner pulled it out of the old 02 because a five-column portrait card beside
              a 64px command capped the line at half its measure; there is no command in this
              beat and an email address needs no measure, so that objection does not apply. It
              also stops the page emptying out down the right for its whole bottom third. One
              line to remove if this beat should be barer. */}
          <Grid className="mt-32 lg:mt-40">
            <Reveal className="col-span-4 sm:col-span-8 lg:col-span-12">
              <SectionMarker no="02" label={contact.request.eyebrow} />
            </Reveal>
          </Grid>
          <Grid className="mt-10 items-start">
            <Reveal delay={60} className="col-span-4 sm:col-span-8 lg:col-span-6">
              <h2 className="display-1 text-balance">{contact.request.title}</h2>
              {/* No setup line above the band: the owner cut it 2026-07-20, so the headline
                  drops straight into the field. Reveal wraps the form so the band's hairlines
                  inherit the .cmd-rule draw, exactly as the command's do in 01 (the animation
                  hangs off .reveal.visible). */}
              <div className="mt-14 lg:mt-16">
                <Reveal delay={100}>
                  <ContactForm />
                </Reveal>
              </div>
            </Reveal>
            {/* right: the watercolor, in 01's reel slot. NO base-fade here — 01's exists to melt a
                dark cinematic frame into the night, and the same gradient over a cream watercolor
                just muddies its grass. This one stays a clean plate. */}
            <Reveal delay={140} className="col-span-4 mt-14 sm:col-span-8 lg:col-span-5 lg:col-start-8 lg:mt-0">
              <div className="overflow-hidden rounded-2xl ring-1 ring-white/10">
                <ContactReel
                  src={asset(contact.setup.video.src)}
                  poster={asset(contact.setup.video.poster)}
                  className="aspect-[4/5] w-full object-cover"
                />
              </div>
            </Reveal>
          </Grid>
        </Container>

        {/* Poster sign-off — same dissolve-into-the-footer treatment as /studio and the subpage close. */}
        <WordmarkSignoff className="mt-24" />
      </section>
    </main>
  );
}
