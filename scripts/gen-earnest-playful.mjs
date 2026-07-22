// Generate just the two remaining new-mood clips (earnest, playful) after their
// persona references were swapped to SHORT clips (s20 10.5s / s11 8.0s) — the
// previous 80.6s / 16.9s refs blew the KV-cache and OOM-killed the headless server.
// busyWait yields to the user's in-flight consistency A/B; hard-gates verify_failed==0.
//   node scripts/gen-earnest-playful.mjs
import { writeFile } from "node:fs/promises";
const STUDIO = process.env.STUDIO || "http://localhost:8080";
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const CLIPS = [
  { file: "earnest.wav", persona: "earnest",
    text: "No — hold on, I actually don't agree with you on this one, and I'd be lying if I just nodded along." },
  { file: "playful.wav", persona: "playful",
    text: "Oh, you 'forgot' to call. Mm-hm. And I suppose you also forgot you told me the exact same thing on Tuesday." },
];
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
for (const c of CLIPS) {
  process.stdout.write(`\n• ${c.persona} `);
  if (!(await free())) { console.log("server busy/down — skipping"); continue; }
  process.stdout.write("gen ");
  try {
    const body = { text: c.text, persona: c.persona, seed: 7, tries: 2, verify: true, verify_retries: 3, min_sim: 0.6, sim_reroll: 3, consistency: true };
    const r = await fetch(`${STUDIO}/api/v1/say`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(600000) });
    if (!r.ok) throw new Error(`say ${r.status}`);
    const j = await r.json();
    const vf = j.meta?.verify_failed ?? 0;
    if (vf > 0) throw new Error(`verify_failed=${vf}`);
    const wav = await fetch(`${STUDIO}${j.url}`, { signal: AbortSignal.timeout(30000) });
    const buf = Buffer.from(await wav.arrayBuffer());
    if (buf.length < 20000) throw new Error(`tiny ${buf.length}B`);
    await writeFile(`${ROOT}/public/audio/personas/${c.file}`, buf);
    console.log(`✓ sim ${Number(j.meta?.sim).toFixed(3)} vf ${vf} ${Number(j.seconds).toFixed(1)}s ${(buf.length / 1024).toFixed(0)}KB`);
  } catch (e) { console.log(`✗ ${String(e.message).slice(0, 70)}`); }
}
console.log("\ndone");
