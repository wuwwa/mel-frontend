#!/usr/bin/env node
/**
 * Transcode PCM-WAV clips under public/audio/ into the two web-light formats that
 * MoodPlayer (the ONLY runtime consumer, via pickAudioExt) picks at runtime: Opus
 * (.opus — Chrome/Firefox/Edge) and AAC (.m4a — Safari). The .wav masters stay put
 * and remain the final onError fallback. ~384KB greeting.wav → ~30KB .opus.
 *
 * public/audio/longform/ is SKIPPED: LongformPlayer deliberately plays the raw .wav
 * (audio.duration === wordsDur is its sync contract) and never requests a transcode —
 * its .opus/.m4a variants were 1.6MB of dead weight in out/ and were deleted 2026-07-12.
 *
 * Idempotent: skips an output that is newer than its source. Run after any clip regen
 * (e.g. scripts/regen-all.mjs) so the transcoded variants match the masters:
 *
 *   node scripts/transcode-audio.mjs            # all clips, only stale ones
 *   node scripts/transcode-audio.mjs --force    # rebuild everything
 *   node scripts/transcode-audio.mjs greeting   # only public/audio/greeting/*.wav
 *
 * Requires ffmpeg on PATH (with libopus + aac, both in any standard build).
 */
import { readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const AUDIO = join(ROOT, "public", "audio");
const args = process.argv.slice(2);
const force = args.includes("--force");
const only = args.find((a) => !a.startsWith("--")); // optional subfolder filter

// speech-tuned, mono, 24 kHz (matches the masters): Opus VBR ~32k, AAC ~48k.
const ENCODES = [
  { ext: "opus", ff: ["-c:a", "libopus", "-b:a", "32k", "-vbr", "on", "-application", "voip", "-ar", "24000", "-ac", "1"] },
  { ext: "m4a",  ff: ["-c:a", "aac", "-b:a", "48k", "-ar", "24000", "-ac", "1", "-movflags", "+faststart"] },
];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === "longform") continue; // raw-wav only (see header) — don't regenerate its transcodes
      yield* walk(p);
    } else if (name.toLowerCase().endsWith(".wav")) yield p;
  }
}

function fresh(src, out) {
  return existsSync(out) && statSync(out).mtimeMs >= statSync(src).mtimeMs;
}

let made = 0, skipped = 0, failed = 0;
for (const wav of walk(AUDIO)) {
  if (only && !wav.split(/[\\/]/).includes(only)) continue;
  for (const { ext, ff } of ENCODES) {
    const out = wav.replace(/\.wav$/i, "." + ext);
    if (!force && fresh(wav, out)) { skipped++; continue; }
    try {
      execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", wav, ...ff, out], { stdio: "inherit" });
      made++;
      console.log("✓", out.slice(ROOT.length + 1).replace(/\\/g, "/"));
    } catch {
      failed++;
      console.error("✗ failed:", wav.slice(ROOT.length + 1).replace(/\\/g, "/"));
    }
  }
}
console.log(`\ntranscode-audio: ${made} written, ${skipped} up-to-date, ${failed} failed.`);
process.exit(failed ? 1 : 0);
