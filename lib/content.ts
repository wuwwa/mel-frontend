/**
 * All site copy and content data live here. Asset plumbing (hotlink origin,
 * SELF_HOST switch, img/asset/remote helpers) lives in lib/assets.ts and is
 * re-exported here.
 *
 * Mel is the Iris voice demonstration. Some imagery/video below still points at the
 * Giga CDN as ambient placeholders; the voice content is real. Mood clips live
 * in public/audio/personas (each mood's signature line) and public/audio/range
 * (one shared sentence in all eight moods — the "proves it's generative" demo).
 *
 * WHAT each clip is FOR (text + persona + the FEELING it must prove) is documented
 * in ../../docs/CLIP-BRIEF.md — read it before changing/regenerating any clip line,
 * and keep that brief and these lines in sync. Regen via scripts/regen-all.mjs.
 *
 * Copy style: plain and concrete, warm not salesy. Sentence case.
 */
export { ASSET_BASE, SITE, SELF_HOST, img, asset, remote } from "./assets";

export const site = {
  name: "Mel",
  // The host the site is ACTUALLY served from. This was `https://mel.audio` for months and
  // that domain has never existed -- no DNS record at all -- so every canonical, every og:url,
  // the JSON-LD @id, the sitemap and robots.txt all named a hostname that does not resolve,
  // and the shipped studio page inside the Docker image carried 20 copies of it. Verified
  // 2026-07-21: `getent hosts mel.audio` returns nothing; mel-voice.fly.dev resolves.
  // If mel.audio is ever bought and pointed at the fly app, change this ONE line and the
  // install command below back, plus the two copies in the WSL docs.
  url: "https://mel-voice.fly.dev",
  description: "Mel is one cloned voice in eight moods: warm, supportive, excited, soothing, curious, playful, earnest, and tender. All of it runs on a machine you own.",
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
  // The bare address, printed in the footer fine print — the footer's own contact mark (the
  // /contact page carries the same address since 2026-07-14; the "Ask about the work" pills were retired 2026-07-03: the site stopped
  // asking; the address just sits there like a phone number on the back of the can).
  contactEmail: "hello@ifinilabs.com",
  // The footer's contact eyebrow label (copy lives here, not in the component).
  contactLabel: "Contact",
  // The nav's one text action (Giga's "Sign in" slot — one short word, like live).
  // Points at the dedicated /request page (2026-07-14 as /contact; URL renamed
  // 2026-07-19 so the link and its label finally agree). (The "Play" pill was retired
  // 2026-07-03 with the rest of the CTA chrome; /#voice stays reachable via the
  // Voice menu's "Every mood".)
  signIn: { label: "Request", href: "/request" },
  // The /how-it-works close. That page plays NO audio (its own docblock says so), so the
  // close asserts the fact, not the visitor's memory — the old "What you just heard /
  // Everything you heard…" pair narrated a listening experience a direct visitor never had
  // (the same eyebrow was already rejected on home 2026-07-09 for the same reason).
  cta: {
    eyebrow: "The demonstration",
    title: "Every clip on this site came from one voice, on one machine.",
    // Product name "Iris" is deliberately kept OUT of visitor copy (2026-07-15, user:
    // "single name" — a cold visitor meets only "Mel"). Internally it's still the Iris
    // engine; the marketing path just says "the voice engine". Don't re-add the name here.
    copy: "Mel is a demonstration of the voice engine: a single cloned voice carrying eight different feelings, generated and played entirely on a machine you own.",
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
    // Line 2 deliberately carries NO persona pronoun (user 2026-07-01: drop the she/her
    // framing here) — it extends the pulse metaphor instead of narrating the orb UI.
    h1: ["A voice with a pulse.", "Close enough to feel."],
    // Frames Iris as a self-hosted personal agent, privacy as the hook (user 2026-07-12:
    // "self-hosted personal agent," shorter is better; trimmed to just that line 2026-07-14, user
    // — the "never leaves the room" tail dropped). The plain specs ("eight," "cloned," "graphics
    // card") stay on /how-it-works, which is allowed to state them. Mirrored by a verify.mjs
    // homepage invariant ("A self-hosted personal agent"); update that needle if this line changes.
    sub: "A self-hosted personal agent.",
    // Full-bleed image wallpaper (user 2026-07-03: restore the wallpaper — the
    // procedural HeroOcean showed only a flat painted bed wherever WebGL was gated
    // off (reduced-motion / narrow / save-data / no-WebGL2 / slow-frame kill), which
    // read as "lost wallpaper"). HeroOcean.tsx is kept in the tree but is no longer
    // the default; swap it back into Hero.tsx to try the moving-water hero. Photo
    // heroes live in _backlog/vista-*. Served locally (SELF_HOST). Swap the wallpaper
    // by overwriting public/hero-home.webp in place — the bg path stays stable.
    // Live wallpaper (user 2026-07-09): the Big Sur coast sunset (was misty-hills-tree,
    // now backed up at _backlog/vista-misty-hills-tree.webp). Warm ember horizon behind
    // the headline, deep-navy top for the nav; the hero scrim keeps white text legible.
    bg: "/hero-home.webp",
  },
  voice: {
    // (The /voices page and its whale-ocean YouTube ambient were retired
    // 2026-07-03; the underwater feeling lives on the homepage hero now, drawn
    // procedurally by HeroOcean.)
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
        line: "Hey. I'm so glad you came. Wherever you land, I'll meet you.",
        src: "/audio/greeting/greeting.wav",
        centerLine: "You don't have to reach for anything. I'm right here.",
        centerSrc: "/audio/greeting/center.wav",
        signature: "Mel, every side",
      },
      // Accessibility: the orb stays one real, focusable <button>. `ariaLabel` is a TERSE
      // accessible NAME; `roster` is the longer DESCRIPTION (wired via aria-describedby in
      // MoodPlayer) — it maps the moods + the arrow-key controls, so the name stays short on
      // every refocus while the how-to is available on demand.
      ariaLabel: "Mel. Press to listen.",
      roster: "Use the arrow keys to move between Mel's moods: up for the lit-up ones, down for the calm ones, left and right for the range between. Press Enter to hear the selected mood, Home for Mel's center, Escape to stop. After the greeting, each press at the center reads a short page aloud: The house, The peach, then The letter. Mel is one voice in eight moods: excited, playful, supportive, curious, warm, earnest, soothing, and tender.",
    },
    // SHE READS (2026-07-02, QUOTES-PROPOSAL.txt + its addendum): a small book —
    // THREE short pages, each read whole in four registers. A written page is a
    // different kind of speech from the orb's companion lines, and each page is
    // authored to elicit a specific behavior (interiority / momentum / pacing
    // extremes). Takes are chunk-stitched through the verified pipeline
    // (scripts/gen-stitch-longform.mjs <key>); each take's marks are COMPUTED from
    // its measured chunk boundaries (the stitch gaps land at known text fractions:
    // quiet 0.38/0.74, bright 0.31/0.88, letter 0.57/0.73) — recompute from the
    // printed chunk durs if a take is regenerated. The retired companion-monologue
    // takes (<mood>-intro.wav) remain on disk, unrendered.
    longform: {
      // The door frame (2026-07-04 seam pass): same bare mono label treatment as the
      // voice section's "The voice" — both circles open with an identical threshold,
      // which is the typographic half of their separation (the other half is the
      // luminance dip in app/page.tsx). Declarative family, no glyph, no imperative.
      eyebrow: "The reading",
      // "with different cadences" was a technical hedge on a warm sentence (a visitor
      // doesn't think in cadences); dropped 2026-07-09.
      heading: "Mel reads you a few pages.",
      // THE CUT (2026-07-12, clip audit): 11 takes -> 7, three pages. Every clip
      // was technically clean (no clipping/clicks, matched levels), so the cuts
      // were redundancy/expressiveness: house-tenderSorrow breathed identically to
      // soothing (pause-profile r=0.95, same pitch/tempo); bright-warm was the
      // flattest read of the set (f0 IQR 12.5) on the delight page; letter-earnest
      // was the fastest, least-paused read (3.75 w/s) on the held-pause page; and
      // "The long breath" page duplicated the orb's excited signature moment from
      // section 01 (same "I got the call" beat). Wavs + words.json all remain in
      // public/audio/longform/, unrendered - restore by re-adding the take blocks.
      pages: [
        {
          key: "house", title: "The house",
          // Copy-law pass (2026-07-09, loop): the em dash after "noise" broke the
          // site's "no em dashes, anywhere, ever" law (content.ts:396) in the one
          // serif block a visitor reads slowly. Swapped for an ellipsis, which is
          // the SYNC-SAFE fix: it stays a single whitespace-delimited token at the
          // same index, so every take's words[]/display pairing (LongformPlayer
          // splits on \s+ and pairs positionally) is untouched, and the read-along
          // light still glides the same authored breath. The four takes' words[14]
          // "—" tokens are updated to "…" in lockstep below.
          transcript: "The house gets quiet around this hour. I used to fill it with noise … the radio, the dishes, anything. Now I let it stay quiet, and I sit with whatever the day left behind. Some nights that's a lot. Some nights it's almost nothing. Either way, I stay until it settles.",
          takes: [
            // 15.13s, chunks 5.9/5.1/3.7 + 0.22s gaps
            { key: "warm", label: "Warm", accent: "#e8a23c", dur: "~15s",
              src: "/audio/longform/passage-quiet-warm.wav",
              wordsDur: 15.135,
              words: [{ word: "The", start: 0.04, end: 0.12 }, { word: "house", start: 0.16, end: 0.48 }, { word: "gets", start: 0.561, end: 0.881 }, { word: "quiet", start: 1.021, end: 1.461 }, { word: "around", start: 1.562, end: 1.842 }, { word: "this", start: 1.862, end: 2.042 }, { word: "hour.", start: 2.162, end: 2.522 }, { word: "I", start: 2.883, end: 2.903 }, { word: "used", start: 2.963, end: 3.103 }, { word: "to", start: 3.123, end: 3.183 }, { word: "fill", start: 3.223, end: 3.403 }, { word: "it", start: 3.443, end: 3.503 }, { word: "with", start: 3.543, end: 3.664 }, { word: "noise", start: 3.744, end: 4.184 }, { word: "…", start: 4.314, end: 4.314 }, { word: "the", start: 4.444, end: 4.524 }, { word: "radio,", start: 4.564, end: 4.885 }, { word: "the", start: 5.365, end: 5.445 }, { word: "dishes,", start: 5.485, end: 5.906 }, { word: "anything.", start: 5.926, end: 6.226 }, { word: "Now", start: 6.226, end: 6.366 }, { word: "I", start: 6.486, end: 6.506 }, { word: "let", start: 6.566, end: 6.686 }, { word: "it", start: 6.706, end: 6.787 }, { word: "stay", start: 6.827, end: 7.007 }, { word: "quiet,", start: 7.047, end: 7.447 }, { word: "and", start: 7.767, end: 7.868 }, { word: "I", start: 7.948, end: 7.968 }, { word: "sit", start: 8.068, end: 8.268 }, { word: "with", start: 8.328, end: 8.468 }, { word: "whatever", start: 8.488, end: 8.828 }, { word: "the", start: 8.869, end: 8.949 }, { word: "day", start: 9.009, end: 9.189 }, { word: "left", start: 9.269, end: 9.449 }, { word: "behind.", start: 9.469, end: 9.91 }, { word: "Some", start: 10.17, end: 10.33 }, { word: "nights", start: 10.35, end: 10.63 }, { word: "that's", start: 10.67, end: 10.85 }, { word: "a", start: 10.89, end: 10.91 }, { word: "lot.", start: 10.971, end: 11.251 }, { word: "Some", start: 11.531, end: 11.711 }, { word: "nights", start: 11.731, end: 11.972 }, { word: "it's", start: 12.032, end: 12.132 }, { word: "almost", start: 12.172, end: 12.472 }, { word: "nothing.", start: 12.532, end: 12.812 }, { word: "Either", start: 12.832, end: 13.033 }, { word: "way,", start: 13.093, end: 13.333 }, { word: "I", start: 13.853, end: 13.873 }, { word: "stay", start: 13.953, end: 14.194 }, { word: "until", start: 14.254, end: 14.534 }, { word: "it", start: 14.574, end: 14.654 }, { word: "settles.", start: 14.734, end: 15.095 }],
              marks: [{ t: 0, x: 0 }, { t: 0.4, x: 0.38 }, { t: 0.75, x: 0.74 }, { t: 1, x: 1 }] },
            // 15.18s, chunks 5.9/5.0/3.7 + 0.30s gaps
            { key: "soothing", label: "Soothing", accent: "#7aa7e8", dur: "~15s",
              src: "/audio/longform/passage-quiet-soothing.wav",
              wordsDur: 15.181,
              words: [{ word: "The", start: 0.02, end: 0.1 }, { word: "house", start: 0.16, end: 0.381 }, { word: "gets", start: 0.401, end: 0.561 }, { word: "quiet", start: 0.621, end: 0.921 }, { word: "around", start: 0.941, end: 1.142 }, { word: "this", start: 1.162, end: 1.302 }, { word: "hour.", start: 1.342, end: 1.582 }, { word: "I", start: 1.883, end: 1.903 }, { word: "used", start: 1.963, end: 2.123 }, { word: "to", start: 2.143, end: 2.203 }, { word: "fill", start: 2.263, end: 2.423 }, { word: "it", start: 2.463, end: 2.524 }, { word: "with", start: 2.564, end: 2.684 }, { word: "noise", start: 2.804, end: 3.265 }, { word: "…", start: 3.455, end: 3.455 }, { word: "the", start: 3.645, end: 3.725 }, { word: "radio,", start: 3.785, end: 4.086 }, { word: "the", start: 4.246, end: 4.326 }, { word: "dishes,", start: 4.406, end: 4.987 }, { word: "anything.", start: 5.388, end: 5.808 }, { word: "Now", start: 6.209, end: 6.329 }, { word: "I", start: 6.429, end: 6.449 }, { word: "let", start: 6.489, end: 6.609 }, { word: "it", start: 6.629, end: 6.709 }, { word: "stay", start: 6.77, end: 6.97 }, { word: "quiet,", start: 7.03, end: 7.43 }, { word: "and", start: 7.731, end: 7.831 }, { word: "I", start: 7.891, end: 7.911 }, { word: "sit", start: 8.011, end: 8.172 }, { word: "with", start: 8.232, end: 8.372 }, { word: "whatever", start: 8.432, end: 8.752 }, { word: "the", start: 8.792, end: 8.872 }, { word: "day", start: 8.933, end: 9.073 }, { word: "left", start: 9.133, end: 9.353 }, { word: "behind.", start: 9.433, end: 9.914 }, { word: "Some", start: 10.174, end: 10.355 }, { word: "nights", start: 10.375, end: 10.615 }, { word: "that's", start: 10.655, end: 10.815 }, { word: "a", start: 10.855, end: 10.875 }, { word: "lot.", start: 10.935, end: 11.196 }, { word: "Some", start: 11.556, end: 11.716 }, { word: "nights", start: 11.757, end: 11.977 }, { word: "it's", start: 12.037, end: 12.117 }, { word: "almost", start: 12.157, end: 12.458 }, { word: "nothing.", start: 12.538, end: 12.818 }, { word: "Either", start: 12.858, end: 13.078 }, { word: "way,", start: 13.138, end: 13.319 }, { word: "I", start: 13.479, end: 13.499 }, { word: "stay", start: 13.699, end: 14 }, { word: "until", start: 14.08, end: 14.4 }, { word: "it", start: 14.46, end: 14.54 }, { word: "settles.", start: 14.801, end: 15.141 }],
              marks: [{ t: 0, x: 0 }, { t: 0.4, x: 0.38 }, { t: 0.75, x: 0.74 }, { t: 1, x: 1 }] },
            // 16.61s, chunks 5.8/6.5/3.9 + 0.22s gaps
            { key: "earnest", label: "Earnest", accent: "#8f7ae0", dur: "~17s",
              src: "/audio/longform/passage-quiet-earnest.wav",
              wordsDur: 16.608,
              words: [{ word: "The", start: 0.02, end: 0.1 }, { word: "house", start: 0.16, end: 0.38 }, { word: "gets", start: 0.42, end: 0.58 }, { word: "quiet", start: 0.64, end: 1 }, { word: "around", start: 1.041, end: 1.281 }, { word: "this", start: 1.281, end: 1.421 }, { word: "hour.", start: 1.481, end: 1.761 }, { word: "I", start: 2.061, end: 2.081 }, { word: "used", start: 2.141, end: 2.281 }, { word: "to", start: 2.301, end: 2.361 }, { word: "fill", start: 2.441, end: 2.601 }, { word: "it", start: 2.641, end: 2.721 }, { word: "with", start: 2.741, end: 2.881 }, { word: "noise", start: 2.961, end: 3.422 }, { word: "…", start: 3.602, end: 3.602 }, { word: "the", start: 3.782, end: 3.862 }, { word: "radio,", start: 3.922, end: 4.242 }, { word: "the", start: 4.382, end: 4.482 }, { word: "dishes,", start: 4.562, end: 5.002 }, { word: "anything.", start: 5.243, end: 5.723 }, { word: "Now", start: 6.083, end: 6.223 }, { word: "I", start: 6.323, end: 6.343 }, { word: "let", start: 6.423, end: 6.543 }, { word: "it", start: 6.583, end: 6.663 }, { word: "stay", start: 7.284, end: 7.504 }, { word: "quiet,", start: 7.564, end: 8.004 }, { word: "and", start: 8.564, end: 8.664 }, { word: "I", start: 8.784, end: 8.804 }, { word: "sit", start: 9.004, end: 9.205 }, { word: "with", start: 9.285, end: 9.465 }, { word: "whatever", start: 9.685, end: 10.025 }, { word: "the", start: 10.065, end: 10.145 }, { word: "day", start: 10.205, end: 10.365 }, { word: "left", start: 10.485, end: 10.705 }, { word: "behind.", start: 10.785, end: 11.226 }, { word: "Some", start: 11.506, end: 11.666 }, { word: "nights", start: 11.686, end: 11.946 }, { word: "that's", start: 11.986, end: 12.166 }, { word: "a", start: 12.226, end: 12.246 }, { word: "lot.", start: 12.306, end: 12.466 }, { word: "Some", start: 12.806, end: 12.986 }, { word: "nights", start: 13.026, end: 13.247 }, { word: "it's", start: 13.287, end: 13.387 }, { word: "almost", start: 13.427, end: 13.667 }, { word: "nothing.", start: 13.707, end: 14.067 }, { word: "Either", start: 14.167, end: 14.367 }, { word: "way,", start: 14.427, end: 14.627 }, { word: "I", start: 15.167, end: 15.187 }, { word: "stay", start: 15.268, end: 15.508 }, { word: "until", start: 15.608, end: 15.888 }, { word: "it", start: 15.948, end: 16.028 }, { word: "settles.", start: 16.128, end: 16.548 }],
              marks: [{ t: 0, x: 0 }, { t: 0.36, x: 0.38 }, { t: 0.76, x: 0.74 }, { t: 1, x: 1 }] },
          ],
        },
        {
          key: "peach", title: "The peach",
          transcript: "So the market on Fifth finally reopened. The one with the crooked awning. I walked the whole length of it twice, bought exactly one peach, and ate it standing up like it was the best decision I'd made all year. Honestly? It might have been.",
          takes: [
            // 16.44s, chunks 5.9/8.2/1.9 + 0.17s gaps
            // 15.89s, chunks 5.4/8.5/1.6 + 0.20s gaps
            { key: "playful", label: "Playful", accent: "#e07ab0", dur: "~16s",
              src: "/audio/longform/passage-bright-playful.wav",
              wordsDur: 15.887,
              words: [{ word: "So", start: 0.06, end: 0.16 }, { word: "the", start: 0.44, end: 0.52 }, { word: "market", start: 0.62, end: 1.06 }, { word: "on", start: 1.241, end: 1.381 }, { word: "Fifth", start: 1.561, end: 1.921 }, { word: "finally", start: 2.121, end: 2.541 }, { word: "reopened.", start: 3.061, end: 3.742 }, { word: "The", start: 3.822, end: 3.902 }, { word: "one", start: 4.022, end: 4.182 }, { word: "with", start: 4.222, end: 4.342 }, { word: "the", start: 4.362, end: 4.422 }, { word: "crooked", start: 4.482, end: 4.782 }, { word: "awning.", start: 4.922, end: 5.302 }, { word: "I", start: 5.702, end: 5.722 }, { word: "walked", start: 5.803, end: 6.143 }, { word: "the", start: 6.343, end: 6.423 }, { word: "whole", start: 6.503, end: 6.743 }, { word: "length", start: 6.783, end: 7.043 }, { word: "of", start: 7.083, end: 7.143 }, { word: "it", start: 7.183, end: 7.263 }, { word: "twice,", start: 7.463, end: 7.943 }, { word: "bought", start: 8.344, end: 8.584 }, { word: "exactly", start: 8.604, end: 9.064 }, { word: "one", start: 9.224, end: 9.364 }, { word: "peach,", start: 9.424, end: 9.804 }, { word: "and", start: 10.024, end: 10.124 }, { word: "ate", start: 10.264, end: 10.405 }, { word: "it", start: 10.445, end: 10.545 }, { word: "standing", start: 10.925, end: 11.345 }, { word: "up", start: 11.385, end: 11.525 }, { word: "like", start: 11.825, end: 11.985 }, { word: "it", start: 12.005, end: 12.065 }, { word: "was", start: 12.065, end: 12.185 }, { word: "the", start: 12.205, end: 12.285 }, { word: "best", start: 12.505, end: 12.786 }, { word: "decision", start: 12.846, end: 13.266 }, { word: "I'd", start: 13.366, end: 13.466 }, { word: "made", start: 13.506, end: 13.686 }, { word: "all", start: 13.726, end: 13.846 }, { word: "year.", start: 13.866, end: 14.066 }, { word: "Honestly?", start: 14.366, end: 14.786 }, { word: "It", start: 15.087, end: 15.187 }, { word: "might", start: 15.247, end: 15.447 }, { word: "have", start: 15.447, end: 15.567 }, { word: "been.", start: 15.587, end: 15.787 }],
              marks: [{ t: 0, x: 0 }, { t: 0.35, x: 0.31 }, { t: 0.89, x: 0.88 }, { t: 1, x: 1 }] },
          ],
        },
        {
          key: "letter", title: "The letter",
          transcript: "There's a letter in the second drawer that I never sent. Every spring I take it out, read it twice, and put it back under the good scissors. I always mean to burn it. I never do. Some things you keep not to remember, but to prove you were there.",
          takes: [
            // 15.34s, chunks 8.6/2.6/3.7 + 0.22s gaps
            { key: "warm", label: "Warm", accent: "#e8a23c", dur: "~15s",
              src: "/audio/longform/passage-letter-warm.wav",
              wordsDur: 15.34,
              words: [{ word: "There's", start: 0.02, end: 0.24 }, { word: "a", start: 0.28, end: 0.3 }, { word: "letter", start: 0.401, end: 0.701 }, { word: "in", start: 0.941, end: 1.001 }, { word: "the", start: 1.041, end: 1.121 }, { word: "second", start: 1.222, end: 1.522 }, { word: "drawer", start: 1.562, end: 1.862 }, { word: "that", start: 1.983, end: 2.123 }, { word: "I", start: 2.203, end: 2.223 }, { word: "never", start: 2.283, end: 2.503 }, { word: "sent.", start: 2.623, end: 2.984 }, { word: "Every", start: 3.284, end: 3.444 }, { word: "spring", start: 3.525, end: 3.785 }, { word: "I", start: 3.865, end: 3.885 }, { word: "take", start: 3.925, end: 4.125 }, { word: "it", start: 4.145, end: 4.205 }, { word: "out,", start: 4.266, end: 4.426 }, { word: "read", start: 5.107, end: 5.247 }, { word: "it", start: 5.287, end: 5.347 }, { word: "twice,", start: 5.407, end: 5.848 }, { word: "and", start: 6.268, end: 6.408 }, { word: "put", start: 7.129, end: 7.269 }, { word: "it", start: 7.309, end: 7.37 }, { word: "back", start: 7.41, end: 7.59 }, { word: "under", start: 7.65, end: 7.83 }, { word: "the", start: 7.85, end: 7.93 }, { word: "good", start: 7.99, end: 8.131 }, { word: "scissors.", start: 8.191, end: 8.571 }, { word: "I", start: 8.932, end: 8.952 }, { word: "always", start: 9.192, end: 9.432 }, { word: "mean", start: 9.492, end: 9.632 }, { word: "to", start: 9.673, end: 9.733 }, { word: "burn", start: 9.793, end: 9.973 }, { word: "it.", start: 10.013, end: 10.113 }, { word: "I", start: 10.834, end: 10.854 }, { word: "never", start: 10.914, end: 11.134 }, { word: "do.", start: 11.174, end: 11.275 }, { word: "Some", start: 11.675, end: 11.835 }, { word: "things", start: 11.855, end: 12.096 }, { word: "you", start: 12.116, end: 12.216 }, { word: "keep", start: 12.256, end: 12.416 }, { word: "not", start: 12.536, end: 12.676 }, { word: "to", start: 12.737, end: 12.797 }, { word: "remember,", start: 12.877, end: 13.337 }, { word: "but", start: 13.598, end: 13.738 }, { word: "to", start: 14.038, end: 14.118 }, { word: "prove", start: 14.238, end: 14.659 }, { word: "you", start: 14.799, end: 14.899 }, { word: "were", start: 14.919, end: 15.039 }, { word: "there.", start: 15.06, end: 15.28 }],
              marks: [{ t: 0, x: 0 }, { t: 0.57, x: 0.57 }, { t: 0.75, x: 0.73 }, { t: 1, x: 1 }] },
            // 13.79s, chunks 8.1/2.5/2.8 + 0.20s gaps
            { key: "playful", label: "Playful", accent: "#e07ab0", dur: "~14s",
              src: "/audio/longform/passage-letter-playful.wav",
              wordsDur: 13.794,
              words: [{ word: "There's", start: 0, end: 0.16 }, { word: "a", start: 0.2, end: 0.22 }, { word: "letter", start: 0.3, end: 0.541 }, { word: "in", start: 0.601, end: 0.641 }, { word: "the", start: 0.661, end: 0.741 }, { word: "second", start: 0.821, end: 1.121 }, { word: "drawer", start: 1.161, end: 1.481 }, { word: "that", start: 1.862, end: 1.982 }, { word: "I", start: 2.062, end: 2.102 }, { word: "never", start: 2.142, end: 2.382 }, { word: "sent.", start: 2.482, end: 2.763 }, { word: "Every", start: 3.043, end: 3.183 }, { word: "spring", start: 3.303, end: 3.664 }, { word: "I", start: 3.824, end: 3.844 }, { word: "take", start: 3.904, end: 4.104 }, { word: "it", start: 4.124, end: 4.204 }, { word: "out,", start: 4.304, end: 4.525 }, { word: "read", start: 4.985, end: 5.125 }, { word: "it", start: 5.165, end: 5.225 }, { word: "twice,", start: 5.265, end: 5.706 }, { word: "and", start: 6.306, end: 6.386 }, { word: "put", start: 6.426, end: 6.547 }, { word: "it", start: 6.567, end: 6.627 }, { word: "back", start: 6.667, end: 6.907 }, { word: "under", start: 7.047, end: 7.227 }, { word: "the", start: 7.247, end: 7.327 }, { word: "good", start: 7.367, end: 7.508 }, { word: "scissors.", start: 7.568, end: 8.008 }, { word: "I", start: 8.388, end: 8.408 }, { word: "always", start: 8.549, end: 8.909 }, { word: "mean", start: 8.989, end: 9.169 }, { word: "to", start: 9.229, end: 9.289 }, { word: "burn", start: 9.389, end: 9.61 }, { word: "it.", start: 9.67, end: 9.79 }, { word: "I", start: 10.03, end: 10.05 }, { word: "never", start: 10.15, end: 10.41 }, { word: "do.", start: 10.511, end: 10.611 }, { word: "Some", start: 11.011, end: 11.191 }, { word: "things", start: 11.231, end: 11.431 }, { word: "you", start: 11.451, end: 11.552 }, { word: "keep", start: 11.592, end: 11.752 }, { word: "not", start: 11.832, end: 11.972 }, { word: "to", start: 12.032, end: 12.092 }, { word: "remember,", start: 12.152, end: 12.573 }, { word: "but", start: 12.673, end: 12.773 }, { word: "to", start: 12.813, end: 12.873 }, { word: "prove", start: 12.953, end: 13.233 }, { word: "you", start: 13.253, end: 13.333 }, { word: "were", start: 13.373, end: 13.494 }, { word: "there.", start: 13.514, end: 13.734 }],
              marks: [{ t: 0, x: 0 }, { t: 0.59, x: 0.57 }, { t: 0.79, x: 0.73 }, { t: 1, x: 1 }] },
            // 13.85s, chunks 7.3/2.0/4.0 + 0.32s gaps
            { key: "tenderSorrow", label: "Tender", accent: "#6b7a99", dur: "~14s",
              src: "/audio/longform/passage-letter-tenderSorrow.wav",
              wordsDur: 13.852,
              words: [{ word: "There's", start: 0.02, end: 0.22 }, { word: "a", start: 0.26, end: 0.28 }, { word: "letter", start: 0.36, end: 0.621 }, { word: "in", start: 0.701, end: 0.781 }, { word: "the", start: 0.801, end: 0.881 }, { word: "second", start: 0.981, end: 1.301 }, { word: "drawer", start: 1.361, end: 1.581 }, { word: "that", start: 1.661, end: 1.862 }, { word: "I", start: 2.262, end: 2.282 }, { word: "never", start: 2.342, end: 2.582 }, { word: "sent.", start: 2.682, end: 2.943 }, { word: "Every", start: 3.243, end: 3.403 }, { word: "spring", start: 3.503, end: 3.783 }, { word: "I", start: 3.863, end: 3.883 }, { word: "take", start: 3.923, end: 4.124 }, { word: "it", start: 4.144, end: 4.224 }, { word: "out,", start: 4.284, end: 4.464 }, { word: "read", start: 4.824, end: 4.964 }, { word: "it", start: 4.984, end: 5.044 }, { word: "twice,", start: 5.084, end: 5.565 }, { word: "and", start: 5.705, end: 5.805 }, { word: "put", start: 5.845, end: 5.965 }, { word: "it", start: 5.985, end: 6.045 }, { word: "back", start: 6.085, end: 6.266 }, { word: "under", start: 6.346, end: 6.506 }, { word: "the", start: 6.526, end: 6.606 }, { word: "good", start: 6.646, end: 6.806 }, { word: "scissors.", start: 6.846, end: 7.246 }, { word: "I", start: 7.707, end: 7.727 }, { word: "always", start: 7.767, end: 8.007 }, { word: "mean", start: 8.047, end: 8.207 }, { word: "to", start: 8.247, end: 8.307 }, { word: "burn", start: 8.367, end: 8.568 }, { word: "it.", start: 8.608, end: 8.708 }, { word: "I", start: 9.048, end: 9.088 }, { word: "never", start: 9.128, end: 9.328 }, { word: "do.", start: 9.388, end: 9.448 }, { word: "Some", start: 9.949, end: 10.109 }, { word: "things", start: 10.149, end: 10.449 }, { word: "you", start: 10.489, end: 10.569 }, { word: "keep", start: 10.609, end: 10.79 }, { word: "not", start: 10.89, end: 11.13 }, { word: "to", start: 11.23, end: 11.31 }, { word: "remember,", start: 11.41, end: 11.83 }, { word: "but", start: 11.951, end: 12.091 }, { word: "to", start: 12.211, end: 12.351 }, { word: "prove", start: 12.891, end: 13.192 }, { word: "you", start: 13.232, end: 13.332 }, { word: "were", start: 13.352, end: 13.492 }, { word: "there.", start: 13.512, end: 13.752 }],
              marks: [{ t: 0, x: 0 }, { t: 0.54, x: 0.57 }, { t: 0.71, x: 0.73 }, { t: 1, x: 1 }] },
          ],
        },
      ],
    },
    // "The readings" - integrated INTO the orb (2026-07-12, user: "just
    // integrate it in"; the coda title row below the orb was removed the same
    // day). After her greeting, each press at her CENTER reads the next page -
    // house, peach, letter, around again - each in its own register, the orb
    // drifting into that register's colour while she reads. MoodPlayer consumes
    // this data; a finished page turns, a hushed one repeats. The retired
    // renderers stay on disk with restore notes in their headers: LongformPlayer
    // (the lantern section) and LongformBreath (the coda row). The `longform`
    // data above stays live - the readings play from it.
    longformBreath: {
      reads: [
        { pageKey: "house", takeKey: "soothing" },
        { pageKey: "peach", takeKey: "playful" },
        { pageKey: "letter", takeKey: "warm" },
      ],
    },
    // (Iteration C, "the handoff" — a mid-read register handoff with provenance
    // underlines — was SHELVED 2026-07-06 to _backlog/LongformHandoff.tsx; its
    // `longformHandoff` content block goes back here on restore, see the file
    // header. A grid-spread re-set of the same engine — iteration D — was tried
    // and removed the same day.)
    // Eight sides of one voice. Each `line` is BOTH her signature audio AND the caption
    // shown when you reach that side of the orb, so caption == audio by construction.
    // The lines are CONTEXT-FREE on purpose: with no UI and no conversation, each must
    // stand alone as "this is a side of me", never a reply to an unstated situation.
    // `name` = the human name that signs in beneath her line; `lean` = how she turns
    // toward you on the orb's horizontal axis (-1 held / +1 leans in / 0 a vertical pole).
    // 2026-07-04: for the 6 moods whose signature clip was still 06-26/28, the SIGNATURE (first-press
    // line) was promoted to a fresher 7/2 alt take, and each old signature was demoted into that side's
    // alt pool (nothing lost). soothing (07-02) + curious (v2, 07-01) were already fresh — unchanged.
    moods: [
      { key: "warm",       label: "Warm",       name: "June",    tone: "Everyday closeness",      accent: "#e8a23c", arousal: 0.45, lean: -1,
        line: "My mom hummed the same little tune every time she cooked. Caught myself doing it tonight, out of nowhere.",
        src: "/audio/personas/warm.wav" },
      { key: "supportive", label: "Supportive", name: "Tess",    tone: "In your corner",          accent: "#6cc04a", arousal: 0.66, lean: -1,
        line: "Someone sat with me through the worst week of my life and never once told me to cheer up. I still think about that.",
        src: "/audio/personas/supportive.wav" },
      { key: "excited",    label: "Excited",    name: "Mara",    tone: "Lit up, can't wait",      accent: "#ff7a59", arousal: 0.95, lean: 0,
        // (em dash → ellipsis 2026-07-12, the "no em dashes, anywhere, ever" law — same
        // fix as the house transcript; the caption is static, the audio is untouched.)
        line: "I got the call. They want me to start in two weeks … I've read the email four times just to be sure it's real.",
        src: "/audio/personas/excited.wav" },
      { key: "soothing",   label: "Soothing",   name: "Nora",    tone: "Quiet, unhurried",        accent: "#7aa7e8", arousal: 0.15, lean: -1,
        line: "The rain just stopped. It's gone that particular kind of quiet where all you can hear is the gutters still dripping.",
        src: "/audio/personas/soothing.wav" },
      // Four more feelings — the registers that make a voice feel like a person,
      // not just a comfort. Real personas in the backend (curious/playful/earnest/
      // tender-sorrow), each on her own short "her" reference clip; all four are
      // generated (verify_failed==0) and playable. (To add a future side: drop in its
      // clip, give it a `src`, set `coming: true` until staged — the orb still supports it.)
      { key: "curious",       label: "Curious",       name: "Remy",    tone: "Wondering out loud",       accent: "#4fb6c4", arousal: 0.58, lean: 1,
        line: "There's a door in this building I've never once seen open. Today it was open. So now, obviously, I can't think about anything else.",
        src: "/audio/personas/curious.wav" },
      { key: "playful",       label: "Playful",       name: "Frankie", tone: "Wry, quick",               accent: "#e07ab0", arousal: 0.82, lean: 1,
        line: "I just lost an argument to a vending machine. It kept my dollar, my dignity.",
        src: "/audio/personas/playful.wav" },
      { key: "earnest",       label: "Earnest",       name: "Jude",    tone: "Honest, considered",        accent: "#8f7ae0", arousal: 0.32, lean: 1,
        line: "I used to call it luck when something worked out. I've stopped saying that. It was never only luck.",
        src: "/audio/personas/earnest.wav" },
      { key: "tenderSorrow",  label: "Tender",         name: "Cora",    tone: "Quiet, close to grief",     accent: "#6b7a99", arousal: 0.05, lean: 0,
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
    caption: "The same words. Four meanings.",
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
    takes: [
      { key: "fond",     label: "Fond",     accent: "#e8a23c", src: "/audio/range/fond.wav" },
      { key: "confront", label: "Confront", accent: "#8f7ae0", src: "/audio/range/confront.wav" },
      { key: "teasing",  label: "Teasing",  accent: "#e07ab0", src: "/audio/range/teasing.wav" },
      { key: "wounded",  label: "Wounded",  accent: "#6b7a99", src: "/audio/range/wounded.wav" },
    ],
  },
  cta: {
    eyebrow: "Before you go",
    h2: "One voice. One GPU. One machine.",
    // Copy retired 2026-07-12 (user): the h2 now carries the whole close — the
    // one-machine fact stated flat, nothing beneath it. (The 2026-07-09 "pure
    // address" line lived here; see git history.)
    // Portrait panel beside the copy (giga careers/customer-story idiom: inline media
    // in the light section). The NIGHT-WINDOWS ambient loop (portraitVideo, 4:5) — user
    // prefers it (2026-07-09) over the blue-hour still. Set portraitImage to a still to
    // swap it back; the blue-hour woman-lit-by-phone still is at /assets/cta-blue-hour.jpg
    // (a document, not a mood; ~9:16, wants a 5:7 frame). Other alternates in _backlog/
    // (art-*, vista-*, incl. vista-mountain-peak).
    portraitVideo: "/assets/videos/home/windows-night.mp4",
    portraitPoster: "/assets/videos/home/windows-night-poster.webp",
    video: "/assets/videos/home/footer-ambient.mp4",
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
 * even products"): four phases on one progress line, each a product-style name
 * plus a clipped noun line plus a status word. No dates are invented; statuses
 * mirror docs/ROADMAP.md and the 2026-07-19 container ship. When the backend
 * moves, update `roadmap.phases` (state: done → the line has passed it,
 * current → the pulse sits here, ahead → hollow).
 * Copy law (user, 2026-07-03): no em dashes, anywhere, ever.
 */
export const howItWorks = {
  accent: "#e8a23c",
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
  // 02 — the roadmap. Phase names read like products (The studio is literally
  // the /studio surface; Live is the destination). Descs are clipped noun
  // lines, no trailing periods (the mini/feature convention), and say WHAT,
  // never how or why. Statuses are words, not invented quarters.
  roadmap: {
    label: "Roadmap",
    phases: [
      { name: "The voice", desc: "Eight moods, one identity", status: "Shipped", state: "done" as const },
      { name: "The studio", desc: "The engine in one container", status: "Shipped", state: "done" as const },
      { name: "Longform", desc: "Paragraph-length speech", status: "In progress", state: "current" as const },
      { name: "Live", desc: "Real-time conversation", status: "Planned", state: "ahead" as const },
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
 * present-tense, homepage register ("A voice with a pulse."). Console keeps its dark glass.
 */
export const studio = {
  hero: {
    label: "Coming soon",
    // Read by the copy of this page baked into the Docker image (NEXT_PUBLIC_MEL_BUNDLED=1).
    // "Coming soon" is the public page's honest state and a flat contradiction in the image:
    // the reader has already downloaded 12 GB and started it. Same for the lead, which sends
    // them to a homepage that build does not contain.
    bundledLabel: "Installed",
    title: "Reach in, and Mel answers.",
    // one line, in the site's voice. It places you; it does not teach the controls. NO she/her
    // (site copy rule, user 2026-07-02): the name Mel carries every reference a pronoun would.
    lead: "The same voice from the homepage, tuned to the hour you're in.",
    bundledLead: "Running on this machine. Nothing you type or hear leaves it.",
    minis: [],
    // The hero is the SAME coast-sunset file as the homepage hero (public/hero-home.webp,
    // rendered directly in app/studio/page.tsx) — deliberate rhyme with the lead ("The same
    // voice from the homepage"), and one file instead of a byte-identical duplicate. NOTE THE
    // COUPLING: content.ts documents that home wallpaper swaps overwrite hero-home.webp in
    // place, so a home swap restyles this hero too; if that stops being wanted, ship a
    // distinct file again. The console card's backdrop is studio-scene.webp (olive branch,
    // sunlit wall). (The door-crop studio hero went unused — parked at _backlog/studio-hero.webp;
    // the full door still washes /how-it-works.)
  },
  // 02 — the instrument, built as giga.ai builds a product section: text on the LEFT, the
  // working UI in a contained rounded canvas card on the RIGHT (never a UI floating loose over a
  // full-bleed photo). The dusk photo lives INSIDE the card, the console frosts it. "Preview" is
  // the graceful "not live yet" beat (01 COMING SOON → 02 PREVIEW → 03 FOR NOW). Copy is
  // declarative — it describes the voice, it does not instruct the controls.
  instrument: {
    label: "Preview",
    bundledLabel: "Studio",
    // Declarative, about the voice ("One voice. Feel." was a bare imperative — the register
    // the site retired 2026-07-03 — and this block's own rule says copy describes, never asks).
    title: "The whole voice, in your hands.",
    // The awareness line (user verdict 2026-07-18): as the live/demo split becomes a real
    // product distinction, the page copy starts naming what the live console does — real
    // takes, exact seed re-makes, and the one-clip voice swap — WITHOUT touching the
    // console itself (no chips, no demo badges; Advanced stays hidden in demo). "With the
    // engine running" is the whole live-vs-preview cue: it says the real thing exists,
    // in the site's declarative register, no exposition about backends.
    lead: "On the live build, every take is newly generated. A seed reproduces any take exactly, and a short clip of your own voice re-anchors all eight moods.",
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
    // The DEFAULT is now same-origin ("") rather than a hardcoded host. It was
    // "http://localhost:8080", and because the shipped image was built without the variable
    // set, the published bundle carried that literal — so the studio page called port 8080
    // whatever port it was actually served on. On any other port the fetch is cross-origin,
    // the server sends no CORS headers, the browser blocks it, and the console silently sits
    // in its "engine off · takes are simulated" state. Verified in a browser 2026-07-21.
    // Same-origin is correct in BOTH places this bundle runs: inside the container it
    // resolves to whatever port the container was published on, and on the public site there
    // is no engine either way, so the demo stub is what should appear.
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
    // the take-row badge when the backend's ASR check still disagreed after retries
    // (meta.verify_failed > 0) — the take is suspect, not certainly wrong.
    suspect: "check",
    // The off-state whisper (owner-approved 2026-07-18, refining the no-chip verdict as
    // Mel becomes a live/demo product): shown ONLY in demo mode, one mono line under the
    // transport. Pairs with the "power light" (the rail's brand mark sits gray until the
    // engine answers) and the localhost self-relink — see StudioConsole. Still no chips.
    engineOff: "engine off · takes are simulated",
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
      remove: "remove this voice", // same DELETE on the BYO build (returns to the setup screen)
      pick: "choose a file",
      record: "record",
      stop: "stop",
      transcriptPh: "type exactly what the clip says",
      guide: "3 to 40 seconds of clean, single-speaker audio. 5 seconds or more with some expression works best.",
      upload: "use this voice",
      uploading: "installing",
      // the honest caveats, kept quiet (surface subtly, don't hide)
      note: "Mood tuning was calibrated on the preset voice, so expressiveness varies with the clip. A seed reproduces a take only under the same voice.",
      // lead line shown only on the voiceless build's setup surface
      setupLead: "No voice is installed on this build. Upload a short clip of clean speech and all eight moods will use it.",
      // the post-upload nicety: one short draft take, fired automatically, so the new
      // voice is heard the moment it lands
      hearLine: "This is what I sound like now.",
      noVoiceErr: "no voice installed yet",
      needTranscript: "type what the clip says first",
      tooShort: "the clip is under 3 seconds",
      tooLong: "the clip is over 40 seconds",
      micDenied: "the microphone was declined",
    },
  },
  cta: {
    eyebrow: "For now",
    // "For now" is the public page waiting for something. In the image the waiting is over,
    // and the title is already true rather than aspirational.
    bundledEyebrow: "Yours",
    title: "Mel's already home.",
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
  // NOT SHIPPED YET (owner: "it hasn't shipped yet but it will"). `irm mel-voice.fly.dev/get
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
  // that the actual request sits below it. Route, nav CTA and sitemap are untouched.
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
    terminal: {
      // The `PS C:\>` prompt was DROPPED 2026-07-19 with the band redesign: at 64px it cost
      // ~8 characters of the measure, and a full-bleed black field with one line of mono
      // typing itself under a blinking caret already reads as a terminal without it. `irm`
      // is PowerShell-specific anyway, for anyone who would notice a prompt in the first place.
      command: "irm mel-voice.fly.dev/get | iex",
      // The result line (`pulling ... done · running · READY`) was CUT by the owner
      // 2026-07-19: with the box gone the band is the command and nothing else. The
      // dashboard is still real and still documented in INSTALL-MEL.md — it just isn't
      // the ad's business. What replaced it as motion is the line typing itself out.
    },
    // the command exists to be copied — the line is a button on the whole site's one
    // click-to-copy affordance (components/contact/CommandLine.tsx)
    copy: { idle: "copy", done: "copied" },
    // The two how-to lines above the command (owner 2026-07-19: "I want very subtle
    // instructions", supplying both sentences). VERBATIM — this is the owner's own wording,
    // not drafted copy, so do not "tighten" or re-voice it; the plainness is the point and it
    // is what keeps these from reading like the phrase-captions killed earlier the same day.
    // They must sit ABOVE the command: line two says "the code below".
    // KNOWN GAP: Start Menu / PowerShell is Windows-only while the spec sheet says
    // "Windows 10/11 (64-bit) or Linux". Left as the owner wrote it — flagged, not fixed.
    steps: [
      "Click the Start Menu, type PowerShell, and open it.",
      "Copy and paste the code below and press Enter.",
    ],
    // The security note under the command (owner-supplied VERBATIM 2026-07-19 — do not
    // "improve" the wording). `irm ... | iex` is PowerShell's `curl | bash`: it fetches a
    // remote script and runs it immediately, so the honest thing is to say what the two
    // commands do and tell people to check the source rather than let the convenience of a
    // one-liner do the persuading. The script is readable in a browser at the same URL
    // (nginx serves /get as text/plain precisely so it can be inspected before it is run).
    disclaimer:
      "The irm command in PowerShell downloads a script from a specified URL, and the iex command executes it. Please validate sources.",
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
    // Bounds are canonical from the Studio's own voice panel (studio.voice.guide, itself
    // mirroring docs/MEL-STUDIO.md): 3 to 40 s, clean single-speaker audio.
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

