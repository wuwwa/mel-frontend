// Generate ONLY the soothing longform take, with the disambiguated transcript
// ("It's getting late" — the old "It's late" was misheard by ASR as "It's light",
// failing the verify gate non-deterministically). Saves wav + .words.json.
// node:http (no undici header timeout) so the multi-sentence take can run minutes.
//   node scripts/gen-soothing-longform.mjs

import { writeFile } from "node:fs/promises";
import http from "node:http";

const HOST = "localhost", PORT = 8080;
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const TEXT = "Hey. You don't have to say anything. Just settle in for a minute. It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out.";

function req(method, path, bodyObj) {
  return new Promise((resolve, reject) => {
    const data = bodyObj ? Buffer.from(JSON.stringify(bodyObj)) : null;
    const r = http.request({ host: HOST, port: PORT, path, method,
      headers: data ? { "Content-Type": "application/json", "Content-Length": data.length } : {} },
      (res) => { const c = []; res.on("data", (x) => c.push(x)); res.on("end", () => resolve({ status: res.statusCode, buf: Buffer.concat(c) })); });
    r.on("error", reject); r.setTimeout(0);
    if (data) r.write(data); r.end();
  });
}

async function free() {
  for (let i = 0; i < 60; i++) {
    try { const h = JSON.parse((await req("GET", "/api/v1/health")).buf.toString()); if (h.voice_ready && !h.busy) return true; process.stdout.write(h.busy ? "·" : "?"); }
    catch { process.stdout.write("x"); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  return false;
}

process.stdout.write("• soothing longform — wait-free ");
if (!(await free())) { console.log("server busy/down"); process.exit(1); }
process.stdout.write("gen ");
const { status, buf } = await req("POST", "/api/v1/say", {
  text: TEXT, persona: "soothing", seed: 7, tries: 2, verify: true, verify_retries: 4,
  min_sim: 0.6, sim_reroll: 3, consistency: true, timestamps: true,
});
if (status !== 200) { console.log(`✗ say ${status}: ${buf.toString().slice(0, 120)}`); process.exit(1); }
const j = JSON.parse(buf.toString());
const vf = j.meta?.verify_failed ?? 0;
if (vf > 0) { console.log(`✗ verify_failed=${vf} — NOT saving`); process.exit(2); }
const { buf: wav } = await req("GET", j.url);
if (wav.length < 20000) { console.log(`✗ tiny ${wav.length}B`); process.exit(1); }
await writeFile(`${ROOT}/public/audio/longform/soothing-intro.wav`, wav);
if (Array.isArray(j.words)) await writeFile(`${ROOT}/public/audio/longform/soothing-intro.words.json`, JSON.stringify({ dur: j.seconds, words: j.words }, null, 0));
console.log(`✓ sim ${Number(j.meta?.sim).toFixed(3)}/${Number(j.meta?.sim_mean).toFixed(3)} vf ${vf} ${Number(j.seconds).toFixed(1)}s ${(wav.length / 1024).toFixed(0)}KB words:${j.words?.length ?? 0} pieces:${j.meta?.pieces}`);
