// One-off: regenerate ONLY the 4 clips still on the old model, waiting for a real
// GPU window (via the /health `busy` flag) before each generation. Commits nothing —
// just writes the WAVs; commit after. Re-run-safe: each WAV downloads immediately,
// and an already-improved clip can simply be skipped by editing REMAINING below.
//
//   node scripts/regen-remaining.mjs
//
// Env: WAIT_IDLE_MS (per-clip wait budget, default 30min), IDLE_POLL_MS (6s),
//      GEN_TIMEOUT (200s), MIN_SIM (0.62), RETRIES (1).

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

const STUDIO = process.env.STUDIO || "http://localhost:8080";
const MIN_SIM = Number(process.env.MIN_SIM || 0.62);
const RETRIES = Number(process.env.RETRIES || 1);
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));

// clips still needing a fresh take against the improved voice (edit as they land).
// Short clips first so brief windows still pay off; longform needs ~175s sustained.
const REMAINING = [
  { family: "longform", file: "warm-intro.wav", voice: "warm",
    text: "Hey. I'm really glad you're here, actually. I was just sitting with my thoughts, and you crossed my mind, like you do. Tell me about your day. I want the whole thing, the good and the messy parts." },
  { family: "longform", file: "soothing-intro.wav", voice: "soothing",
    text: "Hey. You don't have to say anything. Just settle in for a minute. It's late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out." },
];

// The /health `busy` flag is UNRELIABLE (observed stuck true while the GPU still
// completes gens). Give it a short grace window to clear, then PROCEED ANYWAY —
// the generation itself is the real availability test. Never block forever on it.
async function waitForIdle(label) {
  const grace = Date.now() + Number(process.env.IDLE_GRACE_MS || 45000);
  let announced = false;
  while (Date.now() < grace) {
    try {
      const h = await fetch(`${STUDIO}/api/v1/health`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json());
      if (h.voice_ready && !h.busy) return true;
      if (!announced) { console.log(`  …busy flag set for ${label} (unreliable; will try anyway)`); announced = true; }
    } catch { /* fall through and just try */ }
    await sleep(Number(process.env.IDLE_POLL_MS || 6000));
  }
  return false;
}

async function genOne(clip) {
  await waitForIdle(`${clip.family}/${clip.file}`); // advisory only — always attempt
  let best = null;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    const r = await fetch(`${STUDIO}/api/v1/say`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clip.text, voice: clip.voice }),
      signal: AbortSignal.timeout(Number(process.env.GEN_TIMEOUT || 200000)),
    });
    if (!r.ok) throw new Error(`say ${r.status}`);
    const j = await r.json();
    const sim = j?.meta?.sim ?? 0;
    if (!best || sim > best.sim) best = { url: j.url, sim, seconds: j.seconds };
    if (sim >= MIN_SIM) break;
    if (attempt < RETRIES) { console.log(`    sim ${sim.toFixed(3)} < ${MIN_SIM}, retrying`); await waitForIdle(clip.file); }
  }
  const wav = await fetch(`${STUDIO}${best.url}`, { signal: AbortSignal.timeout(30000) });
  if (!wav.ok) throw new Error(`wavfile ${wav.status}`);
  const buf = Buffer.from(await wav.arrayBuffer());
  const dest = join(ROOT, "public", "audio", clip.family, clip.file);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  return { ...best, bytes: buf.length };
}

let done = 0;
for (const clip of REMAINING) {
  process.stdout.write(`• ${clip.family}/${clip.file} [${clip.voice}] `);
  try {
    const out = await genOne(clip);
    console.log(`✓ sim ${out.sim.toFixed(3)}, ${out.seconds.toFixed(1)}s, ${(out.bytes / 1024).toFixed(0)}KB`);
    done++;
  } catch (e) {
    console.log(`✗ ${e.message}`);
  }
}
console.log(`\nDone: ${done}/${REMAINING.length} of the remaining clips regenerated.`);
