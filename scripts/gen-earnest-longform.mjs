// Generate a LONGFORM earnest take for the Read-Along — sustained, multi-sentence
// conviction in the new "earnest" register, with word-level timestamps so the
// read-along light is frame-exact.
//
// A 4-sentence stitched + verified + timestamped take can take >5 min on this GPU.
// Node's global fetch (undici) has a ~5-min headers timeout that silently kills the
// request even while the server is still generating. We use the built-in node:http
// client (no default header timeout) for the long /say call to wait it out.
//   node scripts/gen-earnest-longform.mjs
import { writeFile } from "node:fs/promises";
import http from "node:http";

const HOST = "localhost", PORT = 8080;
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const TEXT = "I'm going to be honest with you, because you matter too much for me to just nod along. I don't think you're giving yourself enough credit here. I have watched you do the hard thing, more than once. So when you call it luck, I'm not going to agree with you.";

function req(method, path, bodyObj) {
  return new Promise((resolve, reject) => {
    const data = bodyObj ? Buffer.from(JSON.stringify(bodyObj)) : null;
    const r = http.request({ host: HOST, port: PORT, path, method,
      headers: data ? { "Content-Type": "application/json", "Content-Length": data.length } : {} },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, buf: Buffer.concat(chunks) }));
      });
    r.on("error", reject);
    r.setTimeout(0); // no timeout — generation can take many minutes
    if (data) r.write(data);
    r.end();
  });
}

async function free() {
  for (let i = 0; i < 150; i++) {
    try {
      const { buf } = await req("GET", "/api/v1/health");
      const h = JSON.parse(buf.toString());
      if (h.voice_ready && !h.busy) return true;
      process.stdout.write(h.busy ? "·" : "?");
    } catch { process.stdout.write("x"); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  return false;
}

process.stdout.write("• longform earnest waiting-for-free ");
if (!(await free())) { console.log("server busy/down"); process.exit(1); }
process.stdout.write("gen ");
const { status, buf } = await req("POST", "/api/v1/say", {
  text: TEXT, persona: "earnest", seed: 7, tries: 2, verify: true, verify_retries: 3,
  min_sim: 0.6, sim_reroll: 3, consistency: true, timestamps: true,
});
if (status !== 200) { console.log(`✗ say ${status}: ${buf.toString().slice(0, 120)}`); process.exit(1); }
const j = JSON.parse(buf.toString());
const vf = j.meta?.verify_failed ?? 0;
if (vf > 0) { console.log(`✗ verify_failed=${vf}`); process.exit(1); }
const { buf: wavbuf } = await req("GET", j.url);
if (wavbuf.length < 20000) { console.log(`✗ tiny ${wavbuf.length}B`); process.exit(1); }
await writeFile(`${ROOT}/public/audio/longform/earnest-intro.wav`, wavbuf);
if (Array.isArray(j.words)) {
  await writeFile(`${ROOT}/public/audio/longform/earnest-intro.words.json`, JSON.stringify({ dur: j.seconds, words: j.words }, null, 0));
}
console.log(`✓ sim ${Number(j.meta?.sim).toFixed(3)} vf ${vf} ${Number(j.seconds).toFixed(1)}s ${(wavbuf.length / 1024).toFixed(0)}KB words:${j.words?.length ?? 0} pieces:${j.meta?.pieces}`);
