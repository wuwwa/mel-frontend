// Generate the FOUR new personas' showcase clips through the verified headless
// pipeline, so they can be flipped from "coming soon" to playable on the site.
//
// The backend (WSL ~/csm-streaming) now registers 8 personas — the original four
// (warm/supportive/excited/soothing) plus curious/playful/earnest/tender-sorrow.
// This script produces ONE signature clip per new mood (the same line the site
// already captions for it), through /api/v1/say with:
//   - consistency:true  (default; one tonal key across sentences — the new fix)
//   - verify:true       (ASR re-roll; HARD-GATE on meta.verify_failed==0)
//   - timestamps:false  (signature clips are short; no read-along needed)
//
// Site key  ->  backend persona  (note the with-you / tender-sorrow mapping)
//   curious       -> curious
//   playful       -> playful
//   earnest       -> earnest
//   tenderSorrow  -> tender-sorrow   (site uses camelCase key, label "With you")
//
//   node scripts/regen-new-moods.mjs
//
// Env: STUDIO (http://localhost:8080), GEN_TIMEOUT (default 600000 — long refs are
//      slow), TRIES (default 3), SEED (7), MIN_SIM (0.6).

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

const STUDIO = process.env.STUDIO || "http://localhost:8080";
const GEN_TIMEOUT = Number(process.env.GEN_TIMEOUT || 600000);
const TRIES = Number(process.env.TRIES || 3);
const SEED = Number(process.env.SEED || 7);
const MIN_SIM = Number(process.env.MIN_SIM || 0.6);
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

// The lines are the site's own captions for each coming-soon mood (lib/content.ts
// home.voice.moods[].line) — so the audio matches the displayed text exactly.
const CLIPS = [
  { file: "curious.wav", persona: "curious",
    text: "Wait, say that part again — the bit where you almost didn't go. I want to know what changed your mind." },
  { file: "playful.wav", persona: "playful",
    text: "Oh, you 'forgot' to call. Mm-hm. And I suppose you also forgot you told me the exact same thing on Tuesday." },
  { file: "earnest.wav", persona: "earnest",
    text: "No — hold on, I actually don't agree with you on this one, and I'd be lying if I just nodded along." },
  { file: "tenderSorrow.wav", persona: "tender-sorrow",
    text: "You don't have to make it sound okay for me. I'd rather feel it with you than pretend it's smaller than it is." },
];

async function busyWait() {
  // Be a good GPU citizen: if a generation is in flight (the live worker, the studio,
  // or an in-flight backend experiment), wait rather than queue-and-contend.
  for (let i = 0; i < 120; i++) {
    try {
      const h = await fetch(`${STUDIO}/api/v1/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.json());
      if (h.voice_ready && !h.busy) return true;
      process.stdout.write(h.busy ? "·" : "?");
    } catch { process.stdout.write("x"); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  return false;
}

async function genOne(clip) {
  const body = {
    text: clip.text, persona: clip.persona, seed: SEED, tries: TRIES,
    verify: true, verify_retries: 3, min_sim: MIN_SIM, sim_reroll: 3,
    consistency: true, timestamps: false,
  };
  const r = await fetch(`${STUDIO}/api/v1/say`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(GEN_TIMEOUT),
  });
  if (!r.ok) throw new Error(`say ${r.status}`);
  const j = await r.json();
  const vf = j.meta?.verify_failed ?? 0;
  if (vf > 0) throw new Error(`verify_failed=${vf} (suspect — NOT saving)`);
  const wav = await fetch(`${STUDIO}${j.url}`, { signal: AbortSignal.timeout(30000) });
  if (!wav.ok) throw new Error(`wavfile ${wav.status}`);
  const buf = Buffer.from(await wav.arrayBuffer());
  if (buf.length < 20000) throw new Error(`tiny wav ${buf.length}B`);
  const dest = join(ROOT, "public", "audio", "personas", clip.file);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  return { sim: j.meta?.sim, simMean: j.meta?.sim_mean, vf, seconds: j.seconds, pieces: j.meta?.pieces, bytes: buf.length };
}

async function main() {
  console.log(`Studio ${STUDIO} | seed ${SEED} tries ${TRIES} | verify gate ON | new moods: curious/playful/earnest/tender-sorrow`);
  const results = [];
  for (const clip of CLIPS) {
    process.stdout.write(`• personas/${clip.file} [${clip.persona}] waiting-for-free `);
    if (!(await busyWait())) { console.log("✗ server busy/timeout"); results.push({ clip: clip.file, ok: false }); continue; }
    process.stdout.write("gen ");
    try {
      const o = await genOne(clip);
      console.log(`✓ sim ${Number(o.sim).toFixed(3)}${o.simMean ? "/" + Number(o.simMean).toFixed(3) : ""} vf ${o.vf} ${Number(o.seconds).toFixed(1)}s ${(o.bytes / 1024).toFixed(0)}KB`);
      results.push({ clip: clip.file, ok: true, sim: o.sim });
    } catch (e) {
      console.log(`✗ ${String(e.message).slice(0, 60)}`);
      results.push({ clip: clip.file, ok: false, err: e.message });
      if (/ECONNREFUSED|ENOTFOUND|getaddrinfo/.test(e.message)) { console.error("Studio unreachable — stopping."); break; }
    }
  }
  const ok = results.filter((r) => r.ok).length;
  console.log(`\nDone: ${ok}/${CLIPS.length} verified-clean.`);
  if (ok < CLIPS.length) process.exitCode = 1;
}
main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
