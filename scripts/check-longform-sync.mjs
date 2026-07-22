// For each longform take, compare the studio's ASR word stream (.words.json) against
// the display transcript in content.ts. The Read-Along's positional word alignment is
// only frame-exact when ASR word-count == display word-count (1:1). This tells us, per
// take, whether to BAKE words+wordsDur into content.ts (1:1) or keep retuned {t,x} marks.
//
//   node scripts/check-longform-sync.mjs

import { readFile } from "node:fs/promises";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

// display transcripts (must mirror lib/content.ts home.voice.longform.takes[].transcript)
const DISPLAY = {
  "warm-intro": "Hey. I'm really glad you're here, actually. I was just sitting with my thoughts, and you crossed my mind, like you do. Tell me about your day. I want the whole thing, the good and the messy parts.",
  "soothing-intro": "Hey. You don't have to say anything. Just settle in for a minute. It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out.",
  "excited-intro": "Okay okay okay, you are NOT going to believe what just happened. I got the call. I actually got it. They want me to start in two weeks! I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!",
  "earnest-intro": "I'm going to be honest with you, because you matter too much for me to just nod along. I don't think you're giving yourself enough credit here. I have watched you do the hard thing, more than once. So when you call it luck, I'm not going to agree with you.",
};

for (const [key, display] of Object.entries(DISPLAY)) {
  const path = join(ROOT, "public", "audio", "longform", `${key}.words.json`);
  let j;
  try { j = JSON.parse(await readFile(path, "utf8")); }
  catch { console.log(`${key}: (no .words.json)`); continue; }
  const disp = display.split(/\s+/).filter(Boolean);
  const asr = j.words || [];
  const match = asr.length === disp.length;
  console.log(`\n${key}: dur ${j.dur?.toFixed?.(2) ?? j.dur}s | ASR ${asr.length} vs display ${disp.length} → ${match ? "MATCH 1:1 → BAKE" : "DIVERGE → keep marks"}`);
  if (!match) {
    // show where they first diverge to judge how bad it is
    const n = Math.min(asr.length, disp.length);
    let firstDiff = -1;
    for (let i = 0; i < n; i++) {
      const a = (asr[i].word || "").toLowerCase().replace(/[^a-z']/g, "");
      const d = disp[i].toLowerCase().replace(/[^a-z']/g, "");
      if (a !== d) { firstDiff = i; break; }
    }
    if (firstDiff >= 0) console.log(`  first diff @ ${firstDiff}: ASR "${asr[firstDiff].word}" vs display "${disp[firstDiff]}"`);
  } else {
    // emit a paste-ready snippet for content.ts (wordsDur + words)
    const words = asr.map((w) => `{ word: ${JSON.stringify(w.word)}, start: ${w.start}, end: ${w.end} }`).join(", ");
    console.log(`  wordsDur: ${j.dur},`);
    console.log(`  words: [${words}],`);
  }
}
