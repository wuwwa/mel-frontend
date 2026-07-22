// One-off: stitch 3 sequential soothing studio generations into one continuous
// ~12s soothing longform WAV. Same technique as the warm-intro longform:
// decode → trim edge silence → concat PCM with ~280ms gaps → rewrap 24k/mono/16-bit.
// Reads the 3 base64 tool-result dumps; writes public/audio/longform/soothing-intro.wav.
import { readFileSync, writeFileSync } from "node:fs";

const B64 = [
  process.argv[2], // clip1
  process.argv[3], // clip2
  process.argv[4], // clip3
];

function extractB64(raw) {
  // tool-result dumps look like: `### Result\n"<base64>"` — pull the quoted payload.
  const m = raw.match(/"([A-Za-z0-9+/=]+)"/);
  if (m) return m[1];
  // fallback: strip a leading "### Result" line and any quotes/whitespace
  return raw.replace(/^###.*$/m, "").replace(/["\s]/g, "");
}

function decodeWav(raw) {
  const b64 = extractB64(raw);
  const buf = Buffer.from(b64, "base64");
  // parse minimal WAV: find 'fmt ' and 'data' chunks
  if (buf.toString("ascii", 0, 4) !== "RIFF") throw new Error("not RIFF");
  let p = 12, fmt = null, dataOff = null, dataLen = null;
  while (p + 8 <= buf.length) {
    const id = buf.toString("ascii", p, p + 4);
    const sz = buf.readUInt32LE(p + 4);
    if (id === "fmt ") {
      fmt = { audioFormat: buf.readUInt16LE(p + 8), channels: buf.readUInt16LE(p + 10),
              sampleRate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    } else if (id === "data") { dataOff = p + 8; dataLen = sz; }
    p += 8 + sz + (sz & 1);
  }
  if (!fmt || dataOff == null) throw new Error("missing fmt/data");
  const n = Math.floor(dataLen / 2);
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = buf.readInt16LE(dataOff + i * 2);
  return { fmt, pcm };
}

// Trim leading/trailing near-silence (below threshold), keeping a touch of breath.
function trim(pcm, sr) {
  const thr = 250; // out of 32768 ~ -42 dBFS
  let start = 0, end = pcm.length - 1;
  while (start < pcm.length && Math.abs(pcm[start]) < thr) start++;
  while (end > start && Math.abs(pcm[end]) < thr) end--;
  // keep ~40ms padding each side so we don't clip a soft consonant
  const pad = Math.floor(sr * 0.04);
  start = Math.max(0, start - pad);
  end = Math.min(pcm.length - 1, end + pad);
  return pcm.subarray(start, end + 1);
}

const clips = B64.map((path) => decodeWav(readFileSync(path, "utf8")));
const sr = clips[0].fmt.sampleRate;
clips.forEach((c, i) => {
  if (c.fmt.sampleRate !== sr) throw new Error(`clip ${i} sr mismatch ${c.fmt.sampleRate}`);
  if (c.fmt.channels !== 1) throw new Error(`clip ${i} not mono`);
});

const trimmed = clips.map((c) => trim(c.pcm, sr));
const gap = Math.floor(sr * 0.28); // ~280ms calm gap between sentences (soothing → a hair longer)
const gapBuf = new Int16Array(gap); // silence

const parts = [];
trimmed.forEach((t, i) => { parts.push(t); if (i < trimmed.length - 1) parts.push(gapBuf); });
const totalLen = parts.reduce((s, p) => s + p.length, 0);
const out = new Int16Array(totalLen);
let off = 0;
for (const p of parts) { out.set(p, off); off += p.length; }

// audit
let peak = 0, sumsq = 0, clipped = 0;
for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i]); if (a > peak) peak = a; sumsq += out[i] * out[i]; if (a >= 32767) clipped++; }
const peakDb = (20 * Math.log10(peak / 32768)).toFixed(1);
const rms = Math.sqrt(sumsq / out.length) / 32768;
const durSec = (out.length / sr).toFixed(2);

// write WAV
const dataLen = out.length * 2;
const header = Buffer.alloc(44);
header.write("RIFF", 0); header.writeUInt32LE(36 + dataLen, 4); header.write("WAVE", 8);
header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22); header.writeUInt32LE(sr, 24); header.writeUInt32LE(sr * 2, 28);
header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
header.write("data", 36); header.writeUInt32LE(dataLen, 40);
const body = Buffer.alloc(dataLen);
for (let i = 0; i < out.length; i++) body.writeInt16LE(out[i], i * 2);

const dest = "public/audio/longform/soothing-intro.wav";
writeFileSync(dest, Buffer.concat([header, body]));
console.log(JSON.stringify({ dest, sr, durSec, peakDb, rms: rms.toFixed(4), clipped,
  trimmedDurs: trimmed.map((t) => (t.length / sr).toFixed(2)) }, null, 2));
