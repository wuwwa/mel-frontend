// Generate the shared "Same sentence" range take for the FOUR new moods, so the
// "Same sentence" demo proves all EIGHT moods are one generative voice (it
// currently only has the four core moods). One sentence, generated per mood.
//   node scripts/gen-range-new-moods.mjs
import { writeFile } from "node:fs/promises";
const STUDIO = process.env.STUDIO || "http://localhost:8080";
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const LINE = "I've been thinking about you all day.";  // must match home.voice.sameLine
const PERSONAS = ["curious", "playful", "earnest", "tender-sorrow"];
// backend persona "tender-sorrow" -> site file key "tenderSorrow"
const fileFor = (p) => (p === "tender-sorrow" ? "tenderSorrow" : p) + ".wav";

async function free() {
  for (let i = 0; i < 150; i++) {
    try {
      const h = await fetch(`${STUDIO}/api/v1/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.json());
      if (h.voice_ready && !h.busy) return true;
      process.stdout.write(h.busy ? "·" : "?");
    } catch { process.stdout.write("x"); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  return false;
}
for (const persona of PERSONAS) {
  process.stdout.write(`\n• range/${fileFor(persona)} [${persona}] `);
  if (!(await free())) { console.log("server busy/down"); continue; }
  process.stdout.write("gen ");
  try {
    const body = { text: LINE, persona, seed: 7, tries: 2, verify: true, verify_retries: 3, min_sim: 0.6, sim_reroll: 3, consistency: true };
    const r = await fetch(`${STUDIO}/api/v1/say`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(600000) });
    if (!r.ok) throw new Error(`say ${r.status}`);
    const j = await r.json();
    const vf = j.meta?.verify_failed ?? 0;
    if (vf > 0) throw new Error(`verify_failed=${vf}`);
    const wav = await fetch(`${STUDIO}${j.url}`, { signal: AbortSignal.timeout(30000) });
    const buf = Buffer.from(await wav.arrayBuffer());
    if (buf.length < 20000) throw new Error(`tiny ${buf.length}B`);
    await writeFile(`${ROOT}/public/audio/range/${fileFor(persona)}`, buf);
    console.log(`✓ sim ${Number(j.meta?.sim).toFixed(3)} vf ${vf} ${Number(j.seconds).toFixed(1)}s ${(buf.length / 1024).toFixed(0)}KB`);
  } catch (e) { console.log(`✗ ${String(e.message).slice(0, 70)}`); }
}
console.log("\ndone");
