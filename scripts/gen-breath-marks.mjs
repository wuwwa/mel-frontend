// Provisional read-along marks for the "The long breath" page — emitted from each
// monologue's TEXT (no studio, no audio). These are the honest placeholder the page ships
// with until `scripts/align-longform.py` (CTC forced alignment) produces exact per-word
// timings, which `scripts/bake-longbreath.mjs` then bakes into words[]/wordsDur (timeMarks
// then supersedes these marks automatically).
//
// Why not a 2-point linear map: a straight t→x line drifts multiple words over a 12-15s
// read. Instead we estimate speaking time (syllables × rate + a pause budget at every
// clause boundary), place a {t,x} anchor at each sentence / soft-punct / em-dash boundary,
// and read x from the SAME char-fraction the player uses for word positions (wordSpans).
// Biased to LAG (generous sentence pauses + a small x pull-back) so the light trails the
// voice — a trailing light reads as "following her"; a leading one reads as broken.
//
//   node scripts/gen-breath-marks.mjs           # prints a marks block per take, paste-ready
//   node scripts/gen-breath-marks.mjs --json     # machine-readable {key: marks[]}

const TAKES = {
  "curious-intro": "Wait, wait — back up a second. Tell me the part you skipped, the bit right before you decided. What was going through your head? No, really — I want the whole picture, the messy middle and all. I could listen to you figure things out all day.",
  "soothing-intro": "Hey. You don't have to say anything. Just settle in for a minute. It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out.",
  "tenderSorrow-intro": "Hey. You don't have to say anything. We can just sit here, the two of us, for as long as you need. I'm not going to try to fix it, or talk you out of it. It's heavy, I know. So set it down for a minute. I'll stay right here while you do.",
  "earnest-intro": "I'm going to be honest with you, because you matter too much for me to just nod along. I don't think you're giving yourself enough credit here. I have watched you do the hard thing, more than once. So when you call it luck, I'm not going to agree with you.",
  "supportive-intro": "Okay. Whatever's sitting on your chest right now, you don't have to hold it up alone. I'm not going anywhere, and I'm not keeping score. You have gotten through every hard day so far. Every single one. And you'll get through this one too, with me right here.",
  "warm-intro": "Hey. I'm really glad you're here, actually. I was just sitting with my thoughts, and you crossed my mind, like you do. Tell me about your day. I want the whole thing, the good and the messy parts.",
  "playful-intro": "Oh, here we go. Look who finally decided to show up. Five minutes, you said. That was an hour ago — you know I counted. And now you're doing that little smile, the one you do when you're caught. You're trouble. Absolute trouble. ...I missed you, though.",
  "excited-intro": "Okay okay okay, you are NOT going to believe what just happened. I got the call. I actually got it. They want me to start in two weeks! I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!",
};

const PER_SYLL = 0.20;                         // seconds per syllable (~5 syll/s)
const PAUSE = { sent: 0.40, soft: 0.16, dash: 0.24 }; // breath budget after a boundary

function sylls(word) {
  const s = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!s) return 0;                             // punctuation-only token (—, ...)
  const m = s.match(/[aeiouy]+/g);
  let n = m ? m.length : 1;
  if (/[^aeiou]e$/.test(s) && n > 1) n--;        // silent trailing e
  return Math.max(1, n);
}
const endsSent = (w) => /[.!?]["')\]]?$/.test(w);
const endsSoft = (w) => /[,;:]["')\]]?$/.test(w);
const isDash = (w) => /^[—–-]+$/.test(w) || /[—–]$/.test(w);

function marksFor(text) {
  const words = text.split(/\s+/).filter(Boolean);
  const lens = words.map((w) => w.length + 1);
  const totalChars = lens.reduce((a, b) => a + b, 0) || 1;
  const xStart = [];
  { let acc = 0; for (const l of lens) { xStart.push(acc / totalChars); acc += l; } }

  const tStart = [];
  let t = 0;
  for (let i = 0; i < words.length; i++) {
    tStart.push(t);
    t += Math.max(sylls(words[i]), 0.5) * PER_SYLL;      // spoken length (min for a dash)
    if (endsSent(words[i])) t += PAUSE.sent;
    else if (isDash(words[i])) t += PAUSE.dash;
    else if (endsSoft(words[i])) t += PAUSE.soft;
  }
  const totalT = t || 1;

  const anchors = new Set([0]);
  for (let i = 0; i < words.length - 1; i++) {
    if (endsSent(words[i]) || endsSoft(words[i]) || isDash(words[i])) anchors.add(i + 1);
  }
  const marks = [{ t: 0, x: 0 }];
  for (const i of [...anchors].sort((a, b) => a - b)) {
    if (i === 0) continue;
    const x = Math.max(0, xStart[i] - 0.02);              // small pull-back = lag bias
    marks.push({ t: +(tStart[i] / totalT).toFixed(3), x: +x.toFixed(3) });
  }
  marks.push({ t: 1, x: 1 });
  for (let i = 1; i < marks.length; i++) {                 // strictly ascending t, non-decreasing x
    if (marks[i].t <= marks[i - 1].t) marks[i].t = Math.min(1, marks[i - 1].t + 0.001);
    if (marks[i].x < marks[i - 1].x) marks[i].x = marks[i - 1].x;
  }
  return marks;
}

const asJson = process.argv.includes("--json");
const out = {};
for (const [key, text] of Object.entries(TAKES)) out[key] = marksFor(text);

if (asJson) {
  console.log(JSON.stringify(out, null, 2));
} else {
  for (const [key, marks] of Object.entries(out)) {
    const body = marks.map((m) => `{ t: ${m.t}, x: ${m.x} }`).join(", ");
    console.log(`// ${key}  (${marks.length} anchors)`);
    console.log(`marks: [${body}],\n`);
  }
}
