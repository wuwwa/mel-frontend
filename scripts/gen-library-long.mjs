// Long-form voice LIBRARY — a parallel repository of LONGER passages (~10-15s) per mood,
// the longer-form counterpart to the short voice-library. Sorted one folder per mood at
// <Iris>/voice-library-long/<mood>/, catalogued in index.json. A future short/long toggle
// just picks which library to read.
//
// Each passage is authored as SHORT chunks and built with the proven chunk-stitch recipe
// (generalised from gen-stitch-longform.mjs): generate each chunk via /api/v1/say (short,
// fast, seed-retried, verify-gated) → trim edge silence → concat with a mood-paced gap →
// rewrap one 24k/mono/16-bit WAV. This sidesteps the full-take synth_long loop, which on
// soothing HANGS and on the slow takes wedges the studio. Idempotent: skips finished clips.
//
//   node scripts/gen-library-long.mjs           # build all un-built passages
//   node scripts/gen-library-long.mjs soothing  # one mood only
//   BATCH=3 node scripts/gen-library-long.mjs    # cap how many passages this run

import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import http from "node:http";

const HOST = process.env.HOST || "localhost";
const PORT = Number(process.env.PORT || 8080);
const BATCH = Number(process.env.BATCH || 99);
const SEEDS = [7, 11, 23, 42, 99];
const LIB = new URL("../../voice-library-long", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const backendName = (k) => (k === "tenderSorrow" ? "tender-sorrow" : k);

// One longer passage per mood (extend each mood's array for more). gapMs = the breath
// between chunks: soothing/tender are slow and wide, excited is tight. The chunks read as
// one continuous thought; each is short enough to generate clean and never wedge the studio.
const LONG_BANK = {
  warm: [{ slug: "kettle-on", gapMs: 240, chunks: [
    "Hey, you. Come in, take your shoes off, stay a while.",
    "I've got the kettle on, and honestly — nowhere I'd rather be.",
    "So tell me about your day. All of it, the big stuff and the small stuff. I've been saving this quiet just for you.",
  ] }],
  supportive: [{ slug: "in-your-corner", gapMs: 220, chunks: [
    "Okay. Whatever's sitting on your chest right now, you don't have to hold it up alone.",
    "I'm not going anywhere, and I'm not keeping score.",
    "You have gotten through every hard day so far. Every single one. And you'll get through this one too, with me right here.",
  ] }],
  excited: [{ slug: "it-happened", gapMs: 160, chunks: [
    "Okay okay, sit down, because you are not going to believe this.",
    "It actually happened! After all that waiting, it finally happened!",
    "I'm shaking, I can't even — we are celebrating tonight, properly. I am so proud of you I could burst!",
  ] }],
  soothing: [{ slug: "let-the-day-go", gapMs: 300, chunks: [
    "Hey. It's late, and that's alright.",
    "Let the day go now. You don't have to carry it into the dark.",
    "Just breathe with me, slow. In, and out.",
    "I've got you. Nothing else has to happen tonight.",
  ] }],
  curious: [{ slug: "the-messy-middle", gapMs: 190, chunks: [
    "Wait, wait — back up a second.",
    "Tell me the part you skipped, the bit right before you decided. What was going through your head?",
    "No, really — I want the whole picture, the messy middle and all. I could listen to you figure things out all day.",
  ] }],
  playful: [{ slug: "finally-showed-up", gapMs: 190, chunks: [
    "Oh, here we go. Look who finally decided to show up.",
    "Five minutes, you said. That was an hour ago — you know I counted.",
    "And now you're doing that little smile, the one you do when you're caught. You're trouble. Absolute trouble.",
    "...I missed you, though.",
  ] }],
  earnest: [{ slug: "you-did-that", gapMs: 210, chunks: [
    "Can I be straight with you for a second? Because you matter too much for me to just nod along.",
    "I don't think you're giving yourself nearly enough credit.",
    "I have watched you do the hard thing, more than once. So when you call it luck, I'm not going to agree.",
    "You did that. It was you.",
  ] }],
  tenderSorrow: [{ slug: "set-it-down", gapMs: 300, chunks: [
    "Hey. You don't have to say anything.",
    "We can just sit here, the two of us, for as long as you need.",
    "I'm not going to try to fix it, or talk you out of it. It's heavy, I know.",
    "So set it down for a minute. I'll stay right here while you do.",
  ] }],
};

// ── http + WAV helpers (from gen-stitch-longform.mjs) ─────────────────────────────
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
function trim(pcm, sr) {
  const thr = 250; let s = 0, e = pcm.length - 1;
  while (s < pcm.length && Math.abs(pcm[s]) < thr) s++;
  while (e > s && Math.abs(pcm[e]) < thr) e--;
  const pad = Math.floor(sr * 0.04);
  return pcm.subarray(Math.max(0, s - pad), Math.min(pcm.length - 1, e + pad) + 1);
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

async function genChunk(text, persona) {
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
    if (wav.length < 12000) { lastErr = `tiny ${wav.length}B`; continue; }
    return { wav: parseWav(wav), raw: wav, sim: j.meta?.sim };
  }
  throw new Error(`chunk failed all seeds (${lastErr})`);
}

async function buildPassage(mood, p) {
  const persona = backendName(mood);
  process.stdout.write(`• ${mood}/${mood}-${p.slug}.wav (${p.chunks.length} chunks) `);
  // Per-chunk disk cache: a kill mid-passage keeps the chunks already generated, so the
  // passage assembles across resumes instead of restarting from scratch (kill-proof).
  const cacheDir = `${LIB}/${mood}/.chunks`;
  mkdirSync(cacheDir, { recursive: true });
  const clips = [];
  for (let i = 0; i < p.chunks.length; i++) {
    const cp = `${cacheDir}/${p.slug}-${i}.wav`;
    if (existsSync(cp)) { process.stdout.write(`[c] `); clips.push({ wav: parseWav(readFileSync(cp)), sim: 1 }); continue; }
    process.stdout.write(`[`);
    const c = await genChunk(p.chunks[i], persona);
    writeFileSync(cp, c.raw);
    clips.push(c); process.stdout.write(`] `);
  }
  const sr = clips[0].wav.fmt.sr;
  for (const c of clips) if (c.wav.fmt.sr !== sr || c.wav.fmt.ch !== 1) throw new Error("chunk format mismatch");
  const trimmed = clips.map((c) => trim(c.wav.pcm, sr));
  const gap = new Int16Array(Math.floor(sr * (p.gapMs / 1000)));
  const parts = [];
  trimmed.forEach((t, i) => { parts.push(t); if (i < trimmed.length - 1) parts.push(gap); });
  const out = new Int16Array(parts.reduce((s, q) => s + q.length, 0));
  let o = 0; for (const q of parts) { out.set(q, o); o += q.length; }
  const dur = out.length / sr;
  const dest = `${LIB}/${mood}/${mood}-${p.slug}.wav`;
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, wavBuf(out, sr));
  const text = p.chunks.join(" ");
  console.log(`✓ ${dur.toFixed(1)}s (sim min ${Math.min(...clips.map((c) => c.sim || 0)).toFixed(3)})`);
  return { mood, slug: p.slug, text, persona, file: `${mood}/${mood}-${p.slug}.wav`, dur: +dur.toFixed(2), gapMs: p.gapMs };
}

async function main() {
  const only = process.argv.slice(2).find((a) => LONG_BANK[a]);
  const todo = [];
  for (const [mood, passages] of Object.entries(LONG_BANK)) {
    if (only && mood !== only) continue;
    for (const p of passages) if (!existsSync(`${LIB}/${mood}/${mood}-${p.slug}.wav`)) todo.push({ mood, p });
  }
  console.log(`Long-form library ${LIB}`);
  console.log(`Passages: remaining ${todo.length} | this run ${Math.min(BATCH, todo.length)}`);
  if (!todo.length) { console.log("COMPLETE — every passage is built. Extend LONG_BANK for more."); return; }

  const idxPath = `${LIB}/index.json`;
  let index = []; try { index = JSON.parse(readFileSync(idxPath, "utf8")); } catch { /* fresh */ }
  let made = 0;
  for (const { mood, p } of todo.slice(0, BATCH)) {
    try {
      const rec = await buildPassage(mood, p);
      index = index.filter((r) => r.file !== rec.file).concat(rec);
      mkdirSync(LIB, { recursive: true });
      writeFileSync(idxPath, JSON.stringify(index, null, 2));
      made++;
    } catch (e) { console.log(`✗ ${String(e.message).slice(0, 60)} (retry next run)`); if (/ECONNREFUSED|ENOTFOUND/.test(e.message)) break; }
  }
  console.log(`\nBuilt +${made}. Long-form library → ${LIB}`);
  if (todo.length - made > 0) console.log(`↻ ${todo.length - made} passages left — run again.`);
}
main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
