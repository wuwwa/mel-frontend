/**
 * All site copy and content data live here. Asset plumbing (the img/asset
 * helpers) lives in lib/assets.ts and is re-exported here.
 *
 * Mel is the Iris voice demonstration. Every asset is self-hosted from public/
 * (third-party items still in use are recorded separately). Mood clips live
 * in public/audio/personas (each mood's signature line) and public/audio/range
 * (one shared sentence in all eight moods — the "proves it's generative" demo).
 *
 * WHAT each clip is FOR (text + persona + the FEELING it must prove) is documented
 * in ../../docs/CLIP-BRIEF.md — read it before changing/regenerating any clip line,
 * and keep that brief and these lines in sync. Regen via scripts/regen-all.mjs.
 *
 * Copy style: plain and concrete, warm not salesy. Sentence case.
 */
export { img, asset, srcSet } from "./assets";

export const site = {
  name: "Mel",
  // The host the site is ACTUALLY served from. Two hostname bugs live in this one line's
  // history, and the rule that came out of them is: only ever name a host you have just
  // watched answer.
  //   - It was `https://mel.audio` for months. That domain has never existed — no DNS record
  //     at all — so every canonical, every og:url, the JSON-LD @id, the sitemap and
  //     robots.txt named a hostname that does not resolve, and the shipped studio page
  //     inside the Docker image carried 20 copies of it.
  //   - It then became the fly hostname, which was correct at the time.
  // Now melspeech.com (2026-07-26). VERIFIED before changing, not after: `fly certs list`
  // shows melspeech.com and www.melspeech.com both Issued, and GET https://melspeech.com/api/health
  // returned this app's own JSON. The fly hostname keeps working, so old install commands
  // and old links do not break — this only decides which host the site NAMES as itself.
  url: "https://melspeech.com",
  // NO COUNT (2026-07-26, owner: "stop with this eight moods nonsense … the capability we
  // sell is a voice with feelings … there's way more than 8 moods"). Eight is an
  // implementation number — the presets the console ships — and quoting it sells a menu
  // when the thing on offer is range. It stays in the API, the docs and the a11y roster
  // (where it describes a control a keyboard user is actually stepping through); it comes
  // out of every line that makes a CLAIM.
  // THIS IS THE LINK PREVIEW (rewritten 2026-07-26, owner: "I hate it. Not very start-upy or
  // business professional. Short and simple."). It is the one piece of copy that gets read
  // outside the site — in a Slack unfurl, an iMessage bubble, a search result — by someone
  // who has never seen the page and is deciding in two seconds whether to click. The old
  // line listed moods, then listed feelings; both spent the whole preview on register and
  // never said what the product IS. A preview answers one question: what is this thing.
  // NO "NOTHING … LEAVES IT" (2026-07-26, owner: "I literally hate this phrasing … I want to
  // move away from that direction"). The whole family — "nothing you type or hear leaves it",
  // "no audio leaves the machine", "never leaves the room" — states privacy as an ABSENCE,
  // which asks the reader to take a promise on trust and puts the idea of data escaping in
  // their head to do it. The replacement says what the engine DOES: it runs locally, on
  // hardware you can name. That is the same fact as a capability instead of a pledge, and
  // unlike a pledge the reader can check it — pull the network cable and it still works.
  // JUST SAY LOCALLY (2026-07-26, owner: "I hate that phrasing … when we can just say
  // locally. Be more modern. Just say locally. People will implicitly know."). Every long
  // form of this — "on your own machine", "on a machine you own", "entirely on", "with the
  // network off" — spends a clause explaining a word the reader already owns. "Locally" is
  // the term of art, it is shorter, and it does not sound like it is reassuring anyone.
  // NOT "VOICE-CLONING" (2026-07-26, owner: "I do NOT want to emphasize anything that says
  // voice-cloning. this is not that."). Leading with the cloning is both the wrong emphasis
  // and the wrong description of the work: the model is CSM-1B, and what makes this a thing
  // anyone can run is everything built around it. Naming the model is also the more honest
  // register — it tells a technical reader exactly what they are looking at instead of
  // selling them a capability. Owner's own phrasing for tone: "csm-1b and a bunch of quirky
  // augments to facilitate text to speech generation locally."
  description: "Local text to speech, built on CSM-1B with a pile of augments around it. Runs on one consumer GPU.",
  verification: {} as Record<string, string>,
  copyright: "© 2026 iFini Corporation",
  trustUrl: "/how-it-works",
  // The one outbound contact link. The subject frames this as a demonstration of the
  // engine, not a product enquiry — an invitation to talk about the work.
  // PLACEHOLDER ADDRESS (2026-07-19). It was hello@iris.audio, which is NOT ours —
  // iris.audio is a live site for an unrelated AI-audio company (VIPER/CLARITY, F1
  // clients), so every request mail was addressed to a stranger. Swapped to the iFini
  // Labs filler below. ifinilabs.com does not resolve today either, so mail to it
  // BOUNCES: point this at a mailbox that exists before the site takes requests.
  contactMailto: "mailto:hello@ifinilabs.com?subject=" + encodeURIComponent("About the Mel voice demonstration"),
  // The bare address. It came OUT of the footer on 2026-07-26, when the footer's one contact
  // mark became a link to /contact (`contactCta` below). It now prints on /contact itself and
  // on /privacy, and it is still the fallback the two forms show when a submit fails. (The
  // "Ask about the work" pills were retired 2026-07-03: the site stopped asking.)
  contactEmail: "hello@ifinilabs.com",
  // The footer's one contact mark, since 2026-07-26 (owner: link the new page, "just in the
  // footer"). It replaced the bare mailto rather than joining it — the footer is a lean
  // company block with ONE mark, and two would rebuild the link column that was cut in July.
  //
  // NOT "Get in touch" (owner, same day: "there needs to be a better and more professional
  // way"). Two things were wrong with it. It sat directly under an eyebrow already reading
  // CONTACT, so the block said the same thing twice in two registers; and "get in touch" is a
  // slogan, not a destination — the mark it replaced was an ADDRESS, which is the most
  // professional thing a company footer can carry, and swapping data for a soft CTA is what
  // read as cheap. This names what the page does, in the shape /studio already uses for its
  // quiet link ("Open the console"): a plain verb and the plain word for the thing. The page
  // headline stays "Get in touch." — that one is owner-supplied and it is a headline, not a
  // control.
  //
  // The CONTACT eyebrow that sat over this mark (`contactLabel`, cut 2026-08-01) fell to the
  // same doubling once the mark became a button the day before: a control names its own
  // action, so the label was the "same thing twice in two registers" problem again, one line
  // higher. The button stands alone in the column now.
  contactCta: { label: "Send a message", href: "/contact" },
  // The nav's one text action (Giga's "Sign in" slot — one short word, like live).
  // Points at the dedicated /request page (2026-07-14 as /contact; URL renamed
  // 2026-07-19 to match the label it had then). (The "Play" pill was retired
  // 2026-07-03 with the rest of the CTA chrome; /#voice stays reachable via the
  // Voice menu's "Every mood".)
  //
  // "Request" → "Install" (owner, 2026-08-01). The label now names what the page OPENS with
  // rather than what its second beat asks for: beat 01 is the install command under an
  // "Install" eyebrow, beat 02 is the voice request (see `contact` below, where the eyebrows
  // swapped on 2026-07-20 and the nav was left behind). It also drops "request" from three
  // appearances in one view to two — the count that argument was already tracking.
  // The href stays /request. Renaming the route to match would break every link already
  // shared, the fly URL, the console's caption CTA and the docs, to fix a disagreement no
  // visitor sees; the nav CTA and the marker they land on now both say Install.
  signIn: { label: "Install", href: "/request" },
  // The /how-it-works close. That page plays NO audio (its own docblock says so), so the
  // close asserts the fact, not the visitor's memory — the old "What you just heard /
  // Everything you heard…" pair narrated a listening experience a direct visitor never had
  // (the same eyebrow was already rejected on home 2026-07-09 for the same reason).
  cta: {
    eyebrow: "The demonstration",
    // "came from one voice, on one machine" until 2026-07-31: the second persona (Chel)
    // falsifies the voice count the day it plays, so the claim now counts the thing that
    // stays true — the machine (owner's pick, same pass as the cta.h2 engine rewrite).
    title: "Every clip on this site was generated on one machine.",
    // Product name "Iris" is deliberately kept OUT of visitor copy (2026-07-15, user:
    // "single name" — a cold visitor meets only "Mel"). Internally it's still the Iris
    // engine; the marketing path just says "the voice engine". Don't re-add the name here.
    // "a single cloned voice" → "one voice" (2026-07-26): same claim, without leading on the
    // cloning. Then "one voice" → "voices" (2026-07-31, the Chel pass): the engine's output
    // class, not a count — the no-count rule again, one axis over.
    copy: "Mel is a demonstration of the voice engine: voices that carry feeling, generated and played locally.",
  },
  social: { x: "#", linkedin: "#" },
  blog: { label: "Notes", href: "#", category: "Voice", categoryHref: "#" },
};

export type NavItem = { title: string; desc: string; href: string; mobileTitle?: string; badge?: string };

// One mood of the voice in the player. `src` = its one clip; `coming` marks a mood whose
// clip isn't staged yet (shown, not playable). Fields are optional so an in-progress mood
// renders without a type error. (2026-07-04: trimmed to ONE neutral, self-contained line per
// mood — the alt repertoire, the shared "same sentence" rangeSrc demo, and the memory beats
// were all cut; every line is the voice about its own world, never a companion to the listener.)
export type VoiceMood = {
  key: string; label: string; tone: string; accent: string; line: string;
  // The human name for this mood (June/Tess/…). The orb signs in as "Mel, <mood>".
  name: string;
  src?: string; coming?: boolean;
  // Where the mood sits on a calm(0)→lit-up(1) energy axis. Grounded in the backend's
  // measured arousal ordering (excited > supportive > warm > soothing; the newer
  // registers placed by their tone). Drives the orb's vertical placement (up = lit-up,
  // down = quiet) and `u_energy` resting flow.
  arousal: number;
  // The orb's horizontal placement: -1 = left, +1 = right, 0 = a vertical pole (the lit /
  // stillest extremes sit at center). Each mood's fixed (nx,ny) hit-point is derived from
  // arousal + lean — nothing is drawn.
  lean: -1 | 0 | 1;
};

// One dropdown and one direct label, no repeats: Voice points at the things you
// can HEAR; Engine goes straight to how the voice is BUILT. Engine stopped being
// a dropdown 2026-07-12 (user): both its items resolved to /how-it-works, and a
// menu with one real destination is chrome for its own sake. The roadmap stays
// reachable at #next from the page itself and the footer's Engine column.
// An entry with `items` renders as a dropdown; an entry with `href` renders as a
// direct link (Nav.tsx handles both, desktop and mobile).
export const navMenus: { label: string; items?: NavItem[]; href?: string }[] = [
  // Voice menu HIDDEN 2026-07-12 (user) — deliberately kept, not deleted: he likes
  // the nav with it and it is coming back. To restore, uncomment; Nav.tsx needs no
  // change. (The footer stopped mirroring the nav 2026-07-14 — it is now a lean company
  // block, not a link copy — so the old footer Voice column is gone; verify.mjs's homepage
  // invariant moved off "Every mood" onto the footer catchphrase.)
  // {
  //   label: "Voice",
  //   items: [
  //     { title: "Every mood", desc: "One voice in eight feelings.", href: "/#voice" },
  //     { title: "Read along", desc: "Mel reads you a page.", href: "/#read-along" },
  //   ],
  // },
  { label: "Engine", href: "/how-it-works" },
  // (A standalone /cli page lived here for a few hours on 2026-07-19 — folded into
  // /request's "Run it." beat the same day: the CLI is a moment in the run experience,
  // not a product of its own.)
];

// Studio gets its OWN top-level nav slot (a direct link, not a dropdown) — the interactive
// preview deserves direct reach, not burial in the Voice menu (user 2026-07-10). Just "Studio".
export const navStudio = { label: "Studio", href: "/studio" };

// Home is in BOTH rows. It was mobile-only on the reasoning that the desktop wordmark is
// already the way back -- true, but a wordmark is a logo and people do not read logos as
// navigation; every other destination on that bar is a word, and the way home was the only
// one that was not. On mobile it matters more, because the lockup collapses to a bare mark
// to buy the bar room, but "more" is not "only".
export const navHome = { label: "Home", href: "/" };

// The footer used to mirror the nav's Voice/Engine menus. Retired 2026-07-14 (user: "it just
// repeats the nav"): the footer is now a lean company block — identity + catchphrase + one
// contact mark + copyright — built directly in components/Footer.tsx, no link data needed.

export const home = {
  hero: {
    // No pill, no button (user 2026-07-03, the Celsius rule: the site stops asking).
    // The marquee bleeding off the hero's bottom edge says "scroll"; the orb below
    // does the inviting. The old chrome: eyebrow pill "Meet Mel: one voice, every
    // side" → /#voice, and a "Listen" play-glyph button (itself the demotion of
    // "Meet her").
    // Line 1 names the thing, line 2 names the difference (owner, 2026-07-26). It replaces
    // the metaphor pair that had carried the hero since 2026-07-01 ("A voice with a pulse." /
    // "Close enough to feel."): the headline now says plainly what Mel is — a model, run
    // locally — and spends its second line on the one claim no other local model makes.
    // Still NO persona pronoun (user 2026-07-01: drop the she/her framing here).
    // Mirrored by the verify.mjs route marker for index.html ("A local voice model");
    // update that needle if this line changes.
    h1: ["A local voice model", "with feelings."],
    // Frames Iris as a self-hosted personal agent, privacy as the hook (user 2026-07-12:
    // "self-hosted personal agent," shorter is better; trimmed to just that line 2026-07-14, user
    // — the "never leaves the room" tail dropped). The plain specs ("eight," "cloned," "graphics
    // card") stay on /how-it-works, which is allowed to state them. Mirrored by a verify.mjs
    // homepage invariant ("A self-hosted personal agent"); update that needle if this line changes.
    sub: "A self-hosted personal agent.",
    // Full-bleed image wallpaper (user 2026-07-03: restore the wallpaper — the
    // procedural HeroOcean showed only a flat painted bed wherever WebGL was gated
    // off (reduced-motion / narrow / save-data / no-WebGL2 / slow-frame kill), which
    // read as "lost wallpaper"). HeroOcean.tsx was removed; it is in git history. Swap the wallpaper
    // by overwriting public/hero-home.webp in place — the bg path stays stable.
    // Live wallpaper (user 2026-07-09): the Big Sur coast sunset. Warm ember horizon behind
    // the headline, deep-navy top for the nav; the hero scrim keeps white text legible.
    bg: "/hero-home.webp",
    // Pre-cut widths next to the 3840px master (public/hero-home-<w>.webp), served as a
    // srcset so a phone does not download the 3840px file. Re-cut them if you swap the
    // wallpaper: ffmpeg -i hero-home.webp -vf scale=<w>:-2 -quality 80 hero-home-<w>.webp
    bgWidths: [1280, 1920, 2560],
    bgFullWidth: 3840,
  },
  voice: {
    // (The /voices page and its whale-ocean YouTube ambient were retired
    // 2026-07-03.)
    // Mel greets in text on load (see `reach.whisperIdle`) — so the section frames a
    // present someone, not a gallery of moods. (Copy rule, user 2026-07-02: no "she/her"
    // in site copy — say "Mel" or keep it neutral. Voiced clip lines are exempt: they're
    // first-person and locked to generated audio.)
    // Section head for #voice (rendered in app/page.tsx). Left on the page grid
    // like every other section head; the centered seam-caption treatment read as
    // a floating label (user 2026-07-03). Plain register, same shape as
    // `longform.heading`. No lead paragraph — the orb's printed whisper takes
    // over, and the reach map stays discovered, not narrated.
    // Label from the declarative family ("The engine", "The machine") — "Say hello"
    // was an imperative, retired 2026-07-03 with the rest of the asking copy.
    eyebrow: "The voice",
    // The nameplate. With the eyebrow it reads as a placard: THE VOICE / Mel — an
    // introduction, not a setup. THREE rejected shapes before this (all 2026-07-03):
    // "Press the circle" narrated the UI; "…Go find it." commanded the visitor
    // (Celsius rule: the site doesn't ask, in buttons OR copy); "There's a voice in
    // there." still read as staging (user couldn't name why → per the pivot rule,
    // change the SHAPE, don't polish the sentence). No period: a wordmark, not a
    // statement — same register as the marquee and the /how-it-works closing mark.
    title: "Mel",
    // The SPEAKER (2026-07-31, the Chel pass): MoodPlayer's live-region strings used to
    // hardcode "Mel", which mis-attributed every line the moment a second voice existed.
    // Register swaps keep the name; a persona swap changes it — that difference is also
    // how the player tells the two turns apart.
    name: "Mel",
    // The single-orb experience ("Reach Toward Her"): where you reach maps to which side
    // answers (up = lit-up, down = quiet; left = held, right = met — from arousal+lean,
    // nothing drawn). She speaks first in text, then VOICES her greeting when you press
    // her center; each side answers with its `moods[].line` and signs in with its name.
    reach: {
      // The only text under the orb is the big serif caption (her spoken line, or the
      // on-load `whisperIdle` before she's reached). The old faint standing sub-whisper
      // ("There's more of me." / the same-zone "explore" nudge) was removed 2026-07-04 —
      // the reach stays DISCOVERED, nothing narrates it.
      whisperIdle: "…", // presence without words (user 2026-07-12; "I'm here." before that, "Reach for me." dropped 2026-07-04, Celsius: no ask); renders as the on-load caption (MoodPlayer seeds caption from this)
      // Her center / "the whole of her". `line` is voiced on the first center press (and
      // shown as the caption then); `centerLine` is the softer repeat-press reply. The
      // line is PURE PRESENCE on purpose — the printed whisperIdle already teaches the
      // reach, so her first spoken words greet you instead of narrating the UI. (It used
      // to recite the up/down instructions, duplicating the whisper on screen.)
      // greeting.wav is regenerated to match (seed 31); if you change this line, re-run
      // `node scripts/regen-all.mjs greeting.wav` then `node scripts/transcode-audio.mjs greeting`.
      greeting: {
        // THE GREETING IS CUT (owner, 2026-07-26: "I actually want to remove the first
        // line"). `line`/`src` held "Hey. I'm so glad you came. Wherever you land, I'll
        // meet you." and greeting.wav, and every first press on the orb — centre OR side —
        // was rerouted to it, so nobody heard the thing they actually reached for until
        // their second press. The first press now answers what it was: a side speaks its
        // own line, the centre reads a page.
        // public/audio/greeting/greeting.wav and its entry in scripts/regen-all.mjs are
        // both LEFT IN PLACE. The asset is ~700 KB of nothing now, but restoring the
        // greeting is a two-line change while it is there, and re-generating it is a GPU
        // job on a machine that is not always up.
        // `centerLine` survives as the centre's reply when there are no readings to
        // give — the only path left that speaks as her centre rather than reading.
        centerLine: "Got it. Anything else?",
        centerSrc: "/audio/business/burst.wav",
        signature: "Mel, every side",
      },
      // Accessibility: the orb stays one real, focusable <button>. `ariaLabel` is a TERSE
      // accessible NAME; `roster` is the longer DESCRIPTION (wired via aria-describedby in
      // MoodPlayer) — it maps the moods + the arrow-key controls, so the name stays short on
      // every refocus while the how-to is available on demand.
      ariaLabel: "Mel. Press to listen.",
      // The count SURVIVES here alone, because here it is not a claim: a keyboard user is
      // stepping through a control with exactly this many stops, and needs to know how many
      // and in what order. Everywhere the copy makes a promise, the number is gone.
      roster: "Press Enter to hear the next line. Press again, or Escape, to stop.",
    },
    restingAccents: ["#e8a23c", "#ff7a59"],
    moods: [
      { key: "warm", label: "Warm", name: "June", tone: "Everyday closeness", accent: "#e8a23c", arousal: 0.45, lean: -1,
        line: "There's a letter in the second drawer that I never sent. Every spring I take it out, read it twice, and put it back under the good scissors. I always mean to burn it. I never do. Some things you keep not to remember, but to prove you were there.",
        src: "/audio/longform/passage-letter-warm.wav" },
      { key: "supportive", label: "Supportive", name: "Tess", tone: "In your corner", accent: "#6cc04a", arousal: 0.66, lean: -1,
        line: "You were right to flag that charge. I'm reversing it now, and it should clear in three to five business days.",
        src: "/audio/business/supportive.wav" },
      { key: "playful", label: "Playful", name: "Frankie", tone: "Wry, quick", accent: "#e07ab0", arousal: 0.95, lean: 0,
        line: "I just lost an argument to a vending machine.",
        src: "/audio/personas/playful_vending_machine.wav" },
      { key: "curious", label: "Curious", name: "Remy", tone: "Wondering out loud", accent: "#4fb6c4", arousal: 0.66, lean: 1,
        line: "The strange part is that almost half of last month's new users came through a feature we nearly cut in March.",
        src: "/audio/business/curious.wav" },
      { key: "soothing", label: "Soothing", name: "Nora", tone: "Quiet, unhurried", accent: "#7aa7e8", arousal: 0.15, lean: -1,
        line: "The rain just stopped. It's gone that particular kind of quiet where all you can hear is the gutters still dripping.",
        src: "/audio/personas/soothing.wav" },
      { key: "earnest", label: "Earnest", name: "Jude", tone: "Honest, considered", accent: "#8f7ae0", arousal: 0.32, lean: 1,
        line: "Revenue came in at four point two million dollars for the quarter, up nine percent. The growth is almost all renewals, not new business.",
        src: "/audio/business/earnest.wav" },
      { key: "tenderSorrow", label: "Tender", name: "Cora", tone: "Quiet, close to grief", accent: "#6b7a99", arousal: 0.05, lean: 0,
        line: "My grandfather's coat still hangs by the door. Nobody's moved it. I think we're all still pretending he might need it.",
        src: "/audio/personas/tenderSorrow.wav" },
    ] as VoiceMood[],
  },
  // THE RANGE (2026-07-15, user: "bring back the same sentence, but 3 moods"). The proof the
  // eight-mood range folded into the orb used to carry, made explicit again — and stronger for
  // being SHORT: ONE passage read in THREE moods, the words identical, only the feeling moving.
  // Excited -> Warm -> Tender is the widest arc (arousal 0.95 / 0.45 / 0.05); a 2-3 sentence
  // passage (not a single line) so the prosody has room to actually diverge — a rush in excited,
  // a settle in warm, a held breath in tender. The passage is emotion-NEUTRAL by construction:
  // the words commit to nothing, so the feeling lives entirely in the read (that IS the proof).
  //
  // AUDIO: three clips of `sentence`, one per take, at public/audio/range/<key>.{wav,opus,m4a}
  // (wav master + transcodes, same convention as personas). They do NOT exist yet — generate on
  // the WSL pipeline (scripts/regen-all.mjs for the wavs, then scripts/transcode-audio.mjs), all
  // three from the SAME text so it's a true "same sentence" set. `ready:false` keeps the controls
  // inert (and shows "clips in production") until those nine files land; flip to true to go live.
  // If you swap `sentence` or a take, regenerate — caption==audio must hold as everywhere else.
  range: {
    eyebrow: "The range",
    // The proof, stated once — the one place a little narration earns its keep. ONE quote, four
    // contexts: the words never change, only what they MEAN.
    caption: "Same words. Four meanings.",
    sentence: "I was thinking about what you said to me earlier today.",
    // Source (2026-07-16, user): the "quote tonals" study — one context-ambivalent line read in
    // contexts where it means different things: fond = replaying something kind / confront = you
    // crossed a line / teasing = you're not living it down / wounded = that hurt. (Sparked/excited was
    // removed 2026-07-16, user; its master stays at voice-backend/listen/quote_1_sparked.wav. Dropping
    // it also retires the README's shared-reference caveat — it was excited's read that sat close to
    // teasing.) Same Mel voice, byte-identical words; the divergence rides identity-safe levers only —
    // persona timbre + terminal punctuation (... / .) + one hesitation (rate/pitch are locked, so it
    // stays ONE voice). Picks copied from voice-backend/listen/quote_N_*.wav into
    // public/audio/range/<context>.wav (see that folder's quote_tonals_README.md). Ordered by
    // descending intensity. The old refrain trio was deduped out to _backlog/range-refrain/ (reference).
    ready: true,
    // label = the CONTEXT (what that reading makes the words mean). `accent` is retained per take
    // (the persona behind it: fond→warm, confront→earnest, teasing→playful, wounded→tenderSorrow) but
    // is no longer shown — the per-chip dots were removed 2026-07-16 (user).
    // The teasing take is LABELLED "Playful" (2026-07-25, user: "Teasing" read too personal for a
    // business page). `key` and the wav filename stay `teasing` — they name the file, not the chip.
    takes: [
      { key: "fond",     label: "Fond",     accent: "#e8a23c", src: "/audio/range/fond.wav" },
      { key: "confront", label: "Confront", accent: "#8f7ae0", src: "/audio/range/confront.wav" },
      { key: "teasing",  label: "Playful",  accent: "#e07ab0", src: "/audio/range/teasing.wav" },
      { key: "wounded",  label: "Wounded",  accent: "#6b7a99", src: "/audio/range/wounded.wav" },
    ],
  },
  cta: {
    eyebrow: "Before you go",
    // "One voice. …" until 2026-07-31 (owner's pick, the Chel pass): the second persona
    // breaks the voice count, and counting the ENGINE stays true however many voices
    // arrive. Same triplet, same rhythm; only the thing counted moved.
    // ONE CLAUSE PER LINE since 2026-08-01. It was a single string, and `text-balance`
    // broke it as "One engine. One / GPU. One machine." — the cut fell inside the second
    // clause of a three-clause sentence. An array is the hero's own idiom for a headline
    // whose breaks are decided rather than measured (see home.hero.h1). Don't re-join it.
    h2: ["One engine.", "One GPU.", "One machine."],
    // Copy retired 2026-07-12 (user): the h2 now carries the whole close — the
    // one-machine fact stated flat, nothing beneath it. (The 2026-07-09 "pure
    // address" line lived here; see git history.)
    //
    // THE PORTRAIT PANEL IS GONE (2026-08-01), and portraitVideo/portraitPoster with it.
    // The panel spanned cols 7-11 under an h2 that spanned 11, so it never shared the
    // headline's row and the white beside it read as leftover rather than as composition
    // — the reasoning is in full in components/home/CtaSection.tsx. The close has no media
    // slot at all now, by design; it is the statement, the marker's exit link, and the band.
    // The night-windows loop moved to /contact (see contactPage.video), whose frame suits
    // its 464x832 better than a five-column card did. The blue-hour alternate
    // (/assets/cta-blue-hour.jpg, third-party) was deleted 2026-12; it is in git history.
    //
    // The close's one way out (owner, 2026-08-01), rendered in the SectionMarker's `meta`
    // slot — a link on the running-head rule, not a button. The label is /request's label
    // for the same door (contact.setup.openStudio): one name per thing, across surfaces.
    exit: { label: "Open Studio", href: "/studio" },
    // RETIRED 2026-07-25, and the file is GONE. Both closing bands are procedural
    // now — components/home/CtaSection.tsx and components/subpage/CtaBlock.tsx both
    // draw components/primitives/AmbientFoil.tsx (lib/foil-shader.ts), same 320px
    // strip and same veil. The clip was 9 MB of third-party footage off the giga.ai
    // asset mirror, published on every deploy because public/ is copied wholesale.
    //
    // The `video` key is deleted rather than left pointing at a missing file: with
    // the path still here, reverting either CtaBlock or CtaSection alone would have
    // shipped a band whose src 404s, with nothing to say why. To restore it, recover
    // public/assets/videos/home/footer-ambient.mp4 from git history first.
  },
};

/**
 * THE BUSINESS REGISTER — RETIRED FROM RENDER 2026-07-31 late (owner: "Let's
 * remove the business component in both. not a fan. keep chel."), one day after
 * it shipped. Nothing on the site reads this block or chel's business blocks
 * now; the data and the audio under public/audio/{business,chel}/ stay for a
 * restore (the two-axis VoiceSection is one git checkout away). Everything
 * below this line is the record as it stood.
 *
 * The same two demos, at work (the binding spec is
 * BUSINESS-QUOTES-PROPOSAL.txt, reviewed + owner-passed 2026-07-30). It lived
 * INSIDE section 01 as a register toggle (owner, same day: "by default it would
 * be the business side, but there should be a toggle that switches. All of it
 * should happen within 01 / The voice") — see components/home/VoiceSection.tsx.
 * A /business route was built first and retired the same day; /#business is
 * the deep link that replaces it. The two sides are Business / Personal —
 * see the `sides` comment below for the naming history.
 *
 * THE RUN LANDED (2026-07-31): 21/21 clips, 20 verify-clean + the Readback on
 * its ear gate (reports: voice-backend/results/business-set/; every sidecar
 * checked against the lines below at wiring). FLIPPED ON (owner, 2026-07-31:
 * "Flip them on"): all seven sides + the neutral centre are wired under
 * public/audio/business/ and `ready` is true — the toggle is live and
 * `default` lands visitors on Business. Still dark: the RANGE (its staged
 * sentence has no audio — see the note on `range`), the readings (no surface;
 * reads deliberately empty), the Readback (ear gate) and the burst (no
 * surface). Transcodes pending set-wide; the player falls back to wav.
 * THE FLIP, when the clips land:
 *   1. wavs under public/audio/business/ (+ transcodes)
 *   2. range.ready -> true, business.ready -> true (the toggle goes live and
 *      `default` lands visitors on the Business side)
 *   3. owner calls: where the Readback + burst clips live (doc, family B1b),
 *      whether the engine link shares the 01 meta row or moves to 02, and the
 *      two PARKED LINES below.
 * Parked for the flip (from the buyer review; the toggle design has no
 * lead-paragraph slot — the section keeps home's "no lead paragraph" law):
 *   scope:  "Mel speaks English today."
 *   verify: "Every clip on this page is transcript-verified."
 */
export const business = {
  // The toggle's two labels. "At work / At home" came first (owner: "actually
  // genius but it's just not presentable in a business sense" — and bare Home
  // would collide with the nav's Home). "Personal" followed and was retired
  // the same day (owner: "has unintentional meaning" — beside first-person
  // lines like the coat and the letter, PERSONAL reads intimate in the wrong
  // way). "Everyday" names what that register is — the house, the kitchen,
  // the peach — and is already house vocabulary (warm's tone: "Everyday
  // closeness"). Plain nouns, not vendor mode names ("Assistant" /
  // "Conversational"). The KEYS stay business/personal — the key names the
  // thing, the chip names the presentation (the teasing/Playful precedent).
  sides: { business: "Business", personal: "Everyday" },
  // `ready` flips the toggle live on the deployed site AND lets `default` take
  // effect — an unready business side would be a silent orb (caption == audio).
  // TRUE since 2026-07-31 (owner: "Flip them on") — all seven sides + centre
  // wired and verify-clean.
  ready: true,
  // The landing register. Was "business" (owner 2026-07-30: "by default it
  // would be the business side"); REVERSED 2026-07-31 (owner: "Again, Mel
  // Everyday should be first.") — visitors land on Everyday, Business is one
  // press away, and /#business still deep-links straight to the business side
  // (the sales link is unaffected).
  default: "personal" as "business" | "personal",
  voice: {
    // Same placard shape as home: THE VOICE / Mel, for business — no period, a
    // wordmark. Echoes the toggle's label (one name per register on one screen —
    // the console's engine/backend lesson); "Mel, at work" retired with the
    // At-work label 2026-07-30.
    eyebrow: "The voice",
    title: "Mel, for business",
    name: "Mel", // the speaker (see home.voice.name) — same voice, different register
    reach: {
      whisperIdle: "…",
      greeting: {
        // The business centre is the PLAIN READ — the neutral ninth persona, the
        // thing a buyer actually deploys (doc: "THE MISSING REGISTER"). With
        // `reads` empty below, every centre press speaks this line; that is the
        // doc's proposed answer to its open question 4. To put the three pages
        // at the centre instead, add entries to longformBreath.reads — the
        // component then prefers pages and this line goes silent (home behavior).
        centerLine: "This is the plain read. Everything else is the same voice, given a direction.",
        centerSrc: "/audio/business/center.wav",
        signature: "Mel, plain read",
      },
      ariaLabel: "Mel. Press to listen.",
      // Descending arousal, same order rule as home's roster. Deliberately does
      // NOT inherit home's stale "After the greeting" clause (flagged 2026-07-30;
      // the greeting was cut 07-26).
      roster: "Use the arrow keys to move between Mel's registers: up for the lit ones, down for the calm ones, left and right for the range between. Press Enter to hear the selected register, Home for the plain read at Mel's center, Escape to stop. This control has seven stops: offer, support, insight, welcome, briefing, walkthrough, and apology.",
    },
    // The three business pages (release note, policy, module) were staged here with
    // /audio/business/longform/*.wav paths that never existed, and no surface renders
    // them (reads is empty). Removed 2026-12; the transcripts are in git history.
    longform: { pages: [] as { key: string; title: string; transcript: string; takes: { key: string; src: string }[] }[] },
    longformBreath: { reads: [] as { pageKey: string; takeKey: string }[] },
    // Seven sides (excited SKIPPED, owner 2026-07-30). Same keys, accents,
    // arousal and lean as home.voice.moods — one colour per register across
    // surfaces; only label and line change. Labels are JOB NOUNS; `name` repeats
    // the label because no human names sign a business page (both 2026-07-30
    // reviews, independently: invented staff read as fake team members). `tone`
    // reuses the home register descriptors verbatim — same side of the voice,
    // same name for it. Files are named by KEY, not label (the teasing/Playful
    // precedent: the key names the file, not the chip).
    moods: [
      { key: "playful",      label: "Offer",       name: "Offer",       tone: "Wry, quick",            accent: "#e07ab0", arousal: 0.82, lean: 1,
        line: "Everything in the winter collection is thirty percent off through Sunday. No code needed, it comes off at checkout.",
        src: "/audio/business/playful.wav" },
      { key: "supportive",   label: "Support",     name: "Support",     tone: "In your corner",        accent: "#6cc04a", arousal: 0.66, lean: -1,
        line: "You were right to flag that charge. I'm reversing it now, and it should clear in three to five business days.",
        src: "/audio/business/supportive.wav" },
      { key: "curious",      label: "Insight",     name: "Insight",     tone: "Wondering out loud",    accent: "#4fb6c4", arousal: 0.58, lean: 1,
        line: "The strange part is that almost half of last month's new users came through a feature we nearly cut in March.",
        src: "/audio/business/curious.wav" },
      { key: "warm",         label: "Welcome",     name: "Welcome",     tone: "Everyday closeness",    accent: "#e8a23c", arousal: 0.45, lean: -1,
        line: "Welcome back. We've put you in the corner room on the third floor, the quiet one you liked last spring.",
        src: "/audio/business/warm.wav" },
      { key: "earnest",      label: "Briefing",    name: "Briefing",    tone: "Honest, considered",    accent: "#8f7ae0", arousal: 0.32, lean: 1,
        line: "Revenue came in at four point two million dollars for the quarter, up nine percent. The growth is almost all renewals, not new business.",
        src: "/audio/business/earnest.wav" },
      { key: "soothing",     label: "Walkthrough", name: "Walkthrough", tone: "Quiet, unhurried",      accent: "#7aa7e8", arousal: 0.15, lean: -1,
        line: "Find the field called API key, paste your key, then save your changes. You can take your time with this screen.",
        src: "/audio/business/soothing.wav" },
      { key: "tenderSorrow", label: "Apology",     name: "Apology",     tone: "Quiet, close to grief", accent: "#6b7a99", arousal: 0.05, lean: 0,
        line: "Checkout was down for an hour and a half. It was our mistake, and we've changed the release process that let it happen.",
        src: "/audio/business/tenderSorrow.wav" },
    ] as VoiceMood[],
  },
  // The burst (doc B1b, adopted 2026-07-30; generated verify-clean, wired
  // 2026-07-31): staged audio with NO SURFACE yet — where it lives on the
  // page is an owner call at the flip.
  burst: { line: "Got it. Anything else?", src: "/audio/business/burst.wav" },
  // The business range (doc family B2): same proof shape as home's — one
  // sentence, four registers. ready:false keeps the chips inert with the
  // "in production" mark until the tonal-study picks land.
  // GENERATED + WIRED 2026-07-31 (results/business-set/04-results-line.md):
  // 4/4 verify clean; words byte-identical across takes, punctuation is the
  // lever (! / . / … / mid-line …) — the personal-range precedent, so the one
  // displayed sentence holds caption == audio at the word level. Identity
  // note from the report: thrilled 0.691 and grim 0.634 sit under the 0.76
  // floor; re-rolls lost the register and were rejected — the EAR owns the
  // final call, and the honest fix if it drifts is per-mood source
  // recordings (the standing P0), not more re-rolls.
  // THE SENTENCE (seventh pass, 2026-07-31 — owner: "Something short."): the
  // most famous suspense sentence in the language, four words, and "in"
  // commits to nothing — every register resolves it. Renders as ONE clean
  // serif line under the caption (the long candidates wrapped). Feasibility
  // at ~1.5s: the registers ride pitch/attack more than pause structure —
  // expected same-text pause correlation among calm takes (the 0.838
  // precedent), but the burst clip proved real prosody on a two-word turn
  // and the meters separated even the 6-word B-side on pitch. MOODS (owner
  // opened the set, fifth pass): thrilled rides the excited persona (skipped
  // as an orb side, back in through the range), deadpan rides neutral, wary
  // rides curious, grim rides tender-sorrow.
  // LINEAGE: plan-change (dread leak) -> account-update (corporate) -> the
  // decision moment (solemn) -> break-room cake (sitcom prop) -> the
  // package-tracking stare (ten words, still not short enough) -> this.
  // The decision line stays the B-SIDE ("We've gone over everything, and
  // we've made a decision about your account."); if it wins the ear, relabel
  // the chips toward its natural four (gentle / neutral / firm / regretful)
  // and re-key the files — caption == audio either way.
  range: {
    eyebrow: "The range",
    caption: "Same words. Four meanings.",
    sentence: "The results are in.",
    ready: true,
    takes: [
      { key: "thrilled", label: "Thrilled", accent: "#ff7a59", src: "/audio/business/range/thrilled.wav" },
      // provisional accent — the neutral persona has no colour of its own yet
      { key: "deadpan",  label: "Deadpan",  accent: "#a8b0ba", src: "/audio/business/range/deadpan.wav" },
      { key: "wary",     label: "Wary",     accent: "#4fb6c4", src: "/audio/business/range/wary.wav" },
      { key: "grim",     label: "Grim",     accent: "#6b7a99", src: "/audio/business/range/grim.wav" },
    ],
  },
};

/**
 * CHEL — THE SECOND VOICE (2026-07-31). A second persona on the same engine,
 * showcased in section 01 through the NAMEPLATE PAIR (owner-picked from three
 * options, same day): the placard title itself becomes the control — Mel / Chel
 * in the display serif, active name white, other dim — and pressing the dim name
 * runs the PERSONA TURN: every printed word holds still, the orb gathers and
 * relights into Chel's palette and paint DNA, and Chel re-speaks the line Mel
 * just said. Same words, different voice — the cloning pitch performed, not
 * stated. (The register turn is the mirror grammar: words move, voice holds.)
 *
 * TWO REGISTERS since the same evening. The business roster came first
 * (voice-backend results/business-set/05-chel-set.md: FINAL, 24/25 verify-clean,
 * identity sims 0.80–0.92 — stronger than Mel's own business run) and lives in
 * `voice`/`range` below; the EVERYDAY set (listen/chel-everyday: 16/16
 * verify-clean, sims 0.748–0.884) landed hours later and lives in `everyday`.
 * Both registers speak Mel's LINES byte-identically — that identity is what
 * makes the words-hold turn honest in either register (caption == audio
 * survives the voice swap because the caption doesn't change). While
 * chel.everyday.ready is false, EVERYDAY dims inert during Chel (grey-out, the
 * console law — the pair keeps both words and its height, no layout jump); once
 * it flips, the register pair is live for both speakers and the two axes are
 * fully symmetric.
 *
 * THE ACCENTS are Mel's side hues through one uniform OKLCH transform (hue −14°,
 * chroma ×0.88, lightness −0.02 — scratch script, 2026-07-31): the eight-sided
 * wheel keeps its SHAPE and only its temperature moves, so a side is still
 * recognisably itself and the orb is recognisably someone else. This deliberately
 * bends "one colour per side across surfaces" one step: colour now names the
 * (persona × side) pair. The paint DNA (design) is the second identity channel:
 * calmer flow, matte sheen, a little tooth — the business voice's handwriting.
 *
 * NO PROVENANCE LINE (owner, 2026-07-31, asked directly): the site says nothing
 * about whose voice Chel is. Do not add one without the owner.
 * FLIPPED LIVE 2026-07-31, same night (first deploy went out dark behind these
 * flags pending an ear-pass; owner: "i dont see chel" — that was the flip call,
 * both registers at once). The /studio "same voice" lead and page description
 * were reworded in the same pass — see studio.hero.
 * BUSINESS RETIRED FROM RENDER hours later with Mel's (owner: "remove the
 * business component in both … keep chel") — `voice`, `burst` and `range` below
 * are unrendered records now; chel.everyday is the voice the site plays.
 */
export const chel = {
  name: "Chel",
  ready: true,
  voice: {
    eyebrow: "The voice",
    // Name-only: in nameplate mode the qualifier lives in the register pair alone
    // (the pair IS the title's third line). Kept for the not-ready branch's types;
    // never rendered beside a bright BUSINESS as "Chel, for business" would be.
    title: "Chel",
    name: "Chel",
    // The orb's second handwriting — same material, different hand (see the block
    // comment). seed decorrelates the motion so even the resting flow is Chel's own.
    design: { seed: 2.6, flowScale: 0.86, warpAmp: 0.8, swirl: 0, anchorSpread: 1, orbitSpeed: 0.9, sheen: 0.78, petals: 0, lobe: 0, grain: 0.12, dim: 0 },
    reach: {
      whisperIdle: "…",
      greeting: {
        // The same plain read, in Chel's voice (chel-set: Chel_neutral-center.wav,
        // verify-clean). Identical words to business.voice — see the block comment.
        centerLine: "This is the plain read. Everything else is the same voice, given a direction.",
        centerSrc: "/audio/chel/center.wav",
        signature: "Chel, plain read",
      },
      ariaLabel: "Chel. Press to listen.",
      roster: "Use the arrow keys to move between Chel's registers: up for the lit ones, down for the calm ones, left and right for the range between. Press Enter to hear the selected register, Home for the plain read at Chel's center, Escape to stop. This control has seven stops: offer, support, insight, welcome, briefing, walkthrough, and apology.",
    },
    // The three business pages in Chel's voice were staged here with
    // /audio/chel/longform/*.wav paths that were never shipped, and no surface renders
    // them (reads is empty). Removed 2026-12; the transcripts are in git history.
    longform: { pages: [] as { key: string; title: string; transcript: string; takes: { key: string; src: string }[] }[] },
    longformBreath: { reads: [] as { pageKey: string; takeKey: string }[] },
    // Same seven sides, same keys, labels, lines, arousal and lean as
    // business.voice.moods — only the accents (the relit wheel) and the files move.
    // Files named by KEY (the teasing/Playful precedent).
    moods: [
      { key: "playful",      label: "Offer",       name: "Offer",       tone: "Wry, quick",            accent: "#c97cba", arousal: 0.82, lean: 1,
        line: "Everything in the winter collection is thirty percent off through Sunday. No code needed, it comes off at checkout.",
        src: "/audio/chel/playful.wav" },
      { key: "supportive",   label: "Support",     name: "Support",     tone: "In your corner",        accent: "#8eb034", arousal: 0.66, lean: -1,
        line: "You were right to flag that charge. I'm reversing it now, and it should clear in three to five business days.",
        src: "/audio/chel/supportive.wav" },
      { key: "curious",      label: "Insight",     name: "Insight",     tone: "Wondering out loud",    accent: "#58b0ae", arousal: 0.58, lean: 1,
        line: "The strange part is that almost half of last month's new users came through a feature we nearly cut in March.",
        src: "/audio/chel/curious.wav" },
      { key: "warm",         label: "Welcome",     name: "Welcome",     tone: "Everyday closeness",    accent: "#e59757", arousal: 0.45, lean: -1,
        line: "Welcome back. We've put you in the corner room on the third floor, the quiet one you liked last spring.",
        src: "/audio/chel/warm.wav" },
      { key: "earnest",      label: "Briefing",    name: "Briefing",    tone: "Honest, considered",    accent: "#747ed5", arousal: 0.32, lean: 1,
        line: "Revenue came in at four point two million dollars for the quarter, up nine percent. The growth is almost all renewals, not new business.",
        src: "/audio/chel/earnest.wav" },
      { key: "soothing",     label: "Walkthrough", name: "Walkthrough", tone: "Quiet, unhurried",      accent: "#69a6d5", arousal: 0.15, lean: -1,
        line: "Find the field called API key, paste your key, then save your changes. You can take your time with this screen.",
        src: "/audio/chel/soothing.wav" },
      { key: "tenderSorrow", label: "Apology",     name: "Apology",     tone: "Quiet, close to grief", accent: "#61768e", arousal: 0.05, lean: 0,
        line: "Checkout was down for an hour and a half. It was our mistake, and we've changed the release process that let it happen.",
        src: "/audio/chel/tenderSorrow.wav" },
    ] as VoiceMood[],
  },
  // Staged audio with no surface, like business.burst (chel-set: the winning re-roll,
  // 1.76 s, sim 0.829 — the under-floor first take stayed in the backend).
  burst: { line: "Got it. Anything else?", src: "/audio/chel/burst.wav" },
  // The business range in Chel's voice — same sentence, same chips, same accents
  // (the chips name TAKES, not the speaker; the orb's wheel is where the persona
  // shows). 4/4 verify-clean (05-chel-set.md).
  range: {
    eyebrow: "The range",
    caption: "Same words. Four meanings.",
    sentence: "The results are in.",
    ready: true,
    takes: [
      { key: "thrilled", label: "Thrilled", accent: "#ff7a59", src: "/audio/chel/range/thrilled.wav" },
      { key: "deadpan",  label: "Deadpan",  accent: "#a8b0ba", src: "/audio/chel/range/deadpan.wav" },
      { key: "wary",     label: "Wary",     accent: "#4fb6c4", src: "/audio/chel/range/wary.wav" },
      { key: "grim",     label: "Grim",     accent: "#6b7a99", src: "/audio/chel/range/grim.wav" },
    ],
  },
  // THE EVERYDAY REGISTER (2026-07-31 evening, listen/chel-everyday — 16/16
  // verify-clean). The full Mel-everyday surface set in Chel's voice: all eight
  // sides (excited returns — its 0.748 sim sits under the 0.76 floor, the Mel
  // thrilled/grim precedent: the ear owns the final call), the centre, the three
  // reading pages in their shipped registers, and the four quote-tonal range
  // takes. Lines, labels, tones, arousal/lean: home.voice verbatim (see the
  // block comment). Its own `ready` so the two registers can flip independently.
  everyday: {
    ready: true, // flipped with chel.ready, 2026-07-31 (see the block comment)
    voice: {
      eyebrow: "The voice",
      title: "Chel", // name-only, as chel.voice — the register pair carries the qualifier
      name: "Chel",
      restingAccents: ["#f07778", "#c97cba"],
      // KEEP IDENTICAL to chel.voice.design — one handwriting per persona; the
      // registers differ in words, never in paint.
      design: { seed: 2.6, flowScale: 0.86, warpAmp: 0.8, swirl: 0, anchorSpread: 1, orbitSpeed: 0.9, sheen: 0.78, petals: 0, lobe: 0, grain: 0.12, dim: 0 },
      reach: {
        whisperIdle: "…",
        greeting: {
          centerLine: "Got it. Anything else?",
          centerSrc: "/audio/chel/burst.wav",
          signature: "Chel, every side",
        },
        ariaLabel: "Chel. Press to listen.",
        // Mel's everyday roster shape WITHOUT the stale "After the greeting" clause
        // (flagged 2026-07-30; the greeting was cut 07-26 — the business roster set
        // this precedent). The count survives here alone: a control description.
        roster: "Press Enter to hear the next line. Press again, or Escape, to stop.",
      },
      moods: [
        { key: "warm", label: "Warm", name: "Warm", tone: "Everyday closeness", accent: "#e59757", arousal: 0.45, lean: -1,
          line: "There's a letter in the second drawer that I never sent. Every spring I take it out, read it twice, and put it back under the good scissors. I always mean to burn it. I never do. Some things you keep not to remember, but to prove you were there.",
          src: "/audio/chel/everyday/longform/passage-letter-warm.wav" },
        { key: "supportive", label: "Supportive", name: "Supportive", tone: "In your corner", accent: "#8eb034", arousal: 0.66, lean: -1,
          line: "You were right to flag that charge. I'm reversing it now, and it should clear in three to five business days.",
          src: "/audio/chel/supportive.wav" },
        { key: "playful", label: "Playful", name: "Playful", tone: "Wry, quick", accent: "#c97cba", arousal: 0.95, lean: 0,
          line: "I just lost an argument to a vending machine.",
          src: "/audio/chel/everyday/playful.wav" },
        { key: "curious", label: "Curious", name: "Curious", tone: "Wondering out loud", accent: "#58b0ae", arousal: 0.66, lean: 1,
          line: "The strange part is that almost half of last month's new users came through a feature we nearly cut in March.",
          src: "/audio/chel/curious.wav" },
        { key: "soothing", label: "Soothing", name: "Soothing", tone: "Quiet, unhurried", accent: "#69a6d5", arousal: 0.15, lean: -1,
          line: "The rain just stopped. It's gone that particular kind of quiet where all you can hear is the gutters still dripping.",
          src: "/audio/chel/everyday/soothing.wav" },
        { key: "earnest", label: "Earnest", name: "Earnest", tone: "Honest, considered", accent: "#747ed5", arousal: 0.32, lean: 1,
          line: "Revenue came in at four point two million dollars for the quarter, up nine percent. The growth is almost all renewals, not new business.",
          src: "/audio/chel/earnest.wav" },
        { key: "tenderSorrow", label: "Tender", name: "Tender", tone: "Quiet, close to grief", accent: "#61768e", arousal: 0.05, lean: 0,
          line: "My grandfather's coat still hangs by the door. Nobody's moved it. I think we're all still pretending he might need it.",
          src: "/audio/chel/everyday/tenderSorrow.wav" },
      ] as VoiceMood[],
    },
    // The quote-tonals range in Chel's voice — home.range's sentence, labels and
    // accents (the chips name TAKES; the teasing/Playful label precedent holds).
    range: {
      eyebrow: "The range",
      caption: "Same words. Four meanings.",
      sentence: "I was thinking about what you said to me earlier today.",
      ready: true,
      takes: [
        { key: "fond",     label: "Fond",     accent: "#e8a23c", src: "/audio/chel/everyday/range/fond.wav" },
        { key: "confront", label: "Confront", accent: "#8f7ae0", src: "/audio/chel/everyday/range/confront.wav" },
        { key: "teasing",  label: "Playful",  accent: "#e07ab0", src: "/audio/chel/everyday/range/teasing.wav" },
        { key: "wounded",  label: "Wounded",  accent: "#6b7a99", src: "/audio/chel/everyday/range/wounded.wav" },
      ],
    },
  },
};

/**
 * /how-it-works — CUT TO TWO BEATS + the close (owner, 2026-07-19 evening: "the
 * engine page is all over the place ... cut the rest ... keep it extremely high
 * level"). The page is now: the one fact, the roadmap, the demonstration close.
 * Everything that explained a mechanism is gone (the hero lead + mini trio, the
 * "check" exhibit, the prose ledger): explanatory copy is what read as AI. What
 * remains is names and statuses.
 *
 * The roadmap is the INDUSTRY-STANDARD phase timeline (owner: "some really
 * popular industry standard way to show ETA / Timelines ... name them phases or
 * even products"): four phases on one progress line, each a name plus a status
 * word and nothing else. No dates are invented; statuses
 * mirror docs/ROADMAP.md and the 2026-07-19 container ship. When the backend
 * moves, update `roadmap.phases` (state: done → the line has passed it,
 * current → the pulse sits here, ahead → hollow).
 * Copy law (user, 2026-07-03): no em dashes, anywhere, ever.
 */
export const howItWorks = {
  // MONOCHROME since 2026-08-01: the owner picked "night, no color" from a four-variant
  // comparison (amber as-was, white, ember, light paper ground). This accent only feeds the
  // Roadmap; the drawn line and done nodes render in this white against the 0.16 dim rail.
  // Known tradeoff, accepted with the pick: if a phase becomes `current` again, its pulse
  // and status word render in this same white, so IN PROGRESS gets no color glow.
  accent: "rgba(255,255,255,0.85)",
  // 01 — the one fact, alone over the door wash. The lead paragraph and the
  // three minis were cut 2026-07-19 (owner: "cut the rest"); the headline and
  // the image ARE the section.
  hero: {
    label: "The engine",
    title: "The whole voice runs on one graphics card.",
    // The deep-night frame (blue door onto a moonlit coast), masked into the
    // night bg so the headline stays crisp. Same file since 2026-07-09.
    bg: "/hiw-hero-wash.webp",
  },
  // 02 — the roadmap. THE OWNER'S LIST, verbatim, 2026-08-01: Research, Longform,
  // Locally hosted, Cloud, Conversational. NAMES AND STATUSES ONLY ("the less
  // words the better") — descs are gone entirely, which is where the 2026-07-19
  // call ("extremely high level ... name them phases or even products") landed
  // all along. Two desc styles died on the way: clipped comma-pairs ("Any mood,
  // one identity" — five identical two-beat fragments, the chip grammar of the
  // middot ban with a comma for the dot) read as template, and the plain-sentence
  // rewrite that replaced them for a day was still more words than the line
  // needs. Don't add a third style; add nothing.
  roadmap: {
    label: "Roadmap",
    // THE ONLY ROADMAP ON THE SITE as of 2026-07-26 (/studio's near-copy drifted within a
    // day and was deleted). If a phase's status changes, it changes here and nowhere else.
    //
    // FOUR PHASES since 2026-08-01: the owner cut Cloud the same day it joined. That
    // removed the only `current` phase, which is why Roadmap now stops the drawn line at
    // the last done node instead of filling the grid (see the `reached` note in the
    // component). Four also puts the layout back on the exact-division grid branch.
    //
    // The order is the project's actual history: the model work came before any ship,
    // longform (2026-06-23 engine-side) predates the container (2026-07-19). Earlier naming
    // law (shipped = article + noun, coming = bare word) is superseded by the owner's list:
    // every name is a bare word for the capability. "Research" gets "Done", not "Shipped" —
    // research concludes, products ship — and the mixed vocabulary is deliberate: a column
    // of matching status words is the same template rhythm the descs died of.
    phases: [
      { name: "Research", status: "Done", state: "done" as const },
      { name: "Longform", status: "Shipped", state: "done" as const },
      { name: "Locally hosted", status: "Shipped", state: "done" as const },
      { name: "Conversational", status: "Planned", state: "ahead" as const },
    ],
  },
};

/*
 * /studio — the studio page. A cinematic, image-led three-act preview (see app/studio/page.tsx):
 * a full-bleed dusk vista hero, the working console in a contained canvas, and a full-bleed
 * blue-hour photograph as the close. "Not live yet" is carried by DESIGN — the counted dateline
 * series 01 COMING SOON → 02 PREVIEW → 03 FOR NOW — not a badge. Copy law (user, 2026-07-10):
 * DON'T EXPLAIN, DEMONSTRATE. No instructions for the controls, no apology, no exposition about
 * the backend — the console is right there and teaches itself. Everything is declarative,
 * present-tense, homepage register ("A local voice model with feelings."). Console keeps its
 * dark glass.
 *
 * /studio/console — the standalone console page (2026-07-24): the SAME glass console,
 * centered on the night ground with one caption line. Reached by the quiet link under the
 * canvas card; it is the ONLY page the Docker image ships (served at /, /studio and
 * /studio/console there). Not in the nav, not in the sitemap — the button is the door.
 */
export const studio = {
  hero: {
    label: "Coming soon",
    // Read by the copy of this page baked into the Docker image (NEXT_PUBLIC_MEL_BUNDLED=1).
    // (Since 2026-07-24 the image ships only /studio/console, so the bundled variants of
    // THIS page no longer ship anywhere — kept because the flag still gates them.)
    bundledLabel: "Installed",
    title: "Reach in, and Mel answers.",
    // one line, in the site's voice. It places you; it does not teach the controls. NO she/her
    // (site copy rule, user 2026-07-02): the name Mel carries every reference a pronoun would.
    // "The same voice from the homepage" until the Chel flip (2026-07-31): with two
    // voices on the homepage, "the same voice" stopped naming anything. Plural is the
    // whole edit — "tuned to the hour you're in" is the approved half and stays. The
    // page description in app/studio/page.tsx moved off its voice count in the same
    // pass (it publishes in link previews).
    lead: "The voices from the homepage, tuned to the hour you're in.",
    // (dead since 2026-07-24 — the image ships only /studio/console — but kept in step with
    // captionBundled so reviving the flag cannot resurrect the retired phrasing)
    bundledLead: "Everything here runs locally.",
    minis: [],
  },
  // 02 — the instrument, built as giga.ai builds a product section: text on the LEFT, the
  // working UI in a contained rounded canvas card on the RIGHT. The dusk photo lives INSIDE
  // the card, the console frosts it. Copy is declarative — it describes the voice.
  instrument: {
    label: "Preview",
    bundledLabel: "Studio",
    title: "The whole voice, in your hands.",
    // ONE INVITATION, NOT THREE CLAIMS (owner, 2026-07-31 evening: "remove this and be
    // like. You can test this with a 15 second audio sample"). Two capability leads
    // lived here earlier the same day — the original seed/re-anchor pair, then the
    // persona sentence ("Every mood is tuned to the voice that speaks it…", itself the
    // rewrite of a rejected "given a direction" draft; trail in git and the NO COUNT
    // note on `site`). Both explained the instrument; this line hands it to you. The
    // claims it dropped survive where they are load-bearing: seed determinism and the
    // one-clip re-anchor are console behavior and MEL-STUDIO contract, not lead copy.
    // "clip of your voice", not "audio sample" — the console's own vocabulary ("use my
    // voice", clipSpec's "3 to 40 seconds"); 15 s is a recommendation inside that
    // canonical range, not a new bound — do not let it drift into the spec.
    lead: "You can test this with a 15-second clip of your voice.",
    // the quiet door under the canvas card → the standalone console page (the page the
    // Docker image ships). A link, not a CTA block — the card above it is the pitch.
    consoleCta: { label: "Open the console", href: "/studio/console" },
  },
  // THE PIPELINE (2026-07-26, owner: "the console section should indicate the work coming
  // down the pipeline ... I don't want something generic, but I do want something that is
  // popular because it's simply the best choice").
  //
  // It is the site's OWN phase timeline (components/subpage/Roadmap), the same component
  // /how-it-works uses, because the standard answer to "what is coming" already lives in
  // this repo and inventing a second one for the same job is how a site starts looking
  // assembled rather than designed.
  //
  // SCOPED TO GENERATION, not a second copy of the product roadmap. It starts where the
  // console stands today and runs to the thing that makes the console usable without an
  // install. "The voice" is not here: it shipped before any of this and it is not about
  // making a take.
  //
  // NO PHASE NUMBERS (numbered={false}). The kicker is derived from the index, so numbering
  // a scoped list would print PHASE 01 over "The studio" here and PHASE 02 over it on the
  // engine page. Numbers belong to the canonical list.
  // /studio/console — the page around the console: <head> copy + the one caption line
  // under the card (edition-aware; the bundled caption is the owner-approved privacy
  // sentence, verbatim from the bundled hero lead).
  consolePage: {
    title: "Console",
    description: "The Mel console. Type a line, set the mood, keep the takes.",
    // The page's thesis, at display scale, in the site's serif (2026-07-26). It names the
    // three regions of the instrument in order — text, mood, transport — so the loop is
    // taught OUTSIDE the console and the console itself can stop explaining. Three
    // imperatives, plain verbs, the plain word for the thing: no gerunds, no metaphor.
    // It ships in the bundled image too, because there it is not a pitch — it is the one
    // sentence a recipient needs before touching anything.
    title2: "Type a line. Pick a feeling. Hear it back.",
    // Two retired drafts, both replaced by one word — see the note on site.description.
    // "Running on this machine. Nothing you type or hear leaves it." stated privacy as an
    // absence; "It works with the network off." fixed the pledge but still spent a clause
    // explaining what "locally" already says.
    captionBundled: "Everything here runs locally.",
    // rendered as: {captionSite}<a>{captionSiteCta.label}</a>.  (the page appends the period)
    captionSite: "Mel runs locally. The install command is on the ",
    captionSiteCta: { label: "Request page", href: "/request" },
  },
  // The console's own visible strings (visitor-visible copy lives HERE, not in the
  // component). The default line doubles as the demonstration — no placeholder, no
  // instruction; an empty cleared field explains itself.
  console: {
    defaultLine: "The house gets quiet around this hour, and I let it stay that way.",
    // The voice backend (docs/MEL-STUDIO.md in the Iris repo — the binding contract).
    // On mount the console probes GET {backend}/api/v1/health once: reachable → live
    // synthesis against POST /api/v1/say; unreachable → the WebAudio demo stub (what the
    // deployed site shows until remote topology exists). Build-time override:
    // NEXT_PUBLIC_MEL_BACKEND — note `??`, not `||`: an EMPTY value is meaningful
    // (`NEXT_PUBLIC_MEL_BACKEND="" npm run build` → same-origin relative API paths, the
    // build that the backend serves itself at :8080/studio in the Docker distribution).
    //
    // The DEFAULT is same-origin ("") rather than a hardcoded host. It was
    // "http://localhost:8080", and because the shipped image was built without the variable
    // set, the published bundle carried that literal — so the studio page called port 8080
    // whatever port it was actually served on. On any other port the fetch is cross-origin,
    // the server sends no CORS headers, the browser blocks it, and the console silently sits
    // silently in demo mode, where every take is only a sketch. Verified in a browser 2026-07-21.
    // The build matrix (2026-07-24):
    //   image bundle  → "" (same-origin; build-bundled.mjs sets it) — right on every port.
    //   fly site      → "http://localhost:8080" (Mel/Dockerfile sets it) — the hosted page
    //                   drives the visitor's OWN local engine; the console also scans
    //                   8080–8083 (the installer's port range) when the target is loopback,
    //                   and the image's CORS default admits the site origin.
    //   bare `npm run build` → "" (safe default; dev/verification builds).
    backend: process.env.NEXT_PUBLIC_MEL_BACKEND ?? "",
    // NO status chip (owner verdict 2026-07-18: the green-dot LIVE badge is dashboard
    // cliché). State speaks through elements that already exist: Generate reads
    // Warming/Working, the error line explains a lost link, silence means it works.
    // Advanced drawer labels — the design-law curated set, each backed by a real API
    // field (quality→tries, seed→seed, text-check→verify, timings→timestamps,
    // breaths→breaths). Nothing else ever gets a knob here (identity plumbing stays API-only).
    adv: {
      toggle: "advanced",
      quality: "quality",
      draft: "draft",
      polish: "polish",
      seed: "seed",
      seedAuto: "auto",
      verify: "text-check",
      timings: "timings",
      breaths: "breaths",
    },
    // The voice field and the readouts beside it: the pad's four axis labels, the mood
    // row's label, and the two number labels. Every one of them is drawn on screen (the
    // CSS uppercases them, so keep them lowercase here). They stayed in the JSX through
    // the 2026-07-25 sweep because they look like markup rather than copy — the test is
    // whether a visitor can read it, not where it sits.
    field: {
      lit: "lit",
      quiet: "quiet",
      held: "held",
      leans: "leans",
      mood: "mood",
      energy: "energy",
      lean: "lean",
    },
    // Mouse tooltips on a take row (title=, so a screen reader gets the row's aria-label
    // instead — see a11y.playTake). The mid-dot is allowed here: it separates two
    // measurements, never a state from a claim.
    titles: {
      take: "{mood} · e {energy}",
      takeSeed: "{mood} · e {energy} · {seed}",
      padPrint: "energy {energy} · lean {lean}",
      // The sample's own title. It does NOT carry `e {energy}` like the rows above: those
      // numbers are the pad position captured when a take was generated, and no pad position
      // produced a clip that predates the session. Two nouns, no measurements, so the middot
      // rule is not in play — this is one label, not a state joined to a claim.
      sample: "{mood} sample",
    },
    // the take-row badge when the backend's ASR check still disagreed after retries
    // (meta.verify_failed > 0) — the take is suspect, not certainly wrong.
    suspect: "check",
    // the badge's tooltip - why this take is flagged, not that it is wrong
    suspectTitle: "Text-check heard a mismatch even after retries. Listen before you trust this take.",
    // The off-state whisper (owner-approved 2026-07-18, refining the no-chip verdict as
    // Mel becomes a live/demo product): shown ONLY in demo mode, one mono line under the
    // transport. Pairs with the "power light" (the rail's brand mark sits gray until the
    // engine answers) and the localhost self-relink — see StudioConsole. Still no chips.
    //
    // Was "engine off · takes are simulated" until 2026-07-25 (owner: "very AI-coded").
    // Two faults, and the wording was the smaller one. `label · qualifier` is a status
    // chip with the border removed — it kept the badge's grammar after the 2026-07-18
    // verdict killed the badge. And "simulated" described the WebAudio stub rather than
    // what the listener hears. NO MIDDOT IN A PROSE LINE anywhere in this console: it is
    // fine between two measurements ("custom · 7.5 s"), never between a state and a claim.
    //
    // Then briefly "No engine here yet. What you hear is a sketch." — REJECTED same day
    // (owner: "just isn't professional"). "Sketch" is a metaphor for "this output is not
    // real", which is the ad-poetry the copy register bans; it survived one round only
    // because an old header comment had used it. "Here" and "yet" name nothing, and "what
    // you hear" chats at the reader in a 10px whisper. State the condition, then the
    // consequence, in that order, with the plain word: a placeholder is a placeholder.
    //
    // This is also the FIRST thing most visitors read — the fly build sets
    // NEXT_PUBLIC_MEL_BACKEND to localhost, so anyone without a local engine lands here.
    // Reworded 2026-07-26 when the sample take arrived: the old line said "this audio is a
    // placeholder", and with a real clip sitting in the rack that became false. Condition,
    // then consequence, same as before — it just now distinguishes the take that was made on
    // an engine from the ones you can make without one.
    // ONE CLAUSE (2026-07-26, owner: "instead of just saying this why don't we gracefully
    // show errors"). This line has been the console's confession three times over: first
    // "engine off · takes are simulated", then "…this audio is a placeholder", then "…the take
    // below is real; new ones are placeholders" once a real take arrived. Every rewrite made
    // it longer, because it was doing a job prose is bad at — telling you which rows to trust.
    // The rows do that themselves now: a take with no decoded audio draws as hairline ticks in
    // grey, beside the sample take's filled ember wave (drawWave). So this says the condition
    // and stops. The consequence is on screen.
    engineOff: "No engine is connected.",
    // THE SAMPLE TAKE (2026-07-26, owner: "it feels bare, put some sample clip in there").
    // The console used to arrive with an empty rack, so the output half of the instrument —
    // the waveform, the duration, the play transport, the pad-print — was invisible until
    // you pressed a button, and on the deployed site the only thing you could get was a
    // beep. Now one real take is already there, as if the last session ended a minute ago.
    // It is honest in a way a seeded Generate could never be: the row's own text IS what its
    // own audio says, because both come from the same persona clip the homepage already
    // uses. Regenerate is withheld on it (that would produce a tone), Download hands over
    // the real file, and Remove works like any other row.
    sample: {
      mood: "warm",
      src: "/audio/personas/warm.wav",
      text: "My mom hummed the same little tune every time she cooked. Caught myself doing it tonight, out of nowhere.",
    },

    // Everything the console SAYS at run time: the Generate label, the sr-only live-region
    // announcements, and the failure lines. All of it was hardcoded in StudioConsole.tsx
    // until 2026-07-25, which is exactly how "backend unreachable" survived there while
    // every other surface said "the engine" — copy that lives in a component is copy
    // nobody reviews. "{n}" and "{mood}" are filled by `fill()` in the component.
    status: {
      generate: "Generate",
      working: "Working",
      warming: "Warming",
      voiceReady: "Voice ready",
      voiceInstalled: "Voice installed",
      presetRestored: "Preset voice restored",
      noVoiceYet: "No voice installed yet",
      generationFailed: "Generation failed",
      takeReady: "Take {n} ready, {mood}",
      takeRemoved: "Take {n} removed",
    },
    // Wording is owner-approved — move these, never reword them here. `stillWarming` and
    // `audioFetch` are thrown as Error messages inside the live path and land on the same
    // visible error line as the rest, so they are copy like any other.
    error: {
      engineDown: "The engine is not responding.",
      // Pressing Generate on an empty field used to move the caret and say nothing.
      needText: "Type a line first.",
      // The three states where Generate cannot answer. They are reasons now, not a greyed
      // button: the console says what is missing and what fixes it, in that order.
      // No direction word. The first draft said "Add a clip below", but the notice band sits
      // UNDER the transport and the voice panel sits over it, so "below" pointed at the
      // takes. Directional copy in a panel whose parts move between modes is a bug waiting
      // to happen; say what to do, not where to look.
      noVoice: "No voice is installed yet. Add a clip and every mood follows it.",
      // PRESSING GENERATE WITH NO ENGINE (2026-07-26, owner). Until today the deployed
      // console answered that press with a WebAudio tone — the visitor heard something, so
      // the console appeared to work, and nothing told them the real thing runs elsewhere.
      // Now the press fails like every other state that cannot make a take, and the notice
      // carries the two facts a visitor at that moment needs: the way in that is coming, and
      // the way in that exists today.
      //
      // It does NOT restate "No engine is connected." — `engineOff` is already on screen
      // under the transport in this exact mode, and printing the condition twice, 40px
      // apart, is the console talking to itself. Consequence, then the action.
      //
      // "Cloud generation" is the phase from `studio.pipeline` ("The cloud") in plain use.
      // One name per thing: the timeline in the console section says cloud, and so does this.
      // No link in the string — the band is textContent, and the one edition where a
      // /request link would 404 is the Docker image, which serves this console too.
      noEngine: "Cloud generation is coming soon. To generate now, install Mel from the Request page.",
      connecting: "Still looking for the engine.",
      // Sentence form of `stillWarming` below. That one is deliberately lowercase and
      // deliberately not reworded (it is thrown as an Error and reads as a clause inside a
      // longer message); this one stands alone in the notice band, so it is a sentence.
      warmingUp: "The voice is still warming up.",
      timedOut: "timed out",
      timedOutLong: "timed out after 10 minutes",
      stillWarming: "the voice is still warming up",
      audioFetch: "audio fetch failed (HTTP {status})",
    },
    // Screen-reader labels. Visitor-visible copy, even though they never draw a pixel —
    // so they belong here with the rest of it, and [[no pronouns for Mel]] applies.
    a11y: {
      app: "Mel voice synthesis console",
      say: "Text to speak",
      // SPLIT INTO NAME + DESCRIPTION 2026-07-26. These two were sentences, so a screen
      // reader read the whole tutorial on every re-focus, every arrow round-trip and every
      // mode change — the audio version of exactly the handholding the visible surface was
      // cut for. The name is now a name; the instruction moved to an sr-only span the
      // control points at with aria-describedby, which assistive tech reads once and lets
      // the user skip. `padName` also matches the visible label better for WCAG 2.5.3.
      pad: "Voice field",
      padHint: "Left and right set lean; up and down set energy.",
      padValue: "energy {e}, lean {lean}",
      mood: "Mood",
      quality: "Quality",
      seed: "Seed",
      seedHint: "Blank rolls fresh; the same seed re-makes the exact take.",
      verify: "Text check: transcribe each sentence and re-roll garble",
      timings: "Word timings: read along during playback",
      breathsDown: "Fewer breaths",
      breathsUp: "More breaths",
      voiceSetup: "Voice setup",
      // Was "Transcript. Type exactly what the clip says." — the visible placeholder lost
      // that sentence on 2026-07-26 and this kept reading it aloud on every focus, so a
      // screen-reader user was the only visitor still being babied. A name, like the rest.
      transcript: "Transcript",
      playClip: "Play the clip",
      discardClip: "Discard the clip",
      playTake: "Play take {n}, {mood}",
      // The sample gets a name, not a number. A screen-reader user hearing "Play take 1,
      // Warm" beneath "No voice is installed" has no way to know that row is not theirs.
      playSample: "Play the {mood} sample",
      download: "Download",
      regenerate: "Regenerate",
      remove: "Remove",
    },

    // The voice panel — Advanced drawer entry "use my voice" opening ONE panel (design
    // law: never a wizard, never on the default surface). On a voiceless build
    // (health.voice_installed:false) the console collapses to this panel until a clip
    // is installed. One custom slot + the preset; POST /api/v1/voice re-anchors all 8
    // moods at once (per-mood upload was tried backend-side and hurt identity).
    voice: {
      label: "voice",
      open: "use my voice",       // the drawer entry; flips to "custom · 7.5 s" once one is installed
      customShort: "custom",
      statePreset: "preset",
      stateNone: "none yet",
      restore: "restore preset",  // DELETE /api/v1/voice on the personal edition (baked voice returns)
      // The BYO image ships a SYNTHESISED default so it talks out of the box (2026-07-25).
      // The console cannot tell that voice from the owner's baked one on its own — both are
      // just `baked_voice: true` — so the backend must say which it is with an added
      // `baked_voice_synthetic: true` on GET /api/v1/voice. Absent the field, nothing here
      // fires and the personal edition reads exactly as it did.
      // Seeds and the reason they must stay synthetic: csm-streaming/tools/make_default_voice.py
      stateDefault: "default",
      restoreDefault: "restore the default",
      remove: "remove this voice", // same DELETE on the BYO build (returns to the setup screen)
      pick: "choose a file",
      record: "record",
      stop: "stop",
      // A NAME FOR THE FIELD, NOT AN ORDER (2026-07-26, owner: "why are we literally babying
      // them 'type exactly what the clip says'"). A placeholder should say what goes in the
      // box. "Type exactly what…" is an instruction barked at someone who has not done
      // anything wrong yet, and the word-for-word rule it was shouting is already stated
      // once, in clipSpec, above the controls.
      transcriptPh: "the words in your clip",
      // SPLIT 2026-07-26 (owner: "too much text and handholding … the UX should be the
      // instructions in a way from flow to movement"). One 33-word paragraph used to sit
      // BELOW the transcript box, which put the rule for the buttons after the buttons and
      // the rule for the textarea after the textarea — text placed by proximity to the
      // nearest widget instead of by when a reader needs it. Now each half sits ABOVE the
      // control it governs: clipSpec over "choose a file / record", guide under the
      // transcript box it is about.
      //
      // Nothing here is redundant with an affordance, which is why the cut stopped where it
      // did. NONE of these bounds is enforced client-side except duration (takeFile /
      // stopRec / uploadVoice), so "one speaker" and "clean" are silent-failure constraints
      // exactly like the transcript rule. The bounds are canonical — README.md:41 and
      // request/page.tsx cite "3 to 40 seconds" from here, and docs/MEL-STUDIO.md binds it.
      // ONE LINE, ABOVE THE CONTROLS (2026-07-26). This was two paragraphs, then two lines;
      // it is now one, because a spec is a spec. It still carries all three silent-failure
      // constraints the client cannot check for you — duration is the only one takeFile /
      // stopRec / uploadVoice enforce, so "one speaker", "clean" and the word-for-word rule
      // have to be readable somewhere or they fail with no error at all.
      clipSpec: "3 to 40 seconds, one speaker, clean — and the transcript must match it word for word.",
      guide: "",
      upload: "use this voice",
      uploading: "installing",
      // upload failed but the server may have finished anyway — the console re-checks
      uploadRecheck: "timed out — it may still have installed; checking",
      // the honest caveats, kept quiet (surface subtly, don't hide). Edition-aware:
      // `note` mentions the preset voice (personal edition); `noteSetup` is for the
      // voiceless build, where there is no preset to compare against.
      note: "Mood tuning was calibrated on the preset voice, so expressiveness varies with the clip. A seed reproduces a take only under the same voice.",
      // Shown instead of `note` when the baked voice is the synthetic default. It states what
      // the voice is, what that costs, and the one action that fixes it — in that order. Do
      // not soften "synthesised" into a metaphor: the point is that it is nobody's voice.
      // The third sentence went 2026-07-26: it repeated clipSpec two elements above it, and
      // repeated it with a CONTRADICTORY range (5 to 10 against 3 to 40). The "record your
      // own" instruction is the two buttons directly under this line. Do not restore it.
      noteDefault: "This build ships a synthetic voice, not a recording of a person. It carries less expression than real speech, and every mood inherits that.",
      // Emptied 2026-07-26, not reworded. Sentence one moved into clipSpec, where it sits
      // above the choice instead of below the commit. Sentence two explained the seed field —
      // which studio-console.css sets to display:none in this very mode, so it answered a
      // question the visitor had no way to have formed. `note` and `noteDefault` keep their
      // copies: those run in modes where the drawer and the seed field actually exist.
      // The empty string is load-bearing — see `.vp-note:empty` in studio-console.css.
      noteSetup: "",
      // lead line shown only on the voiceless build's setup surface. Cut from 23 words
      // 2026-07-26: "Record or upload" IS the two buttons below it, and the state row
      // already reads `voice  none yet`. What no control can say is the condition and the
      // one-clip-does-them-all bargain, so that is all this says now.
      setupLead: "No voice is installed. One clip sets every mood.",
      // shown on the setup surface while health still says voice_ready:false — the model
      // load and the voice install are independent, and this says so (critique fix).
      // Trimmed 2026-07-26: the dimmed transport already says the first take must wait.
      setupWarming: "The engine is still loading. You can install a voice now.",
      // the post-upload nicety: one short draft take, fired automatically, so the new
      // voice is heard the moment it lands
      hearLine: "This is what I sound like now.",
      noVoiceErr: "no voice installed yet",
      needTranscript: "type what the clip says first",
      tooShort: "the clip is under 3 seconds",
      tooLong: "the clip is over 40 seconds",
      micDenied: "the microphone was declined",
      // Checked in takeFile before the clip is read into memory. The picker's accept list is
      // a filter every browser lets you switch off, so none of these are unreachable.
      fileEmpty: "that file is empty",
      fileTooBig: "that file is too large — a clip is 40 seconds at most",
      fileNotAudio: "that is not an audio file",
    },
  },
  cta: {
    eyebrow: "For now",
    // "For now" is the public page waiting for something. In the image the waiting is over,
    // and the title is already true rather than aspirational.
    bundledEyebrow: "Yours",
    title: "Mel's already home.",
    // The frame beside the headline. It was the blue-hour still (a woman alone with her
    // phone, /assets/cta-blue-hour.jpg) until 2026-07-26; now a dandelion seed turning in
    // backlit air, which is what "for now" looks like. The still was deleted in 2026-12.
    // 464x832, so it takes the 5:7 frame this kit gives a ~9:16 source (see CtaSection).
    // `rate` slows it well below its own pace (owner, 2026-07-26): the clip was cut to carry
    // a 5 s scroll-stopper, and beside a close that says "already home" the seed should
    // barely be moving. Walked down to 0.35 and back up a notch to 0.42, which is where it
    // reads as drifting rather than stalled. Under about 0.3 the browser holds each source
    // frame long enough that the drift becomes a slideshow, so that is the floor.
    video: {
      src: "/assets/videos/studio/flow.mp4",
      poster: "/assets/videos/studio/flow-poster.webp",
      rate: 0.42,
    },
    // The way out of the page (owner, 2026-07-26). Rendered as act 02's console door — the
    // rule-and-mono-label this page already settled on — at the close's scale. A `.pill`
    // button was tried first and rejected same day: see the note at the call site.
    // The label names the ACTION. The nav's own CTA points at the same page and, since it
    // became "Install" on 2026-08-01, names that page's FIRST beat while this names its
    // second — the two labels no longer read as one word said twice for one door.
    action: { label: "Request the voice", href: "/request" },
  },
};

// /request (URL renamed from /contact 2026-07-19 to match the nav's "Request" label; the
// footer's "Contact" eyebrow stays, it labels the email address). Minimal request page
// (2026-07-14); two prior versions were rejected (a poetic poster; then a text-heavy
// business directory). A 2026-07-19 poster reshape of beat 01 (desert-dusk wallpaper,
// form moved to the right column, couple-field reel retired) was REJECTED same day
// (owner: "i prefer the old design for 01 / request") and reverted — beat 01 is the
// original flush-left spread: headline + form left, couple-field reel right, flat night.
// Don't re-propose the poster treatment here. One field, one button; Send POSTs to a
// real mail-forwarding endpoint (lib/contact.ts, wired 2026-07-19) and the owner replies
// personally by email (manual fulfillment). NO em-dashes (owner rule).
// Page = app/request/page.tsx; form UI = components/contact/ContactForm.tsx.
export const contact = {
  // UNPARKED 2026-07-20 — the form is back, with a different subject.
  //
  // It was cut on 2026-07-19 because the image was public and the /get script was live, so
  // asking for an email address to hand over a command anyone could already run was a toll
  // gate on a free road. That reasoning died with a product decision the owner made the next
  // day: THE IMAGE THAT SHIPS IS THE BYO EDITION (bring your own voice). It carries the
  // engine and no voice; the Studio takes one clip from the person running it and re-anchors
  // all eight moods to that. So the voice heard on this site — the owner's own recordings,
  // the one in the orb and in every clip — is no longer inside the thing being downloaded,
  // and there is a real thing to request again. Owner: "I want back a contact form of
  // sorts ... the narrative would be: Request for the voice model displayed on this site."
  //
  // NOT SHIPPED YET (owner: "it hasn't shipped yet but it will"). `irm https://melspeech.com/get
  // | iex` currently pulls the voice-baked image, so the `Voice` requirements row and beat 02
  // describe the build that is coming. They must not go live BEFORE the BYO image does, or
  // the page describes something the reader cannot get. Sequencing note lives in
  // CONTACT-FORM.md.
  //
  // THE SHIP BLOCKER IS BACK WITH IT: <ContactForm/> POSTs to NEXT_PUBLIC_CONTACT_ENDPOINT
  // and throws when unconfigured (no fake success, deliberately), so the export that goes
  // into the image must be built with that var set or every visitor lands in the error
  // branch. See CONTACT-FORM.md.
  //
  // The eyebrow moved: beat 01 is now "Install" and the new beat 02 is "Request", because a
  // section labelled Request that held only a command was already odd and is untenable now
  // that the actual request sits below it. The route and the sitemap entry are untouched; the
  // NAV CTA caught up on 2026-08-01 and reads "Install" too (site.signIn), so the link and
  // the marker it lands on agree again.
  eyebrow: "Install",
  title: "The engine ships as a container.",
  form: {
    email: "Email",
    // The button is the MECHANISM, not the ask — beat 02's headline is the call to action now
    // (contact.request.title, owner-supplied), so a button repeating it would put "request" on
    // the screen three times counting the "02 / Request" marker. It was briefly the owner's CTA
    // string in full ("Request for the voice on this site"); that moved up to the headline
    // where they meant it, and the control went back to the plain verb for what it does.
    submit: "Send",
    sending: "Sending",
    // Shown under the band BEFORE submitting (owner 2026-07-20: "indicate we'll get back to
    // them"). It sits in the slot beat 01 uses for the irm|iex disclaimer, directly under the
    // button, so it reads as the answer to what pressing it does. Swapped for `sentBody` once
    // a request lands, so the promise is never printed twice.
    note: "We'll get back to you by email.",
    // "We'll be in touch" is TRUE under manual fulfillment; the body says how: by email.
    sentTitle: "We'll be in touch.",
    // Was "... with the build and how to run it", which went false when the build stopped
    // being the thing requested. What the owner sends back is theirs to decide, so the line
    // promises only the reply.
    sentBody: "Thanks. A reply arrives by email.",
    // Live: submitContact throws on HTTP failure AND on an unconfigured build (no fake
    // success), so this branch and its direct-email fallback can really fire.
    errorLead: "The request did not send. Please try again, or email us directly at",
    vEmail: "Check the email address.",
    // The field carries no visible label (the band it sits in mirrors the install command,
    // which has none either); a placeholder plus an sr-only label does the work.
    placeholder: "you@example.com",
  },
  // 02 — REQUEST (2026-07-20). The page's second beat, and the sixth thing to occupy that
  // slot: a numbered-step grid, a photo spread, a rail + watercolor reel, a prose definition
  // list, and a terminal/setup band were each rejected before it. Every one of those was the
  // install explained a second time, which is why the last of them was cut. This one is not
  // about the install at all — its subject is the voice, and its content is a form, so there
  // is no second command, no second spec table and no second explanation anywhere in it.
  //
  // COPY. `title` is owner-supplied VERBATIM 2026-07-20 and is THE CALL TO ACTION — the ask
  // itself, at display scale, not a statement with the ask underneath it. It replaced "The
  // voice on this site is not in the container.", which stated why you would have to ask but
  // never asked. Keep it phrased as the request; do not turn it back into a declarative.
  //
  // Because the headline now carries the ask, NOTHING on this beat says the voice is missing
  // from the download. That is deliberate and it is the owner's original instruction: the BYO
  // fact is carried only by the `Voice` row in beat 01's requirements sheet ("very subtly
  // indicate"). Having to ask by email for the voice you have been listening to is the second,
  // silent carrier. Do not add a line here explaining the absence — that was the cut lead.
  //
  // A `lead` ("It is cloned from personal recordings.") sat under the headline for one
  // revision and was CUT by the owner the same day. It was the beat's only prose and it
  // explained a fact nobody had asked about. Do not restore it: beat 02 is headline, field,
  // button, and the one line saying a reply is coming (contact.form.note).
  request: {
    eyebrow: "Request",
    title: "Request for the voice on this site.",
  },
  // 02 — SETUP. Owner verdict 2026-07-18 after four rejected drafts (step grid, photo
  // spread, rail + watercolor reel, then a prose definition list: "too many words"): the
  // beat is an ARCHITECTURE DIAGRAM — "technical documentation but simple", drawn.
  // REDRAWN later that day (owner: the install-doc version "doesn't fit architecturally
  // and philosophically"; the title "How it runs." "feels so AI" → "Run it." at beat 01's
  // display size), then SETTLED that evening as a TERMINAL (owner: "a code box and being
  // explicit with the commands but still vague is the way to go").
  // PIVOTED 2026-07-19 from the folder story (start-mel.bat) to the PUBLIC one-liner:
  // the image is public at wuwwa/mel, so the command shown is the shipped command,
  // verbatim from docs/INSTALL-MEL.md (canonical, incl. 127.0.0.1 — do not vary it).
  // Output stays vague-but-true (it pulls, it runs, the studio answers; the ~8 min voice
  // warm-up happens on the studio page and `requirements` below carries it honestly).
  // Ember stays on the payoff line only: the localhost address IS the privacy claim.
  // EXTENDED same evening (owner: "run one command and everything works. That should be
  // it."): first as the full docker chain, then — the same night — as the HOSTED one-liner
  // below. It fetches public/get.ps1 from this very site (nginx.conf serves /get as
  // text/plain) and that script does everything: pull, run, open the studio, attach the
  // dashboard, with a real message for every way it can fail. Deliberately NOT a pip
  // install: pip would put a Python prerequisite in front of people who only have Docker.
  // Safe by construction — anyone reading this box is ON the site, so /get is live too,
  // which is exactly why the HOST here must be the one the site is actually served from.
  // It is the fly hostname, and since 2026-07-21 so is site.url — they finally agree. The
  // command was always right; the canonical was the one pointing at a domain that has never
  // resolved. If mel.audio is bought and pointed at the fly app, change site.url, the command
  // below, and the two copies in the WSL docs (INSTALL-MEL.md, REQUEST-REPLY.md).
  // REDESIGNED 2026-07-19 (owner: "an entirely different design of 02 / Setup. Since it's
  // just a one liner now", giga.ai as the reference, "demonstrating the product rather than
  // talking about it", brutalist): the command stopped being 13px inside a rounded card and
  // BECAME the section — full-bleed-in-container mono between two hairlines, ~44px, the
  // largest mono type on the site. The card, the vram bar, the breathing idle dot and the
  // standalone Open Studio button all went with it; the terminal-as-dashboard survives as
  // the one dim result line under the command. The whatYouGet/requirements prose became the
  // `facts` rail (giga's hairline-divided micro-columns) — same numbers, no paragraphs.
  // The standalone /cli page built earlier that day folded back in here.
  setup: {
    label: "Setup",
    title: "Run it.",
    commands: [
      { system: "Windows PowerShell", command: "irm https://melspeech.com/get | iex" },
      { system: "Linux", command: "curl -fsSL https://melspeech.com/get.sh | sh" },
    ],
    // THE SPEC SHEET (owner 2026-07-19, replacing the fact rail that shipped hours earlier):
    // "show minimum requirements like a systems spec sheet in a very business-matter of fact
    // way". The rail it replaces used phrase-captions — "What comes down / What it needs /
    // Where it opens" — which the owner rejected outright: "has such AI cadences that I never
    // want to use this". So: no captions, no sentences, no product voice at all. Noun labels
    // and values with units, the way a datasheet reads. TWO blocks, because "Contents" is not
    // a system requirement and a careful reader would catch that.
    // Numbers are canonical from docs/INSTALL-MEL.md (WSL ~/csm-streaming/docs): NVIDIA-only
    // 12 GB VRAM, 35 GB free disk, ~20 GB download, 7-8 min first warm-up. That doc is the
    // source of truth and this is its mirror — change it there first. Note the disk figure
    // is NEW here: the old prose never carried it, and a requirements sheet that omits the
    // one number that makes an install fail would be the dishonest kind of matter-of-fact.
    // The Studio row's `url` is the ember payoff AND the Open Studio affordance the button
    // used to be: the address IS the privacy claim, so it stays the section's only accent.
    // CUT on the owner's third pass (2026-07-19): "Contents" and "First run" — the container
    // manifest and the 7-8 min warm-up are real, still in INSTALL-MEL.md, and simply not the
    // ad's business. Four columns left, which is also what the legend strip wants.
    //
    // "Docker", NOT "Docker Desktop" (owner: "it doesn't have to be docker desktop right?
    // like this can just be through some terminal"). Half right, and the row now says the
    // true half: the LINE runs in any terminal, but Docker itself is a hard requirement —
    // the one-liner pulls and runs a container. Desktop is only how Windows ships Docker;
    // Linux uses docker-ce + nvidia-container-toolkit (INSTALL-MEL.md:21).
    //
    // NVIDIA STAYS, against the owner's "unless it's truly NVIDIA only" — it truly is.
    // INSTALL-MEL.md:9-10 "NVIDIA specifically — AMD or Intel graphics can't run Mel", and
    // :80-81 "this needs NVIDIA; there is no AMD/Intel fallback". A requirements strip that
    // said only "12 GB VRAM" would send every Radeon owner to a 20 GB download that cannot
    // work. `minimum` carries the owner's actual ask (say it's a floor, not a spec).
    // SHRUNK to fine print 2026-07-19 (owner: "include the system requirements ... in a much
    // smaller area"). It was a four-column legend across the full width; once the request form
    // came off the page the command became the ENTIRE page, and a legend that size read as a
    // second subject competing with it. Same facts, at footnote scale.
    //
    // FORM SETTLED the same evening on the STEAM SYSTEM-REQUIREMENTS BLOCK (owner: the middot
    // run "look[ed] AI. There has to be some industry standard already somewhere"). There is,
    // and this is it: `OS / Graphics / Storage` label-value rows, the shape every PC storefront
    // and hardware datasheet has used for twenty years. The single middot-joined line it
    // replaces was the tell — it mixed axes ("35 GB free · 20 GB download") in one run-on and
    // read as prose imitating a spec. A label column cannot have cadence; it is a table.
    // Labels are Steam's own where they map (OS, Graphics, Storage) so the block is recognised
    // rather than parsed; Processor/Memory rows are omitted because Mel does not specify them,
    // and inventing floors would be the dishonest kind of matter-of-fact. Docker and the
    // download go under Steam's "Additional Notes" slot, shortened to `Software` / `Download`
    // for a six-column measure.
    // Values are BARE (owner: "available space" is "not necessary. like common") — Steam writes
    // "50 GB available space", but the label already says Storage, so the qualifier is the
    // label a second time. Bare units also make Storage and Download read as one pair.
    // Numbers stay canonical from docs/INSTALL-MEL.md — change them there first.
    // THE `Voice` ROW IS THE BYO SIGNAL (2026-07-20). The owner asked to "very subtly
    // indicate that the thing the end-user is downloading would be a BYO", and a
    // requirements row is the quietest carrier available: it is a table cell, not a
    // sentence, so it cannot have cadence and cannot sound written. A voice clip appearing
    // in the list of things you must supply can only mean the download does not contain
    // one — the sheet never says "bring your own", never says "not included", and uses no
    // verb. Nothing else on the page states it.
    // Axis check (the rule that killed the middot run): every row here is something YOU
    // supply, not something the machine has — "Software: Docker" and "Download: 20 GB" are
    // already that kind of fact, and a clip you record is the same kind. It goes LAST, so
    // reading down the sheet the final row is the only one not about your hardware.
    // Bounds are canonical from the Studio's own voice panel (studio.voice.clipSpec — it was
    // `guide` until the 2026-07-26 split — itself mirroring docs/MEL-STUDIO.md): 3 to 40 s,
    // clean single-speaker audio.
    // TWO TIERS, MIRRORED ROWS — the form every hardware spec sheet uses, because a reader
    // comparing "minimum" against "recommended" is comparing rows, and rows that do not line
    // up cannot be compared. An earlier pass labelled the second table "Runs comfortably on"
    // and gave it a "Measured" row; both were inventions where a convention already existed.
    //
    // Download is NOT a row here. It is the same 12 GB at either tier, so putting it in a
    // comparison table implies it varies. It is stated once, in prose, under the tables.
    requirements: {
      k: "Minimum requirements",
      rows: [
        { k: "OS", v: "Windows 10/11 (64-bit) or Linux" },
        { k: "Processor", v: "AMD Ryzen 5 5600 or Intel Core i5-12400" },
        { k: "Memory", v: "16 GB" },
        { k: "Graphics", v: "NVIDIA, 12 GB VRAM" },
        { k: "Storage", v: "35 GB free" },
      ],
    },
    // Recommended is genuinely a different machine, not a nicer version of the same one.
    // What the extra buys, in order of how often it bites:
    //   VRAM  — 12 GB runs one voice at a time and nothing else. The decoder's CUDA graphs
    //           grow with conversation length (the OOM-after-~5-turns failure), /batch renders
    //           all eight moods in one call, and the queue accepts eight jobs. 32 GB is what
    //           turns those from "works if you are careful" into "works".
    //   RAM   — transcription runs on the CPU, and the image is ~31 GB on disk: the page cache
    //           is doing real work on every cold start.
    //   Disk  — first load is disk-bound. NVMe is the difference between ~90 s and minutes.
    //           The 100 GB is headroom: takes and exports accumulate inside the container.
    // Blackwell by name because that is the generation being sold; a 5090's 32 GB is the
    // first consumer card where none of the above is a constraint.
    recommended: {
      k: "Recommended requirements",
      rows: [
        { k: "OS", v: "Windows 11 (64-bit) or Linux" },
        { k: "Processor", v: "AMD Ryzen 9 9950X or Intel Core Ultra 9 285K" },
        { k: "Memory", v: "64 GB" },
        { k: "Graphics", v: "NVIDIA RTX 5090 (Blackwell), 32 GB VRAM" },
        { k: "Storage", v: "100 GB free on an NVMe SSD" },
      ],
    },
    // Stated once, because it does not differ by tier.
    download:
      "The download is about 12 GB and unpacks to about 31 GB. Docker Desktop on its "
      + "WSL 2 backend, or Docker Engine with the NVIDIA Container Toolkit on Linux.",
    // Studio went back to being a BUTTON on the owner's call ("Studio should be a button") —
    // it was briefly a labelled row in the fine print, which read as another fact rather than
    // the thing you press once the command has finished. This is the affordance the page had
    // before the redesigns, restored in the site's own button idiom. The href is still the
    // localhost address, but it is NO LONGER PRINTED beside the button (cut 2026-07-19, owner:
    // "remove this too"). It had ridden alongside in ember as the visible privacy claim; with
    // the spec block now under the command, a raw URL in a third type treatment was one voice
    // too many, and the button states the destination anyway. /request carries no ember accent
    // at all now — do not re-add the address here to "restore" it.
    // /studio, relative, on purpose. It was http://localhost:8080/studio -- a dead link for
    // everyone who had not installed yet, and pinned to a port the installer may not have
    // used. The fix in between was worse: probe for a local engine and disable the button
    // until one answers. That cannot work here, because the page is served over https and a
    // browser will not let an https page fetch http://localhost, so the probe fails even on a
    // machine running Mel -- verified against the deployed site with an engine live on 8080.
    // A relative /studio is right in both places this page ships: the studio page on the
    // public site, and the container's own console inside the image.
    openStudio: { label: "Open Studio", href: "/studio" },
    // PARKED, not deleted (2026-07-19): the owner-picked watercolor reel — a woman reaching
    // up to a bird on a low branch — was pulled out of this beat on their own offer ("remove
    // the image/video link if you require, I feel like it's getting in the way of your
    // design"). It was: the command wants the full measure at 64px, and a 5-column portrait
    // card beside it caps the line at half that. The beat is now pure type on a black field.
    // Files stay on disk (public/assets/videos/contact/bird-branch.*) and this entry stays
    // wired so restoring is a one-line change — and the asset is free for another surface
    // under the used-once rule. /request beat 01 keeps ITS reel (couple-field), so the page
    // still reads warm-image-then-machine rather than losing imagery altogether.
    video: {
      src: "/assets/videos/contact/bird-branch.mp4",
      poster: "/assets/videos/contact/bird-branch-poster.webp",
    },
  },
  // The right-column visual: a short cinematic reel of two people crossing a golden hillside
  // at last light (portrait, muted, decorative). Its base is faded into the night. It plays
  // through ONCE on scroll-in then rests on its last frame; hover loops it, and it runs slowed
  // so the short clip breathes longer (see components/contact/ContactReel). `poster` is a still
  // from the clip; on reduced-motion / save-data the poster is all that ever loads. Referenced
  // through asset() (direct file, no optimizer).
  video: {
    src: "/assets/videos/contact/couple-field.mp4",
    poster: "/assets/videos/contact/couple-field-poster.webp",
  },
};

/**
 * /contact — the general contact form, on its own page (owner, 2026-07-26: "the contact form
 * should be its own page"). Name, Email, Message, Send.
 *
 * IT IS NOT /request's beat 02, and the two must not be merged. /request beat 02 asks for ONE
 * thing — the voice heard on this site, which the BYO image does not carry — with one email
 * field, and that beat is owner-approved as it stands. This page is the open door: anything
 * else a visitor wants to say. Same endpoint, same manual reply by hand; `source` in the POST
 * body carries the path, so the inbox can tell a voice request from a message.
 *
 * Copy register: the site's clipped imperative family, the one "Run it." belongs to. No lead
 * paragraph — the headline asks and the form is right there, and a sentence explaining that
 * you may write to us on the page whose form writes to us is the explanation-as-tell this
 * site's copy law bans.
 *
 * THE RIGHT COLUMN went through three states in one day and the last one is the keeper. It
 * held a "Direct / hello@..." block, which came out because the footer printed that same
 * address under CONTACT on every page — one address twice within a scroll, under two labels.
 * It then stood empty, as active white space. It now holds the owner's own night-city reel
 * (see `video`), which is what /request does with both of its beats, so the two pages read as
 * one spread used twice. The address moved to the left column under the note, where it is now
 * the only copy on the site outside /privacy: the footer mark became a link to this page.
 */
export const contactPage = {
  eyebrow: "Contact",
  // Owner-supplied 2026-07-26, replacing "Write to us." Same words as the footer mark that
  // now points here (site.contactCta), so the door and the room say one thing.
  title: "Get in touch.",
  // The direct address, under the form's note in the LEFT column. It is on this page because
  // the footer stopped printing it the same day (the footer mark became a link to here), and
  // it is on the left because the right columns hold the reel. Label + address, no prose: the
  // note directly above already promises the reply.
  direct: { k: "Direct" },
  // The right column, matching /request's two beats: a portrait reel, ONCE through on
  // scroll-in, hover loops, 0.75x so the 5.2s clip breathes over ~7s (components/contact/
  // ContactReel, the same component and the same rate both beats of /request use).
  // THE CLIP CHANGED 2026-08-01. It was tower-night — a fisheye night aerial over a city,
  // one tower in a field of lights, owner-supplied 2026-07-26 — and that clip is now parked
  // in _backlog/ with its note. Two reasons for the swap. This page says "Get in touch", and
  // a cold aerial with no person in it is the opposite of that; the night-windows loop is a
  // wall of lit rooms with somebody in most of them, which is the same sentence as an image.
  // And the loop had lost its own slot: it held the homepage close's portrait panel until the
  // panel came out (see home.cta), and at 464x832 it is too small for any larger frame on the
  // site, so this is the one place left that fits it. Both clips are the owner's own.
  //
  // A portrait reel, ONCE through on scroll-in, hover loops, 0.6x so the clip breathes
  // (components/contact/ContactReel — the same component as both beats of /request, but a
  // slower rate than their shared 0.75 default, set on this page's call site alone).
  // `poster` is its own first frame, and it is all that ever loads under reduced-motion /
  // save-data. Referenced through asset() (direct file, no optimizer).
  // NATIVE 464x832 — the frame keeps that ratio (aspect-[29/52]) rather than /request's 4:5,
  // for the same reason tower-night did: a 4:5 box crops a ~1:1.79 portrait to its middle and
  // throws away the height of the building, which is the whole subject.
  video: {
    src: "/assets/videos/contact/windows-night.mp4",
    poster: "/assets/videos/contact/windows-night-poster.webp",
  },
  form: {
    // Visible labels, unlike /request's single field. They are the row labels of that page's
    // requirements sheet (same mono, same 88px column, hairline between rows): one field can
    // live on a placeholder alone, three cannot, and the sheet is the shape this site already
    // owns for a label beside a value. The fields keep no box of their own — the band is the
    // frame, exactly as it is around the install command.
    name: "Name",
    email: "Email",
    message: "Message",
    // ONLY email carries a placeholder, and it is a format hint rather than a second copy of
    // the label. A grey ghost line in all three would be noise inside the band.
    placeholder: "you@example.com",
    submit: "Send",
    sending: "Sending",
    // Sits under the band in the slot /request holds for the note about the thing above it.
    // Swapped for `sentBody` once a message lands, so the promise is never printed twice.
    note: "We'll get back to you by email.",
    sentTitle: "We'll be in touch.",
    sentBody: "Thanks. A reply arrives by email.",
    // Live: submitContact throws on HTTP failure AND on an unconfigured build (no fake
    // success), so this branch and its direct-email fallback can really fire.
    errorLead: "The message did not send. Please try again, or email us directly at",
    // A plain imperative naming what to fix, never "This field is required."
    vName: "Add your name.",
    vEmail: "Check the email address.",
    vMessage: "Add a message.",
  },
};

