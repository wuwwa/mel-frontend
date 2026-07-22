// Regenerate EVERY showcase clip the Mel site consumes — through the studio's
// verified headless pipeline — in ONE pass. Supersedes regen-verified.mjs (which
// only knew the original 14): the backend now serves all 8 personas with real
// references, so the site consumes 23 clips:
//
//   personas (8)  warm supportive excited soothing curious playful earnest tenderSorrow  — signature line each
//   range    (3)  excited/warm/tenderSorrow reading the ONE shared homepage "range" passage
//   longform (4)  warm soothing excited earnest — multi-sentence, server-stitched, word-timestamped
//   room     (3)  teasing(playful) tender(tender-sorrow) playful(playful)
//
// The clip list is the SOURCE OF TRUTH the site renders (lib/content.ts
// home.voice.{moods,sameLine,longform.takes,...} + smartInsights room lines) — kept
// in sync here so audio == displayed text exactly. The INTENT of each clip (what
// feeling/range it must prove) is in ../../docs/CLIP-BRIEF.md — read that before
// changing any line; match the AIM, not just the quote.
//
// HARD GATES (a clip that fails is NOT written — the old one stays on disk):
//   - HTTP 200 from /api/v1/say
//   - meta.verify_failed == 0   (each sentence ASR-transcribed; mismatches re-rolled)
//   - wav >= 20 KB              (truncation backstop)
//
// Longform takes save {dur,words} next to the wav (.words.json) for the Read-Along.
//
// Uses node:http (NOT global fetch/undici) for the /say call: a 4-sentence verified
// longform take can run >5 min and undici's ~5-min header timeout would silently
// kill the request mid-generation. node:http with setTimeout(0) waits it out.
//
//   node scripts/regen-all.mjs                 # all 23
//   node scripts/regen-all.mjs personas        # one family (personas|range|longform|room)
//   node scripts/regen-all.mjs warm soothing   # only clips whose persona/file matches a name
//
// Env: HOST (localhost) PORT (8080) SEED (7) TRIES (2) MIN_SIM (0.6)

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import http from "node:http";

const HOST = process.env.HOST || "localhost";
const PORT = Number(process.env.PORT || 8080);
const SEED = Number(process.env.SEED || 7);
const TRIES = Number(process.env.TRIES || 2);
const MIN_SIM = Number(process.env.MIN_SIM || 0.6);
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

// home.range.sentence — the homepage "same words, three feelings" proof (3-sentence,
// emotion-neutral by construction). NOTE: the SHIPPED range trio was generated in-process on
// the WSL side (csm-streaming/gen_range_trio.py) because the divergence lever is per-mood
// pause_ms (excited 90 / warm 150 / tender 480), which /api/v1/say does not expose — prefer
// that tool for regenerating range; this API path would flatten all three to 150ms pauses.
const rangeSentence =
  "That song came on again, the one from that whole summer. I turned it all the way up. I still know every single word.";
const RANGE_KEYS = ["excited", "warm", "tenderSorrow"];

// Each persona's signature line (lib/content.ts home.voice.moods[].line).
// Each persona's signature line (lib/content.ts home.voice.moods[].line) — the
// characterful, situational originals (the user prefers these over context-free rewrites).
const PERSONA_LINES = {
  warm: "Hey, you. I was just thinking about you, actually.",
  supportive: "Hey — rough one today, huh? Come here. You don't have to carry all of that by yourself.",
  excited: "No way, you actually did it! Tell me everything, I can't wait!",
  soothing: "Hey. It's late. Come here, just breathe. I've got you.",
  curious: "Wait, say that part again — the bit where you almost didn't go. I want to know what changed your mind.",
  playful: "You said you'd be five minutes. That was forty minutes ago. I counted, you know.",
  earnest: "Can I be straight with you? I don't think that's what's really bothering you. And I think you know it too.",
  tenderSorrow: "We don't have to talk. I'll just stay here a while. That's allowed, you know.",
};

// The single-orb greeting family (lib/content.ts home.voice.reach.greeting) — warm/June.
// `greeting` voices when you press her center / "she speaks first"; `center` is the softer
// center-repeat. The greeting is PURE PRESENCE (the printed whisper teaches the reach), so
// it no longer narrates the UI. Multi-sentence → server-stitched (arc + natural-pause
// seam). Written to public/audio/greeting/. (The old idle re-greet "still-here.wav" was
// cut — it was authored but never wired in MoodPlayer.)
const GREETING = [
  { file: "greeting.wav",   text: "Hey. I'm so glad you came. Wherever you land, I'll meet you." },
  { file: "center.wav",     text: "You don't have to reach for anything. I'm right here." },
];

// "The Long Way Around" memory beats — she NOTICES your path (lib/content.ts
// home.voice.reach.memory). The quiet/bright family lines are generated in EACH member
// of that family so whichever side you touch speaks it (no cross-attribution). Written
// to public/audio/memory/.
const QUIET_LINE = "You keep finding the quiet in me, don't you. That's alright. I'll stay down here with you as long as you like.";
const BRIGHT_LINE = "You keep reaching for the bright, loud part of me. I love that. Come on, then, let's stay up here a while.";
const WANDER_LINE = "You've been wandering all over me, haven't you. I like it. It's how you actually get to know someone.";
const MEMORY = [
  { file: "quiet-soothing.wav",     persona: "soothing",      text: QUIET_LINE },
  { file: "quiet-earnest.wav",      persona: "earnest",       text: QUIET_LINE },
  { file: "quiet-tenderSorrow.wav", persona: "tender-sorrow", text: QUIET_LINE },
  { file: "bright-excited.wav",     persona: "excited",       text: BRIGHT_LINE },
  { file: "bright-playful.wav",     persona: "playful",       text: BRIGHT_LINE },
  { file: "bright-curious.wav",     persona: "curious",       text: BRIGHT_LINE },
  { file: "wander.wav",             persona: "warm",          text: WANDER_LINE },
];

// site key -> backend persona name (only tenderSorrow differs)
const BACKEND = { tenderSorrow: "tender-sorrow" };
const backendName = (key) => BACKEND[key] || key;

const PERSONA_KEYS = Object.keys(PERSONA_LINES);

// longform transcripts (lib/content.ts home.voice.longform.takes[].transcript)
const LONGFORM = {
  warm: "Hey. I'm really glad you're here, actually. I was just sitting with my thoughts, and you crossed my mind, like you do. Tell me about your day. I want the whole thing, the good and the messy parts.",
  soothing: "Hey. You don't have to say anything. Just settle in for a minute. It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out.",
  excited: "Okay okay okay, you are NOT going to believe what just happened. I got the call. I actually got it. They want me to start in two weeks! I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!",
  earnest: "I'm going to be honest with you, because you matter too much for me to just nod along. I don't think you're giving yourself enough credit here. I have watched you do the hard thing, more than once. So when you call it luck, I'm not going to agree with you.",
};

// room lines (lib/content.ts smartInsights.steps[].body) + the persona each is voiced in
// (manifest room_note 2026-06-21: teasing->playful, tender->tender-sorrow, playful->playful).
const ROOM = [
  { file: "teasing.wav", persona: "playful", text: "Okay, I need you to know I called this. I called it weeks ago, and you said I was being dramatic." },
  { file: "tender.wav", persona: "tender-sorrow", text: "I missed you. The apartment gets too quiet when you're not around." },
  { file: "playful.wav", persona: "playful", text: "Picture it: power's out, candles everywhere, and neither of us can find the bottle opener. Best night ever." },
];

// Build the full 23-clip manifest.
const CLIPS = [
  ...PERSONA_KEYS.map((k) => ({ family: "personas", file: `${k}.wav`, persona: backendName(k), text: PERSONA_LINES[k] })),
  ...GREETING.map((g) => ({ family: "greeting", file: g.file, persona: "warm", text: g.text })),
  ...MEMORY.map((m) => ({ family: "memory", file: m.file, persona: m.persona, text: m.text })),
  ...RANGE_KEYS.map((k) => ({ family: "range", file: `${k}.wav`, persona: backendName(k), text: rangeSentence })),
  ...Object.entries(LONGFORM).map(([k, text]) => ({ family: "longform", file: `${k}-intro.wav`, persona: backendName(k), text, longform: true })),
  ...ROOM.map((r) => ({ family: "room", ...r })),
];

// ---- node:http JSON/binary helpers (no undici header timeout) -------------------
function req(method, path, bodyObj) {
  return new Promise((resolve, reject) => {
    const data = bodyObj ? Buffer.from(JSON.stringify(bodyObj)) : null;
    const r = http.request(
      { host: HOST, port: PORT, path, method,
        headers: data ? { "Content-Type": "application/json", "Content-Length": data.length } : {} },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, buf: Buffer.concat(chunks) }));
      },
    );
    r.on("error", reject);
    r.setTimeout(0); // generation can take many minutes; never time out client-side
    if (data) r.write(data);
    r.end();
  });
}

// Be a good GPU citizen: wait if the server is mid-generation rather than contend.
async function waitFree() {
  for (let i = 0; i < 180; i++) {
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

async function genOne(clip) {
  const body = {
    text: clip.text, persona: clip.persona, seed: SEED, tries: TRIES,
    verify: true, verify_retries: 3, min_sim: MIN_SIM, sim_reroll: 3,
    consistency: true, timestamps: !!clip.longform,
  };
  const { status, buf } = await req("POST", "/api/v1/say", body);
  if (status !== 200) throw new Error(`say ${status}: ${buf.toString().slice(0, 80)}`);
  const j = JSON.parse(buf.toString());
  const vf = j.meta?.verify_failed ?? 0;
  if (vf > 0) throw new Error(`verify_failed=${vf} (suspect — NOT saving)`);
  const { status: ws, buf: wav } = await req("GET", j.url);
  if (ws !== 200) throw new Error(`wavfile ${ws}`);
  if (wav.length < 20000) throw new Error(`tiny wav ${wav.length}B`);
  const dest = join(ROOT, "public", "audio", clip.family, clip.file);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, wav);
  if (clip.longform && Array.isArray(j.words)) {
    await writeFile(dest.replace(/\.wav$/, ".words.json"),
      JSON.stringify({ dur: j.seconds, words: j.words }, null, 0));
  }
  return { sim: j.meta?.sim, simMean: j.meta?.sim_mean, vf, seconds: j.seconds, pieces: j.meta?.pieces, bytes: wav.length, nwords: j.words?.length };
}

async function main() {
  // Filter: optional family name, or any free-word match against persona/file.
  const args = process.argv.slice(2);
  const family = args.find((a) => ["personas", "greeting", "memory", "range", "longform", "room"].includes(a));
  const words = args.filter((a) => a !== family);
  let list = CLIPS;
  if (family) list = list.filter((c) => c.family === family);
  if (words.length) list = list.filter((c) => words.some((w) => c.persona.includes(w) || c.file.includes(w)));

  // short clips first; longform (~minutes each) last so brief windows still pay off
  const order = { personas: 0, greeting: 1, memory: 2, range: 3, room: 4, longform: 5 };
  list = [...list].sort((a, b) => (order[a.family] ?? 9) - (order[b.family] ?? 9));

  console.log(`Studio ${HOST}:${PORT} | seed ${SEED} tries ${TRIES} | verify gate ON | ${list.length} clips`);
  const results = [];
  for (const clip of list) {
    process.stdout.write(`• ${clip.family}/${clip.file} [${clip.persona}] free? `);
    if (!(await waitFree())) { console.log("✗ server busy/down — stopping"); results.push({ clip: `${clip.family}/${clip.file}`, ok: false }); break; }
    process.stdout.write("gen ");
    try {
      const o = await genOne(clip);
      console.log(`✓ sim ${Number(o.sim).toFixed(3)}${o.simMean ? "/" + Number(o.simMean).toFixed(3) : ""} vf ${o.vf} ${Number(o.seconds).toFixed(1)}s ${(o.bytes / 1024).toFixed(0)}KB${o.nwords ? ` words:${o.nwords}` : ""}`);
      results.push({ clip: `${clip.family}/${clip.file}`, ok: true, sim: o.sim });
    } catch (e) {
      console.log(`✗ ${String(e.message).slice(0, 60)}`);
      results.push({ clip: `${clip.family}/${clip.file}`, ok: false, err: e.message });
      if (/ECONNREFUSED|ENOTFOUND|getaddrinfo/.test(e.message)) { console.error("Studio unreachable — stopping; re-run to resume."); break; }
    }
  }
  const ok = results.filter((r) => r.ok).length;
  console.log(`\nDone: ${ok}/${list.length} verified-clean.`);
  const bad = results.filter((r) => !r.ok);
  if (bad.length) { console.log(`↻ not done: ${bad.map((r) => r.clip).join(", ")}`); process.exitCode = 1; }
}
main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
