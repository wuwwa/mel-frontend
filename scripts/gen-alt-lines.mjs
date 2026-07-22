// Generate the per-mood ALTERNATE signature lines ("her repertoire") for the orb's
// random-response behavior (2026-07-02): after a side's first press (signature) and
// its Second Touch (the shared range line), further presses draw a random line from
// [signature + these alts], never repeating the last. Static site ⇒ variety must be
// pre-generated; these pools are that variety.
//
// Lines are context-free by the same rule as moods[].line (each stands alone as
// "this is a side of me") and short (1–2 sentences) so the plain /say path is safe —
// no stitching needed. Caption == audio stays true because MoodPlayer surfaces the
// exact line it plays.
//
//   node scripts/gen-alt-lines.mjs           # all 16
//   node scripts/gen-alt-lines.mjs warm      # one mood's alts
//
// Same gates as gen-passages.mjs: waits out a busy studio before EACH clip, retries
// connection drops, hard-gates on verify_failed==0. Files: personas/<key>-alt{1,2}.wav.
// After: node scripts/transcode-audio.mjs personas
//
// Env: STUDIO (http://localhost:8080), GEN_TIMEOUT (300000), TRIES (2), SEED (7),
//      MIN_SIM (0.6), BUSY_WAIT (1800000).

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";

const STUDIO = process.env.STUDIO || "http://localhost:8080";
const GEN_TIMEOUT = Number(process.env.GEN_TIMEOUT || 300000);
const TRIES = Number(process.env.TRIES || 2);
const SEED = Number(process.env.SEED || 7);
const MIN_SIM = Number(process.env.MIN_SIM || 0.6);
const ONLY = process.argv[2];
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

// Site mood key -> backend persona; two alternate lines per side of her.
// Keep each line ASR-friendly (no bare interjections like "Shh"/"Hm" — the verify
// gate can't transcribe non-words and will fail the clip).
const ALTS = {
  warm: { persona: "warm", lines: [
    "There you are. The day goes easier when you're in it, you know that?",
    "Come sit with me a while. Nothing needs doing for a minute.",
  ]},
  supportive: { persona: "supportive", lines: [
    "Whatever it is, we'll sort it. You and me. That's how this works.",
    "You did enough today. I mean it. Set it down.",
  ]},
  excited: { persona: "excited", lines: [
    "Okay okay wait. Say it again, slower this time. I want to enjoy it.",
    "Today's one of the good ones. I can feel it. Don't ask me how, I just can.",
  ]},
  soothing: { persona: "soothing", lines: [
    "No rush. The night is long, and it's ours. Land here for a bit.",
    "Slow breath. There you go. The world can knock. We're not answering.",
  ]},
  curious: { persona: "curious", lines: [
    "Okay, new question. What's something you loved as a kid that you never talk about?",
    "You paused just now, before you answered. What was in the pause?",
  ]},
  playful: { persona: "playful", lines: [
    "Oh, don't give me that look. I know exactly what you're about to say.",
    "I'm not saying you were wrong. I'm just saying I remember.",
  ]},
  earnest: { persona: "earnest", lines: [
    "You already know what I'd say. The question is why you needed to hear me say it.",
    "I'd rather be honest with you than easy on you. You know that.",
  ]},
  tenderSorrow: { persona: "tender-sorrow", lines: [
    "It's okay if today was too much. Some days just are.",
    "I'm not going anywhere. Take all the time it takes.",
  ]},
};

async function health() {
  try {
    const r = await fetch(`${STUDIO}/api/v1/health`, { signal: AbortSignal.timeout(5000) });
    return await r.json();
  } catch { return null; }
}

async function busyWait(maxMs = Number(process.env.BUSY_WAIT || 1800000)) {
  const t0 = Date.now();
  let quiet = 0;
  for (;;) {
    const h = await health();
    if (h?.voice_ready && h?.busy === false) { quiet++; if (quiet >= 2) return; }
    else quiet = 0;
    if (Date.now() - t0 > maxMs) throw new Error(`studio still busy after ${Math.round(maxMs / 60000)}min`);
    await new Promise((r) => setTimeout(r, 5000));
  }
}

const isConnErr = (e) => /ECONNREFUSED|ENOTFOUND|getaddrinfo|fetch failed|socket|UND_ERR/i.test(String(e?.message) + String(e?.cause?.code || ""));

async function genOne(key, i, persona, text) {
  await busyWait();
  const r = await fetch(`${STUDIO}/api/v1/say`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text, persona, seed: SEED, tries: TRIES,
      verify: true, verify_retries: 3, min_sim: MIN_SIM, sim_reroll: 3,
    }),
    signal: AbortSignal.timeout(GEN_TIMEOUT),
  });
  if (!r.ok) throw new Error(`say ${r.status}`);
  const j = await r.json();
  const vf = j.meta?.verify_failed ?? 0;
  if (vf > 0) throw new Error(`verify_failed=${vf} (clip suspect — NOT saving)`);
  const wav = await fetch(`${STUDIO}${j.url}`, { signal: AbortSignal.timeout(30000) });
  if (!wav.ok) throw new Error(`wavfile ${wav.status}`);
  const buf = Buffer.from(await wav.arrayBuffer());
  if (buf.length < 15000) throw new Error(`tiny wav ${buf.length}B`);
  const dest = join(ROOT, "public", "audio", "personas", `${key}-alt${i + 1}.wav`);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  return { sim: j.meta?.sim, seconds: j.seconds, bytes: buf.length };
}

async function genWithRetry(key, i, persona, text, attempts = 3) {
  for (let a = 1; ; a++) {
    try { return await genOne(key, i, persona, text); }
    catch (e) {
      if (!isConnErr(e) || a >= attempts) throw e;
      process.stdout.write(`(conn lost, retry ${a}/${attempts - 1} in 20s) `);
      await new Promise((r) => setTimeout(r, 20000));
    }
  }
}

async function main() {
  console.log(`Studio ${STUDIO} | seed ${SEED} tries ${TRIES} | verify gate ON | alt lines${ONLY ? ` (${ONLY} only)` : ""}`);
  const keys = Object.keys(ALTS).filter((k) => !ONLY || k === ONLY);
  const results = [];
  for (const key of keys) {
    const { persona, lines } = ALTS[key];
    for (let i = 0; i < lines.length; i++) {
      process.stdout.write(`• personas/${key}-alt${i + 1}.wav [${persona}] `);
      try {
        const o = await genWithRetry(key, i, persona, lines[i]);
        console.log(`✓ sim ${Number(o.sim).toFixed(3)} ${Number(o.seconds).toFixed(1)}s ${(o.bytes / 1024).toFixed(0)}KB`);
        results.push({ ok: true });
      } catch (e) {
        console.log(`✗ ${String(e.message).slice(0, 60)}`);
        results.push({ ok: false, clip: `${key}-alt${i + 1}` });
      }
    }
  }
  const ok = results.filter((r) => r.ok).length;
  console.log(`\nDone: ${ok}/${results.length} verified-clean.`);
  const bad = results.filter((r) => !r.ok);
  if (bad.length) { console.log(`↻ not done: ${bad.map((r) => r.clip).join(", ")}`); process.exit(1); }
  console.log("Next: node scripts/transcode-audio.mjs personas, then wire moods[].alts in content.ts.");
}
main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
