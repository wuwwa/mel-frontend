#!/usr/bin/env node
/**
 * Transcode PCM-WAV clips under public/audio/ into the two web-light formats that
 * lib/voice-player.ts (the only runtime consumer) picks at runtime: Opus
 * (.opus — Chrome/Firefox/Edge) and AAC (.m4a — Safari). The .wav masters stay put
 * and remain the final fallback. ~384KB greeting.wav → ~30KB .opus.
 *
 * The longform readings (every public/audio/.../longform/ folder) are transcoded too: the orb's
 * centre press plays them through the same Opus -> m4a -> wav ladder as the short
 * clips. (Their variants were deleted 2026-07-12, when the retired LongformPlayer
 * played the raw .wav for word sync; nothing syncs words to them now.)
 *
 * Mastering (loudness, edges) is applied here, to the variants only. The masters are
 * never rewritten. The targets and the reasons are in docs/VOICE.md.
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
import { execFileSync, spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const AUDIO = join(ROOT, "public", "audio");
const args = process.argv.slice(2);
const force = args.includes("--force");
const only = args.find((a) => !a.startsWith("--")); // optional subfolder filter

const ENCODES = [
  { ext: "opus", ff: ["-c:a", "libopus", "-b:a", "40k", "-vbr", "on", "-application", "audio", "-ar", "24000", "-ac", "1"] },
  { ext: "m4a",  ff: ["-c:a", "aac", "-b:a", "64k", "-ar", "24000", "-ac", "1", "-movflags", "+faststart"] },
];

const TYPICAL_MASTER_LUFS = -30;
const DELIVERY_LUFS = -18;
const MOOD_LEVEL_KEPT = 0.3;
const PEAK_CEILING = 0.8;
const LEAD_SECONDS = 0.03;
const TAIL_FADE_SECONDS = 0.03;
const TAIL_SILENCE_SECONDS = 0.25;

function measureLufs(wav) {
  const { stderr } = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", wav, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" });
  const readings = [...stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)];
  const lufs = Number(readings.at(-1)?.[1]);
  if (!Number.isFinite(lufs)) throw new Error(`no loudness reading for ${wav}`);
  return lufs;
}

function masteringFilter(lufs) {
  const target = DELIVERY_LUFS + MOOD_LEVEL_KEPT * (lufs - TYPICAL_MASTER_LUFS);
  const trimEdge = (keep) => `silenceremove=start_periods=1:start_threshold=-55dB:start_silence=${keep}:detection=peak`;
  return [
    trimEdge(LEAD_SECONDS),
    "areverse",
    trimEdge(TAIL_FADE_SECONDS),
    `afade=t=in:d=${TAIL_FADE_SECONDS}`,
    "areverse",
    "highpass=f=60",
    `volume=${(target - lufs).toFixed(2)}dB`,
    "aresample=96000",
    `alimiter=limit=${PEAK_CEILING}:attack=4:release=60:level=disabled`,
    "aresample=24000",
    `apad=pad_dur=${TAIL_SILENCE_SECONDS}`,
  ].join(",");
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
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
      execFileSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", wav, "-af", masteringFilter(measureLufs(wav)), ...ff, out], { stdio: "inherit" });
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
