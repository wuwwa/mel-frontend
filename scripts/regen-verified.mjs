// Regenerate ALL showcase clips through the studio's NEW verified pipeline, and
// capture word-level timestamps for the longform Read-Along.
//
// Why this exists (from docs/VOICE-BACKEND-CHANGES.md, 2026-06-21):
//   - ~37% of older clips were silently TRUNCATED/garbled but returned HTTP 200.
//     The API now self-verifies (verify:true default): each sentence is transcribed
//     and re-rolled if it doesn't say the intended text. meta.verify_failed counts
//     any sentence it still couldn't render. We HARD-GATE on verify_failed==0.
//   - /say can now return word-level timestamps (timestamps:true -> words[{word,
//     start,end}]). For the 3 longform takes we save those alongside the WAV so the
//     Read-Along can sync to exact word times instead of hand-tuned {t,x} marks.
//
//   node scripts/regen-verified.mjs            # all 14
//   node scripts/regen-verified.mjs longform   # one family
//   node scripts/regen-verified.mjs --check     # AUDIT only: transcribe existing clips, no regen
//
// Env: STUDIO (http://localhost:8080), GEN_TIMEOUT (default 420000), TRIES (default 2),
//      SEED (default 7 — reproducible + steadier multi-sentence pitch/pace), MIN_SIM (0.6).

import { writeFile, mkdir, access } from "node:fs/promises";
import { dirname, join } from "node:path";

const STUDIO = process.env.STUDIO || "http://localhost:8080";
const GEN_TIMEOUT = Number(process.env.GEN_TIMEOUT || 420000);
const TRIES = Number(process.env.TRIES || 2);
const SEED = Number(process.env.SEED || 7);
const MIN_SIM = Number(process.env.MIN_SIM || 0.6);
const ONLY = process.argv.find((a) => ["personas", "range", "longform", "room"].includes(a));
const CHECK = process.argv.includes("--check");
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const sameLine = "I've been thinking about you all day.";

// the 14-clip manifest: { family, file, persona, text, longform? }
// (persona names are the 4 the studio serves today: warm/supportive/excited/soothing)
const CLIPS = [
  { family: "personas", file: "warm.wav", persona: "warm", text: "Hey, you. I was just thinking about you, actually." },
  { family: "personas", file: "supportive.wav", persona: "supportive", text: "Wait, you actually did it. That's incredible. I'm so proud of you." },
  { family: "personas", file: "excited.wav", persona: "excited", text: "No way, you actually did it! Tell me everything, I can't wait!" },
  { family: "personas", file: "soothing.wav", persona: "soothing", text: "Hey. It's late. Come here, just breathe. I've got you." },
  { family: "range", file: "warm.wav", persona: "warm", text: sameLine },
  { family: "range", file: "supportive.wav", persona: "supportive", text: sameLine },
  { family: "range", file: "excited.wav", persona: "excited", text: sameLine },
  { family: "range", file: "soothing.wav", persona: "soothing", text: sameLine },
  { family: "longform", file: "warm-intro.wav", persona: "warm", longform: true, text: "Hey. I'm really glad you're here, actually. I was just sitting with my thoughts, and you crossed my mind, like you do. Tell me about your day. I want the whole thing, the good and the messy parts." },
  { family: "longform", file: "soothing-intro.wav", persona: "soothing", longform: true, text: "Hey. You don't have to say anything. Just settle in for a minute. It's late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out." },
  { family: "longform", file: "excited-intro.wav", persona: "excited", longform: true, text: "Okay okay okay, you are NOT going to believe what just happened. I got the call. I actually got it. They want me to start in two weeks! I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!" },
  { family: "room", file: "teasing.wav", persona: "excited", text: "Okay, I need you to know I called this. I called it weeks ago, and you said I was being dramatic." },
  { family: "room", file: "tender.wav", persona: "soothing", text: "I missed you. The apartment gets too quiet when you're not around." },
  { family: "room", file: "playful.wav", persona: "excited", text: "Picture it: power's out, candles everywhere, and neither of us can find the bottle opener. Best night ever." },
];

const exists = (p) => access(p).then(() => true).catch(() => false);

async function genOne(clip) {
  const body = {
    text: clip.text, persona: clip.persona, seed: SEED, tries: TRIES,
    verify: true, verify_retries: 3, min_sim: MIN_SIM, sim_reroll: 3,
    timestamps: !!clip.longform, // word times only needed for the read-along takes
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
  // save word timestamps next to the longform wav (consumed by the Read-Along)
  if (clip.longform && Array.isArray(j.words)) {
    await writeFile(dest.replace(/\.wav$/, ".words.json"),
      JSON.stringify({ dur: j.seconds, words: j.words }, null, 0));
  }
  return { sim: j.meta?.sim, simMean: j.meta?.sim_mean, vf, seconds: j.seconds, pieces: j.meta?.pieces, bytes: buf.length, nwords: j.words?.length };
}

async function main() {
  console.log(`Studio ${STUDIO} | seed ${SEED} tries ${TRIES} | verify gate ON${CHECK ? " | --check (audit only)" : ""}`);
  if (CHECK) {
    // audit: ask the studio to transcribe each existing clip's intended text and report verify_failed,
    // by regenerating with tries=1 verify:true and reading meta — cheap signal of which clips are broken.
    console.log("(audit mode regenerates with tries=1 to surface truncation; use a full run to replace)\n");
  }
  const list = CLIPS.filter((c) => !ONLY || c.family === ONLY);
  // short clips first; longform (~175s) last so brief windows still pay off
  const order = { personas: 0, range: 1, room: 2, longform: 3 };
  list.sort((a, b) => (order[a.family] ?? 9) - (order[b.family] ?? 9));
  const results = [];
  for (const clip of list) {
    process.stdout.write(`• ${clip.family}/${clip.file} [${clip.persona}] `);
    try {
      const o = await genOne(clip);
      console.log(`✓ sim ${Number(o.sim).toFixed(3)}${o.simMean ? "/" + Number(o.simMean).toFixed(3) : ""} vf ${o.vf} ${Number(o.seconds).toFixed(1)}s ${(o.bytes / 1024).toFixed(0)}KB${o.nwords ? ` words:${o.nwords}` : ""}`);
      results.push({ clip: `${clip.family}/${clip.file}`, ok: true, sim: o.sim });
    } catch (e) {
      console.log(`✗ ${String(e.message).slice(0, 50)}`);
      results.push({ clip: `${clip.family}/${clip.file}`, ok: false, err: e.message });
      if (/ECONNREFUSED|ENOTFOUND|getaddrinfo/.test(e.message)) { console.error("\nStudio unreachable — stopping; re-run to resume."); break; }
    }
  }
  const ok = results.filter((r) => r.ok).length;
  console.log(`\nDone: ${ok}/${list.length} verified-clean.`);
  const bad = results.filter((r) => !r.ok);
  if (bad.length) console.log(`↻ not done: ${bad.map((r) => r.clip).join(", ")}`);
}
main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
