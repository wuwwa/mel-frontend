// Diagnose WHICH sentence of the soothing longform keeps failing the verify gate.
// Generates each sentence alone (soothing persona, verify:true, timestamps:true so we
// see what ASR actually heard) and prints intended vs sim/verify_failed. The offender
// is the sentence the model can't render or ASR can't match — then we can fix the TEXT
// (rephrase the un-transcribable fragment) rather than re-roll seeds forever.
//
//   node scripts/diagnose-soothing.mjs

import http from "node:http";
const HOST = "localhost", PORT = 8080;

const TRANSCRIPT = "Hey. You don't have to say anything. Just settle in for a minute. It's late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out.";
// split into sentences (keep terminal punctuation)
const SENTENCES = TRANSCRIPT.match(/[^.!?]+[.!?]+/g).map((s) => s.trim());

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

console.log(`Diagnosing ${SENTENCES.length} soothing sentences (verify on):\n`);
for (let i = 0; i < SENTENCES.length; i++) {
  const text = SENTENCES[i];
  process.stdout.write(`[${i + 1}/${SENTENCES.length}] "${text}" … `);
  try {
    const { status, buf } = await req("POST", "/api/v1/say", {
      text, persona: "soothing", seed: 7, tries: 2, verify: true, verify_retries: 3,
      min_sim: 0.6, sim_reroll: 3, timestamps: true,
    });
    if (status !== 200) { console.log(`HTTP ${status}`); continue; }
    const j = JSON.parse(buf.toString());
    const vf = j.meta?.verify_failed ?? 0;
    const heard = (j.words || []).map((w) => w.word).join(" ");
    console.log(`vf=${vf} sim=${Number(j.meta?.sim).toFixed(3)} ${j.seconds?.toFixed?.(1)}s  ASR:"${heard}"${vf > 0 ? "  ⟵ OFFENDER" : ""}`);
  } catch (e) { console.log(`ERR ${e.message}`); }
}
console.log("\nDone. The OFFENDER line(s) above are why the full take fails verify.");
