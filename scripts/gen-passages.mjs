// Generate the NEW longform "she reads a passage" takes (QUOTES-PROPOSAL.txt,
// adopted 2026-07-01) — the content half of the longform-section rework that
// retires the second (lantern) orb. The old <mood>-intro.wav clips stay in place
// and keep serving the live site; these land under NEW filenames so nothing
// flips until the section is rebuilt around them.
//
//   node scripts/gen-passages.mjs             # quiet passage ×4 + curious signature v2
//   node scripts/gen-passages.mjs --bright    # also the bright passage ×4
//
// Same hard gates as regen-verified.mjs: verify:true, verify_failed==0 or the
// clip is NOT saved; word timestamps saved next to each passage take for the
// frame-exact read-along. After a successful run: `node scripts/audit-audio.mjs`,
// then rebuild the section (content.ts swap happens there, not here).
//
// Env: STUDIO (http://localhost:8080), GEN_TIMEOUT (420000), TRIES (2), SEED (7), MIN_SIM (0.6).

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

const STUDIO = process.env.STUDIO || "http://localhost:8080";
const GEN_TIMEOUT = Number(process.env.GEN_TIMEOUT || 420000);
const TRIES = Number(process.env.TRIES || 2);
const SEED = Number(process.env.SEED || 7);
const MIN_SIM = Number(process.env.MIN_SIM || 0.6);
const BRIGHT = process.argv.includes("--bright");
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

// One written page, four readings — same words so the takes double as a range
// proof over sustained speech. Short sentences on purpose (TTS pacing).
const QUIET_PASSAGE =
  "The house gets quiet around this hour. I used to fill it with noise — the radio, " +
  "the dishes, anything. Now I let it stay quiet, and I sit with whatever the day " +
  "left behind. Some nights that's a lot. Some nights it's almost nothing. Either " +
  "way, I stay until it settles.";

const BRIGHT_PASSAGE =
  "So the market on Fifth finally reopened. The one with the crooked awning. I " +
  "walked the whole length of it twice, bought exactly one peach, and ate it " +
  "standing up like it was the best decision I'd made all year. Honestly? It might " +
  "have been.";

// Site mood key -> backend persona (tenderSorrow -> tender-sorrow, as in regen-new-moods.mjs)
const CLIPS = [
  { family: "longform", file: "passage-quiet-warm.wav",         persona: "warm",          longform: true, text: QUIET_PASSAGE },
  { family: "longform", file: "passage-quiet-soothing.wav",     persona: "soothing",      longform: true, text: QUIET_PASSAGE },
  { family: "longform", file: "passage-quiet-earnest.wav",      persona: "earnest",       longform: true, text: QUIET_PASSAGE },
  { family: "longform", file: "passage-quiet-tenderSorrow.wav", persona: "tender-sorrow", longform: true, text: QUIET_PASSAGE },
  // sharpened curious signature (v2 filename — the live curious.wav is untouched
  // until the site copy flips with the section rebuild)
  { family: "personas", file: "curious-v2.wav", persona: "curious",
    text: "Wait — go back. What happened right before that? That's the part I want." },
  ...(BRIGHT ? [
    { family: "longform", file: "passage-bright-excited.wav", persona: "excited", longform: true, text: BRIGHT_PASSAGE },
    { family: "longform", file: "passage-bright-playful.wav", persona: "playful", longform: true, text: BRIGHT_PASSAGE },
    { family: "longform", file: "passage-bright-curious.wav", persona: "curious", longform: true, text: BRIGHT_PASSAGE },
    { family: "longform", file: "passage-bright-warm.wav",    persona: "warm",    longform: true, text: BRIGHT_PASSAGE },
  ] : []),
];

// Politely wait out any in-flight generation (busy:true) before EACH clip — the studio
// may be mid-session on the WSL side; never pile a batch onto someone else's work.
// Requires 2 consecutive quiet reads so we don't fire into the gap between their clips.
async function busyWait(maxMs = Number(process.env.BUSY_WAIT || 1800000)) {
  const t0 = Date.now();
  let quiet = 0;
  for (;;) {
    let h = null;
    try {
      const r = await fetch(`${STUDIO}/api/v1/health`, { signal: AbortSignal.timeout(5000) });
      h = await r.json();
    } catch { /* transient — treat as not-quiet and keep waiting */ }
    if (h?.voice_ready && h?.busy === false) { quiet++; if (quiet >= 2) return; }
    else quiet = 0;
    if (Date.now() - t0 > maxMs) throw new Error(`studio still busy after ${Math.round(maxMs / 60000)}min`);
    await new Promise((r) => setTimeout(r, 5000));
  }
}

// The WSL side is actively worked on, so the server can bounce mid-batch ("fetch
// failed" between health passing and /say answering). Connection-type failures get
// a few patient retries (each re-waits out busy) before we give up on the batch.
const isConnErr = (e) => /ECONNREFUSED|ENOTFOUND|getaddrinfo|fetch failed|socket|UND_ERR/i.test(String(e?.message) + String(e?.cause?.code || ""));

async function genOneWithRetry(clip, attempts = 3) {
  for (let i = 1; ; i++) {
    try {
      return await genOne(clip);
    } catch (e) {
      if (!isConnErr(e) || i >= attempts) throw e;
      process.stdout.write(`(conn lost, retry ${i}/${attempts - 1} in 20s) `);
      await new Promise((r) => setTimeout(r, 20000));
    }
  }
}

async function genOne(clip) {
  await busyWait();
  const body = {
    text: clip.text, persona: clip.persona, seed: SEED, tries: TRIES,
    verify: true, verify_retries: 3, min_sim: MIN_SIM, sim_reroll: 3,
    timestamps: !!clip.longform,
  };
  const r = await fetch(`${STUDIO}/api/v1/say`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(GEN_TIMEOUT),
  });
  if (!r.ok) throw new Error(`say ${r.status}`);
  const j = await r.json();
  const vf = j.meta?.verify_failed ?? 0;
  if (vf > 0) throw new Error(`verify_failed=${vf} (clip suspect — NOT saving)`);
  const wav = await fetch(`${STUDIO}${j.url}`, { signal: AbortSignal.timeout(30000) });
  if (!wav.ok) throw new Error(`wavfile ${wav.status}`);
  const buf = Buffer.from(await wav.arrayBuffer());
  if (buf.length < 20000) throw new Error(`tiny wav ${buf.length}B`);
  const dest = join(ROOT, "public", "audio", clip.family, clip.file);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  if (clip.longform && Array.isArray(j.words)) {
    await writeFile(dest.replace(/\.wav$/, ".words.json"),
      JSON.stringify({ dur: j.seconds, words: j.words }, null, 0));
  }
  return { sim: j.meta?.sim, simMean: j.meta?.sim_mean, vf, seconds: j.seconds, bytes: buf.length, nwords: j.words?.length };
}

async function main() {
  console.log(`Studio ${STUDIO} | seed ${SEED} tries ${TRIES} | verify gate ON | passages${BRIGHT ? " + bright" : ""}`);
  const results = [];
  for (const clip of CLIPS) {
    process.stdout.write(`• ${clip.family}/${clip.file} [${clip.persona}] `);
    try {
      const o = await genOneWithRetry(clip);
      console.log(`✓ sim ${Number(o.sim).toFixed(3)}${o.simMean ? "/" + Number(o.simMean).toFixed(3) : ""} vf ${o.vf} ${Number(o.seconds).toFixed(1)}s ${(o.bytes / 1024).toFixed(0)}KB${o.nwords ? ` words:${o.nwords}` : ""}`);
      results.push({ clip: `${clip.family}/${clip.file}`, ok: true });
    } catch (e) {
      console.log(`✗ ${String(e.message).slice(0, 60)}`);
      results.push({ clip: `${clip.family}/${clip.file}`, ok: false });
      if (/ECONNREFUSED|ENOTFOUND|getaddrinfo|fetch failed/.test(e.message)) { console.error("\nStudio unreachable — stopping; re-run to resume."); break; }
    }
  }
  const ok = results.filter((r) => r.ok).length;
  console.log(`\nDone: ${ok}/${CLIPS.length} verified-clean.`);
  const bad = results.filter((r) => !r.ok);
  if (bad.length) { console.log(`↻ not done: ${bad.map((r) => r.clip).join(", ")}`); process.exit(1); }
  console.log("Next: node scripts/audit-audio.mjs, then rebuild the longform section (content.ts swap).");
}
main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
