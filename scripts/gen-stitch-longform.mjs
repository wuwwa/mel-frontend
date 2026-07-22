// Build a longform take by generating it in SHORT verified CHUNKS and stitching them
// (trim edge silence → concat with a calm gap → rewrap one 24k/mono/16-bit WAV). This
// sidesteps the full-take synth_long verify loop, which on the slowest takes (soothing,
// excited longform) runs minutes per generation and can wedge the studio. Each chunk is
// a short, fast, stable take; per-chunk seed retry means a flaky fragment won't abort.
//
// Generalizes gen-stitch-soothing.mjs. The chunks MUST concatenate (joined by a space)
// to the content.ts transcript so the displayed Read-Along caption matches the audio.
// Stitched takes keep their {t,x} marks in content.ts (no reliable single .words.json).
//
//   node scripts/gen-stitch-longform.mjs <key>
//     key = soothing-intro | excited-intro  (extend CONFIGS for more)

import { writeFileSync } from "node:fs";
import http from "node:http";

const HOST = "localhost", PORT = 8080;
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const SEEDS = [7, 11, 23, 42, 99];

// The longform "she reads" passages (QUOTES-PROPOSAL.txt; collection expanded
// 2026-07-02). Each page's chunks join (by a space) to the exact content.ts
// transcript. Full-take /say for passage-length text reliably killed the server
// (the synth_long long-take profile), so every take is stitched like this.
//
// Each page is WRITTEN to elicit a specific engine behavior over sustained speech:
//   QUIET  — interiority; long clauses, held pauses (calm registers)
//   BRIGHT — momentum; an anecdote that accelerates, then lands on a wry question
//   LETTER — pacing extremes; one long winding sentence, then two abrupt ones,
//            then an aphorism with a mid-line turn ("not to remember, but to…")
const PASSAGE_QUIET = [
  "The house gets quiet around this hour. I used to fill it with noise — the radio, the dishes, anything.",
  "Now I let it stay quiet, and I sit with whatever the day left behind. Some nights that's a lot.",
  "Some nights it's almost nothing. Either way, I stay until it settles.",
];
const PASSAGE_BRIGHT = [
  "So the market on Fifth finally reopened. The one with the crooked awning.",
  "I walked the whole length of it twice, bought exactly one peach, and ate it standing up like it was the best decision I'd made all year.",
  "Honestly? It might have been.",
];
const PASSAGE_LETTER = [
  "There's a letter in the second drawer that I never sent. Every spring I take it out, read it twice, and put it back under the good scissors.",
  "I always mean to burn it. I never do.",
  "Some things you keep not to remember, but to prove you were there.",
];

// Per-take: backend persona, the chunk texts, and the inter-chunk gap (ms). Excited is
// fast/energetic → a tighter gap; soothing is calm → a longer breath.
const CONFIGS = {
  "passage-quiet-warm":         { persona: "warm",          gapMs: 220, dest: "longform/passage-quiet-warm.wav",         chunks: PASSAGE_QUIET },
  "passage-quiet-soothing":     { persona: "soothing",      gapMs: 300, dest: "longform/passage-quiet-soothing.wav",     chunks: PASSAGE_QUIET },
  "passage-quiet-earnest":      { persona: "earnest",       gapMs: 220, dest: "longform/passage-quiet-earnest.wav",      chunks: PASSAGE_QUIET },
  "passage-quiet-tenderSorrow": { persona: "tender-sorrow", gapMs: 320, dest: "longform/passage-quiet-tenderSorrow.wav", chunks: PASSAGE_QUIET },
  "passage-bright-excited":     { persona: "excited",       gapMs: 170, dest: "longform/passage-bright-excited.wav",     chunks: PASSAGE_BRIGHT },
  "passage-bright-playful":     { persona: "playful",       gapMs: 200, dest: "longform/passage-bright-playful.wav",     chunks: PASSAGE_BRIGHT },
  "passage-bright-curious":     { persona: "curious",       gapMs: 200, dest: "longform/passage-bright-curious.wav",     chunks: PASSAGE_BRIGHT },
  "passage-bright-warm":        { persona: "warm",          gapMs: 220, dest: "longform/passage-bright-warm.wav",        chunks: PASSAGE_BRIGHT },
  "passage-letter-warm":        { persona: "warm",          gapMs: 220, dest: "longform/passage-letter-warm.wav",        chunks: PASSAGE_LETTER },
  "passage-letter-earnest":     { persona: "earnest",       gapMs: 220, dest: "longform/passage-letter-earnest.wav",     chunks: PASSAGE_LETTER },
  "passage-letter-playful":     { persona: "playful",       gapMs: 200, dest: "longform/passage-letter-playful.wav",     chunks: PASSAGE_LETTER },
  "passage-letter-tenderSorrow":{ persona: "tender-sorrow", gapMs: 320, dest: "longform/passage-letter-tenderSorrow.wav",chunks: PASSAGE_LETTER },
  "soothing-intro": {
    persona: "soothing", gapMs: 280,
    chunks: [
      "Hey. You don't have to say anything. Just settle in for a minute.",
      "It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning.",
      "I'm right here. Close your eyes, and just breathe with me. In, and out.",
    ],
  },
  "excited-intro": {
    persona: "excited", gapMs: 170,
    chunks: [
      "Okay okay okay, you are NOT going to believe what just happened.",
      "I got the call. I actually got it. They want me to start in two weeks!",
      "I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!",
    ],
  },
  "earnest-intro": {
    persona: "earnest", gapMs: 200,
    chunks: [
      "I'm going to be honest with you, because you matter too much for me to just nod along.",
      "I don't think you're giving yourself enough credit here.",
      "I have watched you do the hard thing, more than once.",
      "So when you call it luck, I'm not going to agree with you.",
    ],
  },
  // A signature persona clip (not a longform) whose multi-sentence line wedges the
  // full-take verify loop — stitched the same way, written to personas/.
  "supportive": {
    persona: "supportive", gapMs: 220, dest: "personas/supportive.wav",
    chunks: [
      "Hey — rough one today, huh?",
      "Come here. You don't have to carry all of that by yourself.",
    ],
  },
};

const KEY = process.argv[2];
const CFG = CONFIGS[KEY];
if (!CFG) { console.error(`usage: node scripts/gen-stitch-longform.mjs <${Object.keys(CONFIGS).join("|")}>`); process.exit(1); }

function req(method, path, bodyObj) {
  return new Promise((resolve, reject) => {
    const data = bodyObj ? Buffer.from(JSON.stringify(bodyObj)) : null;
    const r = http.request({ host: HOST, port: PORT, path, method,
      headers: data ? { "Content-Type": "application/json", "Content-Length": data.length } : {} },
      (res) => { const c = []; res.on("data", (x) => c.push(x)); res.on("end", () => resolve({ status: res.statusCode, buf: Buffer.concat(c) })); });
    r.on("error", reject); r.setTimeout(0);
    if (data) r.write(data); r.end();
  });
}
async function free() {
  for (let i = 0; i < 60; i++) {
    try { const h = JSON.parse((await req("GET", "/api/v1/health")).buf.toString()); if (h.voice_ready && !h.busy) return true; process.stdout.write(h.busy ? "·" : "?"); }
    catch { process.stdout.write("x"); }
    await new Promise((r) => setTimeout(r, 4000));
  }
  return false;
}
function parseWav(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF") throw new Error("not RIFF");
  let p = 12, fmt = null, off = -1, len = 0;
  while (p + 8 <= buf.length) {
    const id = buf.toString("ascii", p, p + 4); const sz = buf.readUInt32LE(p + 4);
    if (id === "fmt ") fmt = { ch: buf.readUInt16LE(p + 10), sr: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    else if (id === "data") { off = p + 8; len = sz; }
    p += 8 + sz + (sz & 1);
  }
  if (!fmt || off < 0) throw new Error("missing fmt/data");
  const n = Math.min(len, buf.length - off) >> 1;
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = buf.readInt16LE(off + i * 2);
  return { fmt, pcm };
}
function trim(pcm, sr) {
  const thr = 250; let s = 0, e = pcm.length - 1;
  while (s < pcm.length && Math.abs(pcm[s]) < thr) s++;
  while (e > s && Math.abs(pcm[e]) < thr) e--;
  const pad = Math.floor(sr * 0.04);
  return pcm.subarray(Math.max(0, s - pad), Math.min(pcm.length - 1, e + pad) + 1);
}

async function genChunk(text, i, persona) {
  process.stdout.write(`  chunk ${i + 1}/${CFG.chunks.length} `);
  if (!(await free())) throw new Error("server busy/down");
  let lastErr = "verify_failed";
  for (const seed of SEEDS) {
    process.stdout.write(`s${seed} `);
    const { status, buf } = await req("POST", "/api/v1/say", {
      text, persona, seed, tries: 2, verify: true, verify_retries: 3,
      min_sim: 0.6, sim_reroll: 3, consistency: true, timestamps: false,
    });
    if (status !== 200) { lastErr = `say ${status}`; continue; }
    const j = JSON.parse(buf.toString());
    if ((j.meta?.verify_failed ?? 0) > 0) { lastErr = "verify_failed"; continue; }
    const { buf: wav } = await req("GET", j.url);
    if (wav.length < 15000) { lastErr = `tiny ${wav.length}B`; continue; }
    console.log(`✓ sim ${Number(j.meta?.sim).toFixed(3)} ${Number(j.seconds).toFixed(1)}s`);
    return parseWav(wav);
  }
  throw new Error(`chunk ${i + 1} failed all seeds (${lastErr})`);
}

console.log(`Building ${KEY} [${CFG.persona}] from ${CFG.chunks.length} verified chunks:`);
const clips = [];
for (let i = 0; i < CFG.chunks.length; i++) clips.push(await genChunk(CFG.chunks[i], i, CFG.persona));
const sr = clips[0].fmt.sr;
clips.forEach((c, i) => { if (c.fmt.sr !== sr) throw new Error(`chunk ${i} sr ${c.fmt.sr}`); if (c.fmt.ch !== 1) throw new Error(`chunk ${i} not mono`); });

const trimmed = clips.map((c) => trim(c.pcm, sr));
const gap = new Int16Array(Math.floor(sr * (CFG.gapMs / 1000)));
const parts = [];
trimmed.forEach((t, i) => { parts.push(t); if (i < trimmed.length - 1) parts.push(gap); });
const total = parts.reduce((s, p) => s + p.length, 0);
const out = new Int16Array(total);
let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }

let peak = 0, sq = 0, clip = 0;
for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i]); if (a > peak) peak = a; sq += out[i] * out[i]; if (a >= 32767) clip++; }
const dur = (out.length / sr).toFixed(2);
const dataLen = out.length * 2;
const header = Buffer.alloc(44);
header.write("RIFF", 0); header.writeUInt32LE(36 + dataLen, 4); header.write("WAVE", 8);
header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22); header.writeUInt32LE(sr, 24); header.writeUInt32LE(sr * 2, 28);
header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
header.write("data", 36); header.writeUInt32LE(dataLen, 40);
const bodyBuf = Buffer.alloc(dataLen);
for (let i = 0; i < out.length; i++) bodyBuf.writeInt16LE(out[i], i * 2);
const relDest = CFG.dest || `longform/${KEY}.wav`;
writeFileSync(`${ROOT}/public/audio/${relDest}`, Buffer.concat([header, bodyBuf]));
console.log(`\n✓ stitched ${relDest}: ${dur}s peak ${(20 * Math.log10(peak / 32768)).toFixed(1)}dB rms ${(Math.sqrt(sq / out.length) / 32768).toFixed(4)} clip ${clip}  chunkDurs ${trimmed.map((t) => (t.length / sr).toFixed(1)).join("/")}`);
