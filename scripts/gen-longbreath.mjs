// Regenerate the 8 "long breath" longform takes AS CHUNK-STITCHED WAVs and, for each,
// emit public/audio/longform/<mood>-intro.words.json with CONTINUOUS, ABSOLUTE per-word
// timings composed across the trim+gap stitch — the frame-exact input the Read-Along
// aligner (scripts/check-longform-sync.mjs) needs to bake a display-indexed words[] into
// lib/content.ts. This is the studio half of the "match perfectly" upgrade: the proven
// gen-stitch-longform.mjs recipe (trim edge silence → concat with a calm gap → rewrap one
// 24k/mono/16-bit WAV) sidesteps the synth_long full-take verify loop that wedges the
// studio, but it threw the word times away (timestamps:false + hand-authored {t,x} marks,
// ~2% drift — docs/CLIP-BRIEF.md). Here we ask for timestamps:true per chunk and COMPOSE
// the absolute times through the very same stitch, so the emitted stream is exact to the
// shipped audio.
//
// Each take is authored as SHORT verified chunks (each fast + stable + individually
// verify-gated, so a passage never wedges the studio) whose texts JOIN with single spaces
// back to the EXACT display transcript (asserted at runtime). Chunks split only at
// sentence enders, so every em-dash / "..." clause stays INSIDE one chunk and never lands
// on a stitch seam. We then:
//   1. trim each chunk's edge silence (thr 250, +0.04s pad) — identical to gen-stitch,
//   2. concat the trimmed chunks with a per-mood breath gap → one PCM WAV,
//   3. COMPOSE each ASR word's absolute time. The studio returns word times relative to
//      each UNTRIMMED chunk; after removing that chunk's leading-trim samples (startIdx =
//      trim()'s leading index, "Ls") and shifting by the chunk's placement offset O_k
//      (Σ prior trimmed lengths + k gaps), in INTEGER samples (exact, no float drift):
//        absSample = round(word.t * sr) - startIdx_k + O_k          // chunkT − Ls + O
//      so the times run continuously across the whole take and re-pin at every seam.
//   4. write { dur, wordsDur, words }. wordsDur = out.length / sr — the SHIPPED wav's exact
//      duration, which for raw 16-bit PCM === the browser's audio.duration to the sample
//      (LongformPlayer's timeMarks divide word.start by it, so this MUST be sample-exact,
//      NOT j.seconds; it is intentionally left full-precision, never rounded).
//
// The words[] emitted here are RAW ASR — studio casing/attached punctuation, and the
// occasional phantom tail or zero-duration token. They are NOT display-aligned, so do NOT
// paste this JSON into content.ts directly. The aligner (check-longform-sync.mjs) maps
// them onto the known display tokens 1:1 (Needleman-Wunsch over normalized text) and emits
// the display-indexed words[]; keeping this file ASR-verbatim is exactly what lets the
// aligner do that reconciliation.
//
// Idempotent + kill-safe: each chunk is cached to .longbreath-cache/ (its wav + its words)
// the moment it verifies, so a kill mid-take resumes instead of re-synthesizing. A take
// whose final <mood>-intro.wav AND .words.json already exist is skipped — so the DEFAULT
// run builds only the 4 pending (curious/playful/supportive/tenderSorrow, which have no
// .words.json yet) and leaves the 4 already-measured takes untouched. Pass --force to
// rebuild regardless. The cache lives OUTSIDE public/ so transcode-audio.mjs never sweeps
// it; it is safe to delete after a clean run.
//
//   node scripts/gen-longbreath.mjs                                            # all 8, skip built
//   node scripts/gen-longbreath.mjs curious playful supportive tenderSorrow    # only these moods
//   node scripts/gen-longbreath.mjs --force warm                               # force one rebuild
//   node scripts/gen-longbreath.mjs --selftest                                 # offline: prove joins + compose math, no studio
//
// After this, per the task design: `node scripts/check-longform-sync.mjs` (aligner →
// paste-ready blocks) then `node scripts/verify-longform-onset.mjs` (proves word i lights
// at words[i].start). NO transcode step — LongformPlayer plays the raw take.src .wav.

import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import http from "node:http";

const HOST = process.env.HOST || "localhost";
const PORT = Number(process.env.PORT || 8080);
const SEEDS = [7, 11, 23, 42, 99];
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const OUT_DIR = `${ROOT}/public/audio/longform`;
// Per-chunk resume cache. OUTSIDE public/ on purpose: transcode-audio.mjs walks every .wav
// under public/audio, so a cache there would spawn stray .opus/.m4a. Safe to delete.
const CACHE_DIR = `${ROOT}/.longbreath-cache`;

// One config per mood (keyed by the content.ts mood key; the CLI takes these bare mood
// names). persona = the backend persona (tenderSorrow → "tender-sorrow"). gapMs = the
// breath between chunks: energetic moods run tight, the quiet/tender ones wide — reusing
// gen-stitch-longform.mjs's proven values where they exist (soothing 280, excited 170,
// earnest 200) and matching that register elsewhere. `chunks` MUST join (by a single
// space) to `text`, which MUST equal lib/content.ts's breath-page transcript for this take.
const CONFIGS = {
  warm: {
    persona: "warm", gapMs: 220,
    text: "Hey. I'm really glad you're here, actually. I was just sitting with my thoughts, and you crossed my mind, like you do. Tell me about your day. I want the whole thing, the good and the messy parts.",
    chunks: [
      "Hey. I'm really glad you're here, actually.",
      "I was just sitting with my thoughts, and you crossed my mind, like you do.",
      "Tell me about your day. I want the whole thing, the good and the messy parts.",
    ],
  },
  supportive: {
    persona: "supportive", gapMs: 220,
    text: "Okay. Whatever's sitting on your chest right now, you don't have to hold it up alone. I'm not going anywhere, and I'm not keeping score. You have gotten through every hard day so far. Every single one. And you'll get through this one too, with me right here.",
    chunks: [
      "Okay. Whatever's sitting on your chest right now, you don't have to hold it up alone.",
      "I'm not going anywhere, and I'm not keeping score.",
      "You have gotten through every hard day so far. Every single one.",
      "And you'll get through this one too, with me right here.",
    ],
  },
  excited: {
    persona: "excited", gapMs: 170,
    text: "Okay okay okay, you are NOT going to believe what just happened. I got the call. I actually got it. They want me to start in two weeks! I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!",
    chunks: [
      "Okay okay okay, you are NOT going to believe what just happened.",
      "I got the call. I actually got it. They want me to start in two weeks!",
      "I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!",
    ],
  },
  soothing: {
    persona: "soothing", gapMs: 280,
    text: "Hey. You don't have to say anything. Just settle in for a minute. It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out.",
    chunks: [
      "Hey. You don't have to say anything. Just settle in for a minute.",
      "It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning.",
      "I'm right here. Close your eyes, and just breathe with me. In, and out.",
    ],
  },
  curious: {
    persona: "curious", gapMs: 200,
    text: "Wait, wait — back up a second. Tell me the part you skipped, the bit right before you decided. What was going through your head? No, really — I want the whole picture, the messy middle and all. I could listen to you figure things out all day.",
    chunks: [
      "Wait, wait — back up a second.",
      "Tell me the part you skipped, the bit right before you decided. What was going through your head?",
      "No, really — I want the whole picture, the messy middle and all.",
      "I could listen to you figure things out all day.",
    ],
  },
  playful: {
    persona: "playful", gapMs: 190,
    text: "Oh, here we go. Look who finally decided to show up. Five minutes, you said. That was an hour ago — you know I counted. And now you're doing that little smile, the one you do when you're caught. You're trouble. Absolute trouble. ...I missed you, though.",
    chunks: [
      "Oh, here we go. Look who finally decided to show up.",
      "Five minutes, you said. That was an hour ago — you know I counted.",
      "And now you're doing that little smile, the one you do when you're caught.",
      "You're trouble. Absolute trouble. ...I missed you, though.",
    ],
  },
  earnest: {
    persona: "earnest", gapMs: 200,
    text: "I'm going to be honest with you, because you matter too much for me to just nod along. I don't think you're giving yourself enough credit here. I have watched you do the hard thing, more than once. So when you call it luck, I'm not going to agree with you.",
    chunks: [
      "I'm going to be honest with you, because you matter too much for me to just nod along.",
      "I don't think you're giving yourself enough credit here.",
      "I have watched you do the hard thing, more than once.",
      "So when you call it luck, I'm not going to agree with you.",
    ],
  },
  tenderSorrow: {
    persona: "tender-sorrow", gapMs: 300,
    text: "Hey. You don't have to say anything. We can just sit here, the two of us, for as long as you need. I'm not going to try to fix it, or talk you out of it. It's heavy, I know. So set it down for a minute. I'll stay right here while you do.",
    chunks: [
      "Hey. You don't have to say anything.",
      "We can just sit here, the two of us, for as long as you need.",
      "I'm not going to try to fix it, or talk you out of it. It's heavy, I know.",
      "So set it down for a minute. I'll stay right here while you do.",
    ],
  },
};

// ── http + WAV helpers (from gen-stitch-longform.mjs / gen-library-long.mjs) ──────────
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
  for (let i = 0; i < 90; i++) {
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
// Leading-silence-aware trim: same thr/pad math as gen-stitch's trim(), but ALSO returns
// `start` — the leading index it cut (Ls, in samples) — which the word-time composition
// must subtract so ASR times (relative to the UNtrimmed chunk) land on the trimmed audio.
function trimInfo(pcm, sr) {
  const thr = 250; let s = 0, e = pcm.length - 1;
  while (s < pcm.length && Math.abs(pcm[s]) < thr) s++;
  while (e > s && Math.abs(pcm[e]) < thr) e--;
  const pad = Math.floor(sr * 0.04);
  const start = Math.max(0, s - pad);
  const endEx = Math.min(pcm.length - 1, e + pad) + 1; // exclusive
  return { seg: pcm.subarray(start, endEx), start };
}
function wavBuf(out, sr) {
  const dataLen = out.length * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + dataLen, 4); header.write("WAVE", 8);
  header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22); header.writeUInt32LE(sr, 24); header.writeUInt32LE(sr * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write("data", 36); header.writeUInt32LE(dataLen, 40);
  const body = Buffer.alloc(dataLen);
  for (let i = 0; i < out.length; i++) body.writeInt16LE(out[i], i * 2);
  return Buffer.concat([header, body]);
}

const r2 = (x) => Math.round(x * 100) / 100;

// THE COMPOSITION. Pure: given each chunk's parsed PCM + its RAW ASR words (seconds,
// relative to that untrimmed chunk), trim + gap-stitch exactly as gen-stitch does and emit
// the stitched PCM together with one continuous ABSOLUTE word stream. absSample =
// round(word.t*sr) − startIdx_k + O_k, all integer samples; O_k = Σ prior trimmed lengths
// + k·gapSamples (gapSamples = the actual gap buffer length, so the offset math and the
// concatenation can never disagree). Kept side-effect-free so --selftest can prove it.
function buildTake(clips, chunkWords, gapMs) {
  const sr = clips[0].fmt.sr;
  clips.forEach((c, i) => {
    if (c.fmt.sr !== sr) throw new Error(`chunk ${i} sr ${c.fmt.sr} != ${sr}`);
    if (c.fmt.ch !== 1) throw new Error(`chunk ${i} not mono (ch ${c.fmt.ch})`);
  });
  const infos = clips.map((c) => trimInfo(c.pcm, sr));
  const trimmed = infos.map((x) => x.seg);
  const gap = new Int16Array(Math.floor(sr * (gapMs / 1000)));
  const gapSamples = gap.length;

  // concat trimmed[0], gap, trimmed[1], gap, … (gaps only BETWEEN chunks)
  const parts = [];
  trimmed.forEach((t, i) => { parts.push(t); if (i < trimmed.length - 1) parts.push(gap); });
  const out = new Int16Array(parts.reduce((s, p) => s + p.length, 0));
  { let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } }
  // Sample-exact duration of the wav we are about to WRITE (=== browser audio.duration for
  // raw PCM). Everything downstream divides word.start by this, so derive it from out.length.
  const wordsDur = out.length / sr;

  // compose absolute times in integer samples, then to seconds
  const rawWords = [];
  let O = 0; // sample offset of the current trimmed chunk's start
  for (let k = 0; k < trimmed.length; k++) {
    const startIdx = infos[k].start;
    for (const w of (chunkWords[k] || [])) {
      const s = Math.round(w.start * sr) - startIdx + O;
      const e = Math.round(w.end * sr) - startIdx + O;
      rawWords.push({ word: w.word, s, e });
    }
    O += trimmed[k].length;
    if (k < trimmed.length - 1) O += gapSamples;
  }

  // → seconds, clamp to [0, wordsDur], keep starts non-decreasing and end ≥ start. The only
  // clamp normally exercised is the leading one (chunk-0 word 0 when ASR reports t=0 but
  // trim cut some head silence → a small negative); across seams the O jump keeps it
  // monotonic by construction. round is monotonic, so 2-dp rounding preserves the order.
  let prevStart = 0;
  const words = rawWords.map(({ word, s, e }) => {
    let ss = s / sr; if (ss < 0) ss = 0; if (ss > wordsDur) ss = wordsDur;
    if (ss < prevStart) ss = prevStart;
    let ee = e / sr; if (ee < ss) ee = ss; if (ee > wordsDur) ee = wordsDur;
    prevStart = ss;
    return { word, start: r2(ss), end: r2(ee) };
  });
  for (let i = 1; i < words.length; i++) {
    if (words[i].start < words[i - 1].start) words[i].start = words[i - 1].start;
    if (words[i].end < words[i].start) words[i].end = words[i].start;
  }
  return { out, sr, wordsDur, words, trimmed, gapSamples };
}

// One verified chunk: seed-retry /say with timestamps:true, gated on verify_failed==0.
// Returns the raw wav bytes AND the ASR words for that chunk (needed for composition —
// which is why we can't use inline:true: the word times live in the JSON response, not the
// audio). Disk-cached by the caller so a kill mid-take resumes.
async function genChunk(text, persona, tag) {
  process.stdout.write(`    ${tag} `);
  if (!(await free())) throw new Error("server busy/down");
  let lastErr = "verify_failed";
  for (const seed of SEEDS) {
    process.stdout.write(`s${seed} `);
    const { status, buf } = await req("POST", "/api/v1/say", {
      text, persona, seed, tries: 2, verify: true, verify_retries: 3,
      min_sim: 0.6, sim_reroll: 3, consistency: true, timestamps: true,
    });
    if (status !== 200) { lastErr = `say ${status}`; continue; }
    const j = JSON.parse(buf.toString());
    if ((j.meta?.verify_failed ?? 0) > 0) { lastErr = "verify_failed"; continue; }
    if (!Array.isArray(j.words) || !j.words.length) { lastErr = "no words[] (timestamps)"; continue; }
    const { buf: wav } = await req("GET", j.url);
    if (wav.length < 15000) { lastErr = `tiny ${wav.length}B`; continue; }
    console.log(`✓ sim ${Number(j.meta?.sim).toFixed(3)} ${Number(j.seconds).toFixed(1)}s ${j.words.length}w`);
    return { raw: wav, words: j.words, sim: j.meta?.sim ?? 0 };
  }
  throw new Error(`${tag} failed all seeds (${lastErr})`);
}

async function buildMood(mood, cfg, force) {
  const base = `${mood}-intro`;
  const wavPath = `${OUT_DIR}/${base}.wav`;
  const wordsPath = `${OUT_DIR}/${base}.words.json`;

  // hard contract: the chunks must reconstruct the exact display transcript
  const rejoin = cfg.chunks.join(" ");
  if (rejoin !== cfg.text)
    throw new Error(`${mood}: chunks.join(" ") != text\n  got:  ${JSON.stringify(rejoin)}\n  want: ${JSON.stringify(cfg.text)}`);

  if (!force && existsSync(wavPath) && existsSync(wordsPath)) {
    console.log(`• ${base}: up-to-date (wav + .words.json exist) — skip [--force to rebuild]`);
    return { mood, skipped: true };
  }

  console.log(`• ${base} [${cfg.persona}] — ${cfg.chunks.length} chunks, gap ${cfg.gapMs}ms`);
  mkdirSync(CACHE_DIR, { recursive: true });
  const clips = [];
  const chunkWords = [];
  for (let i = 0; i < cfg.chunks.length; i++) {
    const cw = `${CACHE_DIR}/${base}-${i}.wav`;
    const cj = `${CACHE_DIR}/${base}-${i}.words.json`;
    if (existsSync(cw) && existsSync(cj)) {
      console.log(`    chunk ${i + 1}/${cfg.chunks.length} [cache]`);
      clips.push(parseWav(readFileSync(cw)));
      chunkWords.push(JSON.parse(readFileSync(cj, "utf8")).words);
      continue;
    }
    const c = await genChunk(cfg.chunks[i], cfg.persona, `chunk ${i + 1}/${cfg.chunks.length}`);
    writeFileSync(cw, c.raw);
    writeFileSync(cj, JSON.stringify({ words: c.words, sim: c.sim }));
    clips.push(parseWav(c.raw));
    chunkWords.push(c.words);
  }

  const { out, sr, wordsDur, words, trimmed } = buildTake(clips, chunkWords, cfg.gapMs);

  // sanity: monotonic, in-range, non-empty
  if (!words.length) throw new Error(`${mood}: composed 0 words`);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.start < 0 || w.end < w.start || w.end > wordsDur + 1e-9)
      throw new Error(`${mood}: word ${i} out of range ${JSON.stringify(w)} (dur ${wordsDur})`);
    if (i && w.start < words[i - 1].start - 1e-9)
      throw new Error(`${mood}: word ${i} start regresses`);
  }

  writeFileSync(wavPath, wavBuf(out, sr));
  // { dur, wordsDur, words }: dur mirrors the legacy .words.json key (check-longform-sync
  // reads j.dur); wordsDur is the name the read-along/aligner use. Same value, full
  // precision (out.length/sr) — must equal the wav's audio.duration to the sample.
  writeFileSync(wordsPath, JSON.stringify({ dur: wordsDur, wordsDur, words }));

  // report
  let peak = 0, sq = 0, clip = 0;
  for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i]); if (a > peak) peak = a; sq += out[i] * out[i]; if (a >= 32767) clip++; }
  const direct = words.length; // every emitted token carries a composed onset
  console.log(`  ✓ ${base}.wav  ${wordsDur.toFixed(2)}s  peak ${(20 * Math.log10((peak || 1) / 32768)).toFixed(1)}dB  rms ${(Math.sqrt(sq / out.length) / 32768).toFixed(4)}  clip ${clip}`);
  console.log(`  ✓ ${base}.words.json  ${direct} words, dur ${wordsDur}  (chunkDurs ${trimmed.map((t) => (t.length / sr).toFixed(1)).join("/")})`);
  return { mood, skipped: false, dur: wordsDur, words: words.length };
}

// ── offline self-test: prove the joins + composition without touching the studio ──────
function runSelfTest() {
  let fail = 0;
  console.log("SELFTEST — chunk joins:");
  for (const [mood, cfg] of Object.entries(CONFIGS)) {
    const ok = cfg.chunks.join(" ") === cfg.text;
    console.log(`  ${ok ? "✓" : "✗"} ${mood} (${cfg.chunks.length} chunks, gap ${cfg.gapMs})`);
    if (!ok) {
      fail++;
      const a = cfg.chunks.join(" "), b = cfg.text;
      let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++;
      console.log(`      diverge @${k}: …${JSON.stringify(a.slice(Math.max(0, k - 12), k + 12))} vs …${JSON.stringify(b.slice(Math.max(0, k - 12), k + 12))}`);
    }
  }

  console.log("SELFTEST — composition math (synthetic 2-chunk take):");
  // Two synthetic chunks at 24k: 0.1s head silence, then 1.0s of tone. ASR words placed
  // over the UNtrimmed chunk. Verify offsets, monotonicity, and wordsDur = out.length/sr.
  const sr = 24000, gapMs = 200;
  const mkChunk = () => {
    const pcm = new Int16Array(Math.round(1.1 * sr)); // 0.1s silence + 1.0s tone
    for (let i = Math.round(0.1 * sr); i < pcm.length; i++) pcm[i] = 8000;
    return { fmt: { sr, ch: 1, bits: 16 }, pcm };
  };
  const clips = [mkChunk(), mkChunk()];
  const chunkWords = [
    [{ word: "a", start: 0.10, end: 0.30 }, { word: "b", start: 0.30, end: 0.90 }],
    [{ word: "c", start: 0.10, end: 0.30 }, { word: "d", start: 0.30, end: 0.90 }],
  ];
  const { out, wordsDur, words, trimmed, gapSamples } = buildTake(clips, chunkWords, gapMs);
  const pad = Math.floor(sr * 0.04);
  // each chunk: head silence 0.1s=2400, trim start = 2400-pad; trimmed length = out from
  // start to (end+pad, clamped). Expected: word "a" (t=0.10 → sample 2400) lands at
  // 2400-startIdx = pad = 960 samples = 0.04s; chunk-2 words shift by trimmed[0]+gap.
  const expA = r2(pad / sr);
  const O1 = trimmed[0].length + gapSamples;
  const expC = r2((Math.round(0.10 * sr) - (Math.round(0.1 * sr) - pad) + O1) / sr);
  const checks = [
    ["wordsDur === out.length/sr", wordsDur === out.length / sr],
    ["4 words composed", words.length === 4],
    ["word a onset = pad (0.04s)", words[0].start === expA],
    ["chunk-2 word c shifted by trimmed0+gap", words[2].start === expC],
    ["monotonic starts", words.every((w, i) => i === 0 || w.start >= words[i - 1].start)],
    ["ends >= starts, within dur", words.every((w) => w.end >= w.start && w.end <= wordsDur + 1e-9)],
    ["seam: c starts after b ends", words[2].start >= words[1].end],
  ];
  for (const [label, ok] of checks) { console.log(`  ${ok ? "✓" : "✗"} ${label}`); if (!ok) fail++; }
  console.log(`  (synthetic: dur ${wordsDur.toFixed(3)}s, words ${JSON.stringify(words)})`);

  console.log(fail ? `\nSELFTEST FAILED (${fail}).` : "\nSELFTEST PASSED.");
  process.exit(fail ? 1 : 0);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--selftest") || args.includes("--check")) return runSelfTest();
  const force = args.includes("--force");
  const picked = args.filter((a) => !a.startsWith("--"));
  const bad = picked.filter((m) => !CONFIGS[m]);
  if (bad.length) { console.error(`unknown mood(s): ${bad.join(", ")}\n  known: ${Object.keys(CONFIGS).join(", ")}`); process.exit(1); }
  const moods = picked.length ? picked : Object.keys(CONFIGS);

  console.log(`gen-longbreath → ${OUT_DIR}`);
  console.log(`moods: ${moods.join(", ")}${force ? "  (--force)" : ""}\n`);
  let built = 0, skipped = 0;
  const failed = [];
  for (const mood of moods) {
    try {
      const r = await buildMood(mood, CONFIGS[mood], force);
      if (r.skipped) skipped++; else built++;
    } catch (e) {
      console.log(`  ✗ ${mood}: ${String(e.message).slice(0, 200)}`);
      failed.push(mood);
      if (/ECONNREFUSED|ENOTFOUND|server busy\/down/.test(e.message)) {
        console.log(`  (studio unreachable — is it up on ${HOST}:${PORT}? cached chunks are kept; re-run to resume)`);
        break;
      }
    }
  }
  console.log(`\nbuilt ${built}, skipped ${skipped}${failed.length ? `, failed ${failed.length} (${failed.join(", ")})` : ""}.`);
  if (built) console.log("next: node scripts/check-longform-sync.mjs  &&  node scripts/verify-longform-onset.mjs");
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
