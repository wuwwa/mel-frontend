// Regenerate the "She reads the room" panel clips with the now-correct distinct
// personas. These lines were originally made in the 4-persona era with stand-in
// personas (teasing/playful -> excited, tender -> soothing). Now that playful and
// tender-sorrow exist as real registers, generate each line in the persona it
// actually represents, so the panel honestly demonstrates the distinct moods.
//   node scripts/gen-room-clips.mjs
import { writeFile } from "node:fs/promises";
import http from "node:http";

const HOST = "localhost", PORT = 8080;
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const CLIPS = [
  { file: "teasing.wav", persona: "playful",
    text: "Okay, I need you to know I called this. I called it weeks ago, and you said I was being dramatic." },
  { file: "tender.wav", persona: "tender-sorrow",
    text: "I missed you. The apartment gets too quiet when you're not around." },
  { file: "playful.wav", persona: "playful",
    text: "Picture it: power's out, candles everywhere, and neither of us can find the bottle opener. Best night ever." },
];

function req(method, path, bodyObj) {
  return new Promise((resolve, reject) => {
    const data = bodyObj ? Buffer.from(JSON.stringify(bodyObj)) : null;
    const r = http.request({ host: HOST, port: PORT, path, method,
      headers: data ? { "Content-Type": "application/json", "Content-Length": data.length } : {} },
      (res) => { const c = []; res.on("data", (x) => c.push(x)); res.on("end", () => resolve({ status: res.statusCode, buf: Buffer.concat(c) })); });
    r.on("error", reject);
    r.setTimeout(0);
    if (data) r.write(data);
    r.end();
  });
}
async function free() {
  for (let i = 0; i < 150; i++) {
    try { const { buf } = await req("GET", "/api/v1/health"); const h = JSON.parse(buf.toString());
      if (h.voice_ready && !h.busy) return true; process.stdout.write(h.busy ? "·" : "?"); }
    catch { process.stdout.write("x"); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  return false;
}
for (const c of CLIPS) {
  process.stdout.write(`\n• room/${c.file} [${c.persona}] `);
  if (!(await free())) { console.log("server busy/down"); continue; }
  process.stdout.write("gen ");
  const { status, buf } = await req("POST", "/api/v1/say", {
    text: c.text, persona: c.persona, seed: 7, tries: 2, verify: true, verify_retries: 3,
    min_sim: 0.6, sim_reroll: 3, consistency: true,
  });
  if (status !== 200) { console.log(`✗ say ${status}`); continue; }
  const j = JSON.parse(buf.toString());
  const vf = j.meta?.verify_failed ?? 0;
  if (vf > 0) { console.log(`✗ verify_failed=${vf}`); continue; }
  const { buf: wav } = await req("GET", j.url);
  if (wav.length < 20000) { console.log(`✗ tiny ${wav.length}B`); continue; }
  await writeFile(`${ROOT}/public/audio/room/${c.file}`, wav);
  console.log(`✓ sim ${Number(j.meta?.sim).toFixed(3)} vf ${vf} ${Number(j.seconds).toFixed(1)}s ${(wav.length / 1024).toFixed(0)}KB`);
}
console.log("\ndone");
