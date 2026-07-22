// Build the soothing longform by generating it in 3 SHORT multi-sentence CHUNKS
// (each passes verify cleanly — the full 9-sentence synth_long hangs the verify+
// consistency loop on this persona), then stitching: trim edge silence → concat with
// ~280ms calm gaps → rewrap as one 24k/mono/16-bit WAV. Same recipe as the original
// stitch-soothing-longform.mjs, but it generates the chunks itself via /api/v1/say
// (node:http, no undici timeout) instead of reading pasted base64 dumps.
//
// The chunk texts concatenate EXACTLY to content.ts's soothing transcript, so the
// displayed Read-Along caption still matches the audio. Soothing keeps its {t,x} marks
// (ASR diverges from display on this take), so no .words.json is needed.
//
//   node scripts/gen-stitch-soothing.mjs

import { writeFileSync } from "node:fs";
import http from "node:http";

const HOST = "localhost", PORT = 8080;
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

// 3 chunks; joined with a space they equal the content.ts soothing transcript.
const CHUNKS = [
  "Hey. You don't have to say anything. Just settle in for a minute.",
  "It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning.",
  "I'm right here. Close your eyes, and just breathe with me. In, and out.",
];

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

// Generate one chunk, retrying across SEEDS so a single flaky chunk (a soothing
// fragment ASR mis-hears, e.g. "In, and out.") doesn't abort the whole stitch.
const SEEDS = [7, 11, 23, 42, 99];
async function genChunk(text, i) {
  process.stdout.write(`  chunk ${i + 1}/${CHUNKS.length} `);
  if (!(await free())) throw new Error("server busy/down");
  let lastErr = "verify_failed";
  for (const seed of SEEDS) {
    process.stdout.write(`s${seed} `);
    const { status, buf } = await req("POST", "/api/v1/say", {
      text, persona: "soothing", seed, tries: 2, verify: true, verify_retries: 3,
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

console.log("Building soothing longform from 3 verified chunks:");
const clips = [];
for (let i = 0; i < CHUNKS.length; i++) clips.push(await genChunk(CHUNKS[i], i));
const sr = clips[0].fmt.sr;
clips.forEach((c, i) => { if (c.fmt.sr !== sr) throw new Error(`chunk ${i} sr ${c.fmt.sr}`); if (c.fmt.ch !== 1) throw new Error(`chunk ${i} not mono`); });

const trimmed = clips.map((c) => trim(c.pcm, sr));
const gap = new Int16Array(Math.floor(sr * 0.28)); // ~280ms calm gap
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
const body = Buffer.alloc(dataLen);
for (let i = 0; i < out.length; i++) body.writeInt16LE(out[i], i * 2);
writeFileSync(`${ROOT}/public/audio/longform/soothing-intro.wav`, Buffer.concat([header, body]));
console.log(`\n✓ stitched soothing-intro.wav: ${dur}s peak ${(20 * Math.log10(peak / 32768)).toFixed(1)}dB rms ${(Math.sqrt(sq / out.length) / 32768).toFixed(4)} clip ${clip}  chunkDurs ${trimmed.map((t) => (t.length / sr).toFixed(1)).join("/")}`);
