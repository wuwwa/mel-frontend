// Single source of truth for the "The long breath" page takes: key, backend persona, and
// the EXACT display transcript. Shared by bake-longbreath.mjs and check-longbreath-sync.mjs
// so the transcript can never drift between align → bake → verify. These strings MUST stay
// byte-identical to the `transcript` fields of the longbreath page in lib/content.ts and to
// scripts/align-longform.py's MONOLOGUES (that is what makes the read-along frame-exact).
//
// Derived per take: wav = public/audio/longform/<key>.wav, webSrc = /audio/longform/<key>.wav,
// json = public/audio/longform/<key>.words.json (written by align-longform.py).

import { readFileSync } from "node:fs";

export const LONGBREATH = [
  { key: "curious-intro", mood: "curious",
    transcript: "Wait, wait — back up a second. Tell me the part you skipped, the bit right before you decided. What was going through your head? No, really — I want the whole picture, the messy middle and all. I could listen to you figure things out all day." },
  { key: "soothing-intro", mood: "soothing",
    transcript: "Hey. You don't have to say anything. Just settle in for a minute. It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out." },
  { key: "tenderSorrow-intro", mood: "tenderSorrow",
    transcript: "Hey. You don't have to say anything. We can just sit here, the two of us, for as long as you need. I'm not going to try to fix it, or talk you out of it. It's heavy, I know. So set it down for a minute. I'll stay right here while you do." },
  { key: "earnest-intro", mood: "earnest",
    transcript: "I'm going to be honest with you, because you matter too much for me to just nod along. I don't think you're giving yourself enough credit here. I have watched you do the hard thing, more than once. So when you call it luck, I'm not going to agree with you." },
  { key: "supportive-intro", mood: "supportive",
    transcript: "Okay. Whatever's sitting on your chest right now, you don't have to hold it up alone. I'm not going anywhere, and I'm not keeping score. You have gotten through every hard day so far. Every single one. And you'll get through this one too, with me right here." },
  { key: "warm-intro", mood: "warm",
    transcript: "Hey. I'm really glad you're here, actually. I was just sitting with my thoughts, and you crossed my mind, like you do. Tell me about your day. I want the whole thing, the good and the messy parts." },
  { key: "playful-intro", mood: "playful",
    transcript: "Oh, here we go. Look who finally decided to show up. Five minutes, you said. That was an hour ago — you know I counted. And now you're doing that little smile, the one you do when you're caught. You're trouble. Absolute trouble. ...I missed you, though." },
  { key: "excited-intro", mood: "excited",
    transcript: "Okay okay okay, you are NOT going to believe what just happened. I got the call. I actually got it. They want me to start in two weeks! I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!" },
];

// The house/peach/letter passages: each register reads the SAME page text (page.transcript in
// content.ts), but its OWN audio has its own cadence, so each take still needs its own words[].
// Transcripts MUST stay byte-identical to the page.transcript values in lib/content.ts.
const QUIET = "The house gets quiet around this hour. I used to fill it with noise — the radio, the dishes, anything. Now I let it stay quiet, and I sit with whatever the day left behind. Some nights that's a lot. Some nights it's almost nothing. Either way, I stay until it settles.";
const BRIGHT = "So the market on Fifth finally reopened. The one with the crooked awning. I walked the whole length of it twice, bought exactly one peach, and ate it standing up like it was the best decision I'd made all year. Honestly? It might have been.";
const LETTER = "There's a letter in the second drawer that I never sent. Every spring I take it out, read it twice, and put it back under the good scissors. I always mean to burn it. I never do. Some things you keep not to remember, but to prove you were there.";
export const PASSAGES = [
  { key: "passage-quiet-warm", transcript: QUIET },
  { key: "passage-quiet-soothing", transcript: QUIET },
  { key: "passage-quiet-earnest", transcript: QUIET },
  { key: "passage-quiet-tenderSorrow", transcript: QUIET },
  { key: "passage-bright-excited", transcript: BRIGHT },
  { key: "passage-bright-playful", transcript: BRIGHT },
  { key: "passage-bright-curious", transcript: BRIGHT },
  { key: "passage-bright-warm", transcript: BRIGHT },
  { key: "passage-letter-warm", transcript: LETTER },
  { key: "passage-letter-earnest", transcript: LETTER },
  { key: "passage-letter-playful", transcript: LETTER },
  { key: "passage-letter-tenderSorrow", transcript: LETTER },
];

export const wavPath = (key) => `public/audio/longform/${key}.wav`;
export const jsonPath = (key) => `public/audio/longform/${key}.words.json`;
export const webSrc = (key) => `/audio/longform/${key}.wav`;
export const displayWords = (t) => t.split(/\s+/).filter(Boolean);

// Real PCM-WAV duration (dataSamples / sampleRate) — what the browser reports for audio.duration,
// and the value a co-measured sidecar's dur must equal. Used to refuse STALE sidecars (measured
// against an earlier render of the clip) before they get baked and drift the read-along.
export function wavDurSeconds(path) {
  const buf = readFileSync(path);
  if (buf.toString("ascii", 0, 4) !== "RIFF") return null;
  let p = 12, sr = 0, bits = 0, ch = 0, dataLen = 0, seen = false;
  while (p + 8 <= buf.length) {
    const id = buf.toString("ascii", p, p + 4), sz = buf.readUInt32LE(p + 4);
    if (id === "fmt ") { ch = buf.readUInt16LE(p + 10); sr = buf.readUInt32LE(p + 12); bits = buf.readUInt16LE(p + 22); }
    else if (id === "data") { dataLen = Math.min(sz, buf.length - (p + 8)); seen = true; }
    p += 8 + sz + (sz & 1);
  }
  if (!sr || !seen) return null;
  const bytesPerFrame = (bits / 8) * ch || 2;
  return Math.floor(dataLen / bytesPerFrame) / sr;
}
