// Build longform/soothing-intro.wav by STITCHING short segments — the robust path
// around the studio's hard ~304s single-request ceiling (the full soothing text
// exceeds it and is dropped server-side every time). The CSM model is happiest on
// short utterances anyway; the longform takes were always meant to be stitched.
//
// Each segment is generated live (POST /api/v1/say), retried until it lands (short
// gens complete even under load once the GPU has a little headroom), then we
// decode → trim edge silence → concat PCM with ~280ms calm gaps → rewrap as one
// 24k/mono/16-bit WAV. Resumable: each segment's wav is cached under /tmp so a crash
// mid-build doesn't lose completed segments.
//
//   node scripts/build-soothing-stitched.mjs
//
// Env: SEG_TIMEOUT (per-segment ms, default 120000), SEG_RETRIES (default 8),
//      RETRY_WAIT_MS (between retries, default 20000).

import { readFileSync, writeFileSync, existsSync } from "node:fs";

const STUDIO = process.env.STUDIO || "http://localhost:8080";
const SEG_TIMEOUT = Number(process.env.SEG_TIMEOUT || 120000);
const SEG_RETRIES = Number(process.env.SEG_RETRIES || 8);
const RETRY_WAIT = Number(process.env.RETRY_WAIT_MS || 20000);
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));

// the soothing longform text split into 3 short, self-contained segments
// (kept at sentence boundaries so prosody stays natural across the joins)
const SEGMENTS = [
  "Hey. You don't have to say anything. Just settle in for a minute.",
  "It's late, I know. But you're okay. Everything that felt so big today can wait until morning.",
  "I'm right here. Close your eyes, and just breathe with me. In, and out.",
];

function decodeWav(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF") throw new Error("not RIFF");
  let p = 12, fmt = null, dataOff = null, dataLen = null;
  while (p + 8 <= buf.length) {
    const id = buf.toString("ascii", p, p + 4);
    const sz = buf.readUInt32LE(p + 4);
    if (id === "fmt ") fmt = { channels: buf.readUInt16LE(p + 10), sampleRate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    else if (id === "data") { dataOff = p + 8; dataLen = sz; }
    p += 8 + sz + (sz & 1);
  }
  if (!fmt || dataOff == null) throw new Error("missing fmt/data");
  const n = Math.floor(dataLen / 2);
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = buf.readInt16LE(dataOff + i * 2);
  return { fmt, pcm };
}

function trim(pcm, sr) {
  const thr = 250; // ~-42 dBFS
  let start = 0, end = pcm.length - 1;
  while (start < pcm.length && Math.abs(pcm[start]) < thr) start++;
  while (end > start && Math.abs(pcm[end]) < thr) end--;
  const pad = Math.floor(sr * 0.04);
  start = Math.max(0, start - pad);
  end = Math.min(pcm.length - 1, end + pad);
  return pcm.subarray(start, end + 1);
}

async function genSegment(text, idx) {
  const cache = `/tmp/soothing-seg-${idx}.wav`;
  if (existsSync(cache)) {
    const buf = readFileSync(cache);
    if (buf.length > 20000) { console.log(`  seg ${idx}: cached (${(buf.length/1024).toFixed(0)}KB)`); return buf; }
  }
  for (let attempt = 1; attempt <= SEG_RETRIES; attempt++) {
    const t = Date.now();
    try {
      const r = await fetch(`${STUDIO}/api/v1/say`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice: "soothing" }),
        signal: AbortSignal.timeout(SEG_TIMEOUT),
      });
      if (!r.ok) throw new Error(`say ${r.status}`);
      const j = await r.json();
      const w = await fetch(`${STUDIO}${j.url}`, { signal: AbortSignal.timeout(30000) });
      const buf = Buffer.from(await w.arrayBuffer());
      if (buf.length < 20000) throw new Error(`tiny wav ${buf.length}B`);
      writeFileSync(cache, buf);
      console.log(`  seg ${idx}: ✓ ${((Date.now()-t)/1000).toFixed(1)}s sim ${j.meta?.sim?.toFixed(3)} ${(buf.length/1024).toFixed(0)}KB`);
      return buf;
    } catch (e) {
      console.log(`  seg ${idx} attempt ${attempt}: ✗ ${((Date.now()-t)/1000).toFixed(1)}s ${String(e.message).slice(0,30)}`);
      if (attempt < SEG_RETRIES) await sleep(RETRY_WAIT);
    }
  }
  throw new Error(`segment ${idx} exhausted ${SEG_RETRIES} retries`);
}

const bufs = [];
for (let i = 0; i < SEGMENTS.length; i++) bufs.push(await genSegment(SEGMENTS[i], i));

const clips = bufs.map(decodeWav);
const sr = clips[0].fmt.sampleRate;
clips.forEach((c, i) => { if (c.fmt.sampleRate !== sr) throw new Error(`seg ${i} sr mismatch`); if (c.fmt.channels !== 1) throw new Error(`seg ${i} not mono`); });

const trimmed = clips.map((c) => trim(c.pcm, sr));
const gap = Math.floor(sr * 0.28);
const gapBuf = new Int16Array(gap);
const parts = [];
trimmed.forEach((t, i) => { parts.push(t); if (i < trimmed.length - 1) parts.push(gapBuf); });
const totalLen = parts.reduce((s, p) => s + p.length, 0);
const out = new Int16Array(totalLen);
let off = 0; for (const p of parts) { out.set(p, off); off += p.length; }

let peak = 0, sumsq = 0, clipped = 0;
for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i]); if (a > peak) peak = a; sumsq += out[i]*out[i]; if (a >= 32767) clipped++; }
const durSec = (out.length / sr).toFixed(2);
const rms = (Math.sqrt(sumsq / out.length) / 32768).toFixed(4);
const peakDb = (20 * Math.log10(peak / 32768)).toFixed(1);

const dataLen = out.length * 2;
const header = Buffer.alloc(44);
header.write("RIFF", 0); header.writeUInt32LE(36 + dataLen, 4); header.write("WAVE", 8);
header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22); header.writeUInt32LE(sr, 24); header.writeUInt32LE(sr * 2, 28);
header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
header.write("data", 36); header.writeUInt32LE(dataLen, 40);
const body = Buffer.alloc(dataLen);
for (let i = 0; i < out.length; i++) body.writeInt16LE(out[i], i * 2);
writeFileSync("public/audio/longform/soothing-intro.wav", Buffer.concat([header, body]));
console.log(`\nSTITCHED ✓ soothing-intro.wav  ${durSec}s  peak ${peakDb}dB  rms ${rms}  clipped ${clipped}  segDurs ${trimmed.map((t)=>(t.length/sr).toFixed(2)).join("/")}`);
