// Audit every showcase WAV the site ships: parse PCM, report clipping / peak dBFS /
// RMS / duration / silence padding, and FAIL on anything alarming (clipped samples,
// near-silent, or absurd duration). Pure node, no deps.
//
//   node scripts/audit-audio.mjs            # audit all families
//   node scripts/audit-audio.mjs longform   # one family
//
// Pass bar (from the project's known-good baseline): 0 clipped samples, peak between
// roughly -3 and -20 dBFS, RMS >= 0.02 (not a dead/near-silent take).

import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const AUDIO = join(ROOT, "public", "audio");
// "room" retired with its folder; business/ shipped 2026-07-31 without joining this
// list (silent gap), caught in the chel pass — subfolder families are listed as paths
// because the walk is deliberately non-recursive (one readdir per family).
const FAMILIES = ["personas", "greeting", "range", "longform", "business", "business/range",
  "chel", "chel/range", "chel/everyday", "chel/everyday/range", "chel/everyday/longform"];
const ONLY = process.argv.slice(2).find((a) => FAMILIES.includes(a));

function parseWav(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE")
    throw new Error("not a RIFF/WAVE file");
  let p = 12, fmt = null, dataOff = -1, dataLen = 0;
  while (p + 8 <= buf.length) {
    const id = buf.toString("ascii", p, p + 4);
    const sz = buf.readUInt32LE(p + 4);
    if (id === "fmt ") {
      fmt = { audioFormat: buf.readUInt16LE(p + 8), channels: buf.readUInt16LE(p + 10),
        sampleRate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    } else if (id === "data") { dataOff = p + 8; dataLen = sz; }
    p += 8 + sz + (sz & 1);
  }
  if (!fmt || dataOff < 0) throw new Error("missing fmt/data chunk");
  if (fmt.bits !== 16) throw new Error(`expected 16-bit PCM, got ${fmt.bits}`);
  const n = Math.min(dataLen, buf.length - dataOff) >> 1;
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = buf.readInt16LE(dataOff + i * 2) / 32768;
  return { fmt, samples, frames: Math.floor(n / fmt.channels) };
}

function analyze(samples, sampleRate, channels) {
  let peak = 0, sumSq = 0, clipped = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
    sumSq += samples[i] * samples[i];
    if (a >= 0.999) clipped++;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, samples.length));
  const dur = samples.length / channels / sampleRate;
  // leading/trailing silence (|x|<0.01)
  let lead = 0, trail = 0;
  const sil = 0.01;
  for (let i = 0; i < samples.length && Math.abs(samples[i]) < sil; i++) lead++;
  for (let i = samples.length - 1; i >= 0 && Math.abs(samples[i]) < sil; i--) trail++;
  const dB = (x) => (x <= 0 ? -Infinity : 20 * Math.log10(x));
  return { peak, peakDb: dB(peak), rms, rmsDb: dB(rms), clipped, dur,
    leadMs: (lead / channels / sampleRate) * 1000, trailMs: (trail / channels / sampleRate) * 1000 };
}

async function main() {
  const fams = ONLY ? [ONLY] : FAMILIES;
  let fails = 0, total = 0;
  for (const fam of fams) {
    const dir = join(AUDIO, fam);
    let files;
    try { files = (await readdir(dir)).filter((f) => f.endsWith(".wav")).sort(); }
    catch { console.log(`(${fam}: no dir)`); continue; }
    console.log(`\n=== ${fam} ===`);
    for (const f of files) {
      total++;
      try {
        const buf = await readFile(join(dir, f));
        const { fmt, samples } = parseWav(buf);
        const a = analyze(samples, fmt.sampleRate, fmt.channels);
        const problems = [];
        if (a.clipped > 0) problems.push(`CLIPPED:${a.clipped}`);
        if (a.peakDb > -2) problems.push(`HOT-PEAK:${a.peakDb.toFixed(1)}dB`);
        if (a.rms < 0.02) problems.push(`QUIET:rms${a.rms.toFixed(3)}`);
        if (a.dur < 0.5) problems.push(`SHORT:${a.dur.toFixed(2)}s`);
        if (fmt.sampleRate !== 24000) problems.push(`SR:${fmt.sampleRate}`);
        const flag = problems.length ? `  ✗ ${problems.join(" ")}` : "  ✓";
        if (problems.length) fails++;
        console.log(`  ${f.padEnd(22)} ${a.dur.toFixed(2)}s peak ${a.peakDb.toFixed(1)}dB rms ${a.rms.toFixed(4)} clip ${a.clipped} sil ${a.leadMs.toFixed(0)}/${a.trailMs.toFixed(0)}ms${flag}`);
      } catch (e) {
        fails++; console.log(`  ${f.padEnd(22)} ERROR ${e.message}`);
      }
    }
  }
  console.log(`\n${total - fails}/${total} clean.${fails ? ` ${fails} FLAGGED.` : ""}`);
  if (fails) process.exitCode = 1;
}
main();
