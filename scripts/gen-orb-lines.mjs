// Generate the NEW neutral orb mood lines (2026-07-04 re-curation): ONE self-contained,
// expressive, NON-companion line per mood — the voice being a person about its own world,
// never a companion addressing the listener. Overwrites public/audio/personas/<key>.wav.
//
// Same hard gate as gen-passages.mjs: HTTP 200 + meta.verify_failed==0 + WAV size floor, or
// the clip is NOT saved (the old file stays). After a clean run:
//   node scripts/audit-audio.mjs personas
//   node scripts/transcode-audio.mjs personas
// then wire content.ts each mood's `line` + `src` -> /audio/personas/<key>.wav.
//
//   node scripts/gen-orb-lines.mjs                 # all 8
//   node scripts/gen-orb-lines.mjs warm curious    # a subset
//
// Env: STUDIO (http://localhost:8080), GEN_TIMEOUT (420000), TRIES (3), SEED (42), MIN_SIM (0.65).

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

const STUDIO = process.env.STUDIO || "http://localhost:8080";
const GEN_TIMEOUT = Number(process.env.GEN_TIMEOUT || 420000);
const TRIES = Number(process.env.TRIES || 3);
const SEED = Number(process.env.SEED || 42);
const MIN_SIM = Number(process.env.MIN_SIM || 0.65);
const VERIFY_RETRIES = Number(process.env.VERIFY_RETRIES || 3);
const SIM_REROLL = Number(process.env.SIM_REROLL || 3);
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

// site mood key -> backend persona (only tenderSorrow differs)
const BACKEND = { tenderSorrow: "tender-sorrow" };
const backendName = (k) => BACKEND[k] || k;

// The approved set — one neutral, expressive, self-contained line per mood.
const LINES = {
  warm:         "My mom hummed the same little tune every time she cooked. Caught myself doing it tonight, out of nowhere.",
  supportive:   "Someone sat with me through the worst week of my life and never once told me to cheer up. I still think about that.",
  excited:      "I got the call. They want me to start in two weeks — I've read the email four times just to be sure it's real.",
  soothing:     "The rain just stopped. It's gone that particular kind of quiet where all you can hear is the gutters still dripping.",
  curious:      "There's a door in this building I've never once seen open. Today it was open. So now, obviously, I can't think about anything else.",
  playful:      "I just lost an argument to a vending machine. It kept my dollar and my dignity.",
  earnest:      "I used to call it luck when something worked out. I've stopped saying that. It was never only luck.",
  tenderSorrow: "My grandfather's coat still hangs by the door. Nobody's moved it. I think we're all still pretending he might need it.",
};

const which = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const keys = which.length ? which : Object.keys(LINES);

// Politely wait out any in-flight generation before EACH clip (the WSL studio may be mid-session).
async function busyWait(maxMs = Number(process.env.BUSY_WAIT || 1800000)) {
  const t0 = Date.now();
  let quiet = 0;
  for (;;) {
    let h = null;
    try {
      const r = await fetch(`${STUDIO}/api/v1/health`, { signal: AbortSignal.timeout(5000) });
      h = await r.json();
    } catch { /* transient — keep waiting */ }
    if (h?.voice_ready && h?.busy === false) { quiet++; if (quiet >= 2) return; }
    else quiet = 0;
    if (Date.now() - t0 > maxMs) throw new Error(`studio still busy after ${Math.round(maxMs / 60000)}min`);
    await new Promise((r) => setTimeout(r, 5000));
  }
}

const isConnErr = (e) => /ECONNREFUSED|ENOTFOUND|getaddrinfo|fetch failed|socket|UND_ERR/i.test(String(e?.message) + String(e?.cause?.code || ""));

async function genOneWithRetry(key, attempts = 3) {
  for (let i = 1; ; i++) {
    try { return await genOne(key); }
    catch (e) {
      if (!isConnErr(e) || i >= attempts) throw e;
      process.stdout.write(`(conn lost, retry ${i}/${attempts - 1} in 20s) `);
      await new Promise((r) => setTimeout(r, 20000));
    }
  }
}

async function genOne(key) {
  await busyWait();
  const body = {
    text: LINES[key], persona: backendName(key), seed: SEED, tries: TRIES,
    verify: true, verify_retries: VERIFY_RETRIES, min_sim: MIN_SIM, sim_reroll: SIM_REROLL,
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
  const dest = join(ROOT, "public", "audio", "personas", `${key}.wav`);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  return { sim: j.meta?.sim, simMean: j.meta?.sim_mean, vf, seconds: j.seconds, bytes: buf.length };
}

async function main() {
  console.log(`Studio ${STUDIO} | seed ${SEED} tries ${TRIES} min_sim ${MIN_SIM} | verify gate ON | ${keys.length} orb lines`);
  const results = [];
  for (const key of keys) {
    if (!LINES[key]) { console.log(`? unknown mood "${key}" — skipping`); continue; }
    process.stdout.write(`• personas/${key}.wav [${backendName(key)}] `);
    try {
      const o = await genOneWithRetry(key);
      console.log(`✓ sim ${Number(o.sim).toFixed(3)}${o.simMean ? "/" + Number(o.simMean).toFixed(3) : ""} vf ${o.vf} ${Number(o.seconds).toFixed(1)}s ${(o.bytes / 1024).toFixed(0)}KB`);
      results.push({ key, ok: true });
    } catch (e) {
      console.log(`✗ ${String(e.message).slice(0, 70)}`);
      results.push({ key, ok: false });
      // Don't kill the batch on a flaky connection — the WSL studio bounces mid-run; skip
      // this clip and try the next one. Re-run with the failed keys to fill the gaps.
    }
  }
  const ok = results.filter((r) => r.ok).length;
  console.log(`\nDone: ${ok}/${keys.length} verified-clean.`);
  const bad = results.filter((r) => !r.ok);
  if (bad.length) { console.log(`↻ not done: ${bad.map((r) => r.key).join(", ")}`); process.exit(1); }
  console.log("Next: node scripts/audit-audio.mjs personas, then transcode-audio.mjs personas, then wire content.ts.");
}
main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
