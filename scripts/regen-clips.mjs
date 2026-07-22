// Regenerate all showcase clips from the improved studio (the "Headless UI" model).
//
//   node scripts/regen-clips.mjs            # all clips
//   node scripts/regen-clips.mjs longform   # one family
//   STUDIO=http://localhost:8080 node scripts/regen-clips.mjs
//
// Contract (discovered 2026-06-21):
//   GET  /api/v1/health   -> { ok, voice_ready, sample_rate }
//   GET  /api/v1/voices   -> { voices:[{name,...}], default }
//   POST /api/v1/say {text, voice} -> { ok, url:"/api/wavfile?path=…", meta:{sim,…}, seconds }
//   GET  /api/wavfile?path=…       -> audio/wav bytes
//
// RESILIENCE: each clip is generated AND its WAV downloaded immediately, so if
// the studio dies mid-batch (it has, repeatedly), nothing is stranded — already
// saved clips stay saved and you just re-run for the rest (existing files skipped
// unless --force). Gates on meta.sim (re-tries up to RETRIES for low-sim takes).

import { writeFile, mkdir, access } from "node:fs/promises";
import { dirname, join } from "node:path";

const STUDIO = process.env.STUDIO || "http://localhost:8080";
const MIN_SIM = Number(process.env.MIN_SIM || 0.7);
const RETRIES = Number(process.env.RETRIES || 2);
const FORCE = process.argv.includes("--force");
const ONLY = process.argv.find((a) => ["personas", "range", "longform", "room"].includes(a));
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"); // win path

const sameLine = "I've been thinking about you all day.";

// the full 14-clip manifest: { family, file, voice, text }
const CLIPS = [
  // personas — each mood's signature line
  { family: "personas", file: "warm.wav", voice: "warm", text: "Hey, you. I was just thinking about you, actually." },
  { family: "personas", file: "supportive.wav", voice: "supportive", text: "Wait, you actually did it. That's incredible. I'm so proud of you." },
  { family: "personas", file: "excited.wav", voice: "excited", text: "No way, you actually did it! Tell me everything, I can't wait!" },
  { family: "personas", file: "soothing.wav", voice: "soothing", text: "Hey. It's late. Come here, just breathe. I've got you." },
  // range — the SAME neutral sentence in all four moods (the "it's generative" proof)
  { family: "range", file: "warm.wav", voice: "warm", text: sameLine },
  { family: "range", file: "supportive.wav", voice: "supportive", text: sameLine },
  { family: "range", file: "excited.wav", voice: "excited", text: sameLine },
  { family: "range", file: "soothing.wav", voice: "soothing", text: sameLine },
  // longform — the Read Along centerpiece (auto-stitched by the new model)
  { family: "longform", file: "warm-intro.wav", voice: "warm", text: "Hey. I'm really glad you're here, actually. I was just sitting with my thoughts, and you crossed my mind, like you do. Tell me about your day. I want the whole thing, the good and the messy parts." },
  { family: "longform", file: "soothing-intro.wav", voice: "soothing", text: "Hey. You don't have to say anything. Just settle in for a minute. It's late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out." },
  { family: "longform", file: "excited-intro.wav", voice: "excited", text: "Okay okay okay, you are NOT going to believe what just happened. I got the call. I actually got it. They want me to start in two weeks! I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!" },
  // room — "she reads the room": teasing/tender/playful (personas: teasing→excited, tender→soothing, playful→excited)
  { family: "room", file: "teasing.wav", voice: "excited", text: "Okay, I need you to know I called this. I called it weeks ago, and you said I was being dramatic." },
  { family: "room", file: "tender.wav", voice: "soothing", text: "I missed you. The apartment gets too quiet when you're not around." },
  { family: "room", file: "playful.wav", voice: "excited", text: "Picture it: power's out, candles everywhere, and neither of us can find the bottle opener. Best night ever." },
];

const exists = (p) => access(p).then(() => true).catch(() => false);

async function health() {
  const r = await fetch(`${STUDIO}/api/v1/health`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`health ${r.status}`);
  const j = await r.json();
  if (!j.voice_ready) throw new Error("voice_ready=false");
  return j;
}

const sleep = (ms) => new Promise((s) => setTimeout(s, ms));

// CAUTION: the /health `busy` flag is UNRELIABLE on this studio — observed stuck at
// true permanently even while the GPU happily accepts and completes generations
// (a tiny gen returned in 24s with busy:true the whole time). So we must NOT block
// on it indefinitely, or clips never get attempted. Treat it as ADVISORY: give the
// flag a short grace window to clear (nice when it's honest), but once GRACE elapses
// PROCEED ANYWAY and let the generation itself be the real test of availability.
async function waitForIdle(label = "") {
  const grace = Date.now() + Number(process.env.IDLE_GRACE_MS || 45000); // brief, not the whole run
  let announced = false;
  while (Date.now() < grace) {
    try {
      const h = await fetch(`${STUDIO}/api/v1/health`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json());
      if (h.voice_ready && !h.busy) return true; // honest idle window — take it
    } catch {
      /* studio hiccup — fall through and just try the generation */
    }
    if (!announced) {
      process.stdout.write(`(busy flag set${label ? " for " + label : ""}; flag is unreliable, will try anyway)`);
      announced = true;
    }
    await sleep(Number(process.env.IDLE_POLL_MS || 6000));
  }
  return false; // grace elapsed — proceed regardless; the gen attempt is the real probe
}

async function genOne(clip) {
  // advisory only — never let a stuck busy flag prevent the attempt
  await waitForIdle(`${clip.family}/${clip.file}`);
  let best = null;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    const r = await fetch(`${STUDIO}/api/v1/say`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clip.text, voice: clip.voice }),
      // generous: under GPU load a queued longform take can take a while
      signal: AbortSignal.timeout(Number(process.env.GEN_TIMEOUT || 180000)),
    });
    if (!r.ok) throw new Error(`say ${r.status} for ${clip.family}/${clip.file}`);
    const j = await r.json();
    const sim = j?.meta?.sim ?? 0;
    if (!best || sim > best.sim) best = { url: j.url, sim, seconds: j.seconds, meta: j.meta };
    if (sim >= MIN_SIM) break;
    process.stdout.write(` (sim ${sim.toFixed(3)} < ${MIN_SIM}, retry)`);
  }
  // download the WAV IMMEDIATELY (before the studio can die)
  const wavRes = await fetch(`${STUDIO}${best.url}`, { signal: AbortSignal.timeout(30000) });
  if (!wavRes.ok) throw new Error(`wavfile ${wavRes.status}`);
  const buf = Buffer.from(await wavRes.arrayBuffer());
  const dest = join(ROOT, "public", "audio", clip.family, clip.file);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  return { ...best, bytes: buf.length, dest };
}

async function main() {
  console.log(`Studio: ${STUDIO}  (MIN_SIM ${MIN_SIM}, retries ${RETRIES}${FORCE ? ", --force" : ""})`);
  const h = await health();
  console.log(`Health OK — voice_ready, sr ${h.sample_rate}\n`);

  // short clips (personas/range/room ≈ 1 sentence) land in seconds; longform takes
  // ~175s of sustained GPU. Do the cheap wins first so a short window still pays off.
  const order = { personas: 0, range: 1, room: 2, longform: 3 };
  const list = CLIPS.filter((c) => !ONLY || c.family === ONLY)
    .slice()
    .sort((a, b) => (order[a.family] ?? 9) - (order[b.family] ?? 9));

  const results = [];
  for (const clip of list) {
    const dest = join(ROOT, "public", "audio", clip.family, clip.file);
    process.stdout.write(`• ${clip.family}/${clip.file} [${clip.voice}] `);
    if (!FORCE && (await exists(dest))) {
      console.log("— exists, skip (use --force)");
      continue;
    }
    try {
      const out = await genOne(clip);
      console.log(`✓ sim ${out.sim.toFixed(3)}, ${out.seconds.toFixed(1)}s, ${(out.bytes / 1024).toFixed(0)}KB`);
      results.push({ clip: `${clip.family}/${clip.file}`, sim: out.sim, ok: true });
    } catch (e) {
      console.log(`✗ ${e.message}`);
      results.push({ clip: `${clip.family}/${clip.file}`, ok: false, err: e.message });
      // A per-clip timeout / closed window is NOT a dead studio (waitForIdle gates each
      // gen on a real window). Keep going — this clip just gets retried on a re-run.
      // Only bail if the studio is genuinely unreachable (refused/DNS), not on timeout.
      if (/ECONNREFUSED|ENOTFOUND|getaddrinfo/.test(e.message)) {
        console.error("\nStudio unreachable — stopping. Saved clips persist; re-run to resume the rest.");
        break;
      }
    }
  }
  const ok = results.filter((r) => r.ok).length;
  console.log(`\nDone: ${ok}/${list.length} regenerated.`);
  const failed = results.filter((r) => !r.ok).map((r) => r.clip);
  if (failed.length) console.log(`↻ not yet done (re-run to retry): ${failed.join(", ")}`);
  const low = results.filter((r) => r.ok && r.sim < MIN_SIM);
  if (low.length) console.log(`⚠ below MIN_SIM (${MIN_SIM}): ${low.map((r) => `${r.clip}=${r.sim.toFixed(3)}`).join(", ")}`);
}

main().catch((e) => {
  console.error(`\nFAILED: ${e.message}`);
  console.error("(Is the studio up on " + STUDIO + "? Set STUDIO=http://host:port if elsewhere.)");
  process.exit(1);
});
