// Voice LIBRARY builder — a growing repository of expressive clips across Mel's moods.
// Sorted into one folder PER MOOD and aptly named (<mood>-<slug>.wav), with a running
// index.json catalogue. Idempotent: each run generates the next BATCH of un-generated
// lines and SKIPS anything already on disk, so the library grows run over run.
//
//   node scripts/gen-library.mjs            # generate the next BATCH (default 4) clips
//   BATCH=8 node scripts/gen-library.mjs    # bigger batch
//   node scripts/gen-library.mjs warm       # only fill in a given mood
//
// Repository lives OUTSIDE the site bundle, at <Iris>/voice-library/<mood>/. Studio =
// localhost:8080 (serve_headless). Uses node:http (no undici header timeout). Gates each
// clip on verify_failed==0; a failure is skipped (retried next run) and never written.

import { writeFile, readFile, mkdir, access } from "node:fs/promises";
import { dirname, join } from "node:path";
import http from "node:http";

const HOST = process.env.HOST || "localhost";
const PORT = Number(process.env.PORT || 8080);
const SEED = Number(process.env.SEED || 7);
const TRIES = Number(process.env.TRIES || 3);
const MIN_SIM = Number(process.env.MIN_SIM || 0.6);
const BATCH = Number(process.env.BATCH || 4);
// <Iris>/voice-library  (this script is at <Iris>/Mel/scripts/)
const LIB = new URL("../../voice-library", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

// site key -> backend persona name (only tenderSorrow differs)
const backendName = (k) => (k === "tenderSorrow" ? "tender-sorrow" : k);

// ── THE LINE BANK ────────────────────────────────────────────────────────────────
// Characterful, situational lines (the register Mel is written in), a spread per mood.
// { slug } drives the filename; grows over time — add more lines and re-run to extend.
const BANK = {
  warm: [
    ["missed-you", "Hey, you. I missed your face today."],
    ["sit-with-me", "Come here, sit with me a minute. No rush."],
    ["thinking-of-you", "Funny — I was just thinking about you."],
    ["glad-you-came", "There you are. I'm glad you came by."],
    ["tell-me", "So? Tell me about it. I want to hear all of it."],
    ["good-to-see-you", "Mmh, it's good to see you. Really, it is."],
  ],
  supportive: [
    ["right-here", "Whatever happens next, I'm right here with you."],
    ["you-did-that", "You did the hard thing. I watched you do it."],
    ["not-alone", "You're not carrying this by yourself, okay?"],
    ["proud", "I'm proud of you. I don't say it enough."],
    ["lean-on-me", "Go on, lean on me. That's what I'm here for."],
    ["you-got-this", "Hey. You've got this. And I've got you."],
  ],
  excited: [
    ["tell-me-everything", "Okay okay — you HAVE to tell me everything!"],
    ["cant-sit-still", "I can't sit still, this is so good!"],
    ["we-did-it", "We did it! We actually did it!"],
    ["no-way", "No way. No WAY. Say that again!"],
    ["grinning", "I'm grinning like an idiot and I don't even care."],
    ["lets-go", "Come on, come on, let's go — right now!"],
  ],
  soothing: [
    ["just-breathe", "Shh. Just breathe with me. In, and out."],
    ["ive-got-you", "It's alright. I've got you. I'm right here."],
    ["close-your-eyes", "Close your eyes. Nothing's on fire tonight."],
    ["rest-now", "Rest now. I'll keep the quiet for you."],
    ["slow-down", "Hey. Let's slow it all the way down."],
    ["youre-safe", "You're safe. You can let go of it now."],
  ],
  curious: [
    ["go-back", "Wait, go back — what happened right after that?"],
    ["part-you-skip", "Tell me the part you always skip over."],
    ["why-that", "Hm. And why do you think that is?"],
    ["and-then", "And then? Don't stop, I'm listening."],
    ["what-changed", "What changed your mind, in the end?"],
    ["i-wonder", "I wonder what that felt like, right in the moment."],
  ],
  playful: [
    ["now-you-show-up", "Oh, NOW you show up. Typical."],
    ["i-saw-that", "Mm-hm. I saw that little smile. Busted."],
    ["youre-trouble", "You're trouble, you know that? I like it."],
    ["i-called-it", "I called it. Weeks ago. You owe me."],
    ["nice-try", "Nice try. You can't fool me — I know you."],
    ["im-timing-you", "Five minutes, you said. I'm timing you."],
  ],
  earnest: [
    ["can-i-be-honest", "Can I be honest with you for a second?"],
    ["i-mean-it", "I mean every word of this, by the way."],
    ["you-matter", "You matter more than you let yourself believe."],
    ["the-truth", "I'd rather tell you the truth than the easy thing."],
    ["look-at-me", "Hey — look at me. I'm not just being nice."],
    ["worth-it", "It's worth it. You're worth it. I mean that."],
  ],
  tenderSorrow: [
    ["not-going-anywhere", "I'm not going anywhere. Take your time."],
    ["dont-have-to", "You don't have to be okay right now."],
    ["sit-in-it", "We can just sit in it together. That's allowed."],
    ["as-long-as", "I'll stay as long as you need me to."],
    ["no-words", "We don't need any words. I'm just here."],
    ["set-it-down", "I know it's heavy. Set it down a minute."],
  ],
};

// Round 2 — a fresh wave of lines per mood (unique slugs, so they live alongside round 1).
const BANK2 = {
  warm: [
    ["coffees-on", "Coffee's on. Come tell me how you slept."],
    ["you-again", "Oh, it's you again. Good. I was hoping."],
    ["stay-a-while", "Don't rush off. Stay a little while."],
    ["favorite-part", "You're my favorite part of the day, you know."],
    ["soft-landing", "Rough out there? Come in. Soft landing here."],
    ["hey-stranger", "Hey, stranger. Where have you been hiding?"],
  ],
  supportive: [
    ["one-step", "One step. That's all. I'll take it with you."],
    ["still-standing", "Look at you, still standing. That's something."],
    ["i-believe-you", "I believe you. And I believe in you."],
    ["rest-is-allowed", "You can rest. Resting isn't quitting."],
    ["ill-wait", "Take the time you need. I'll wait right here."],
    ["you-tried", "You tried. That counts more than you think."],
  ],
  excited: [
    ["guess-what", "Guess what, guess what — okay, I can't wait, I'll just tell you!"],
    ["best-news", "This is the best news I've heard all week!"],
    ["dancing", "I'm basically dancing over here, just so you know."],
    ["knew-it", "I KNEW it! Didn't I say? Didn't I say so?"],
    ["from-the-roof", "I could shout it from the roof, I'm so happy!"],
    ["right-now", "Drop everything. We're celebrating, right now."],
  ],
  soothing: [
    ["one-breath", "Just one breath at a time. That's all for now."],
    ["not-going-anywhere", "I'm here. I'm not going anywhere tonight."],
    ["let-it-be-quiet", "Let it be quiet for a minute. You've earned it."],
    ["soft-now", "Soft now. The world can wait till morning."],
    ["hand-in-mine", "Here, put your hand in mine, there you go."],
    ["nothing-to-fix", "Nothing to fix right now. Just be here."],
  ],
  curious: [
    ["whats-it-like", "What's it actually like, in your head right now?"],
    ["all-ears", "Mm. Tell me more. I'm all ears."],
    ["the-real-reason", "And the real reason? The one underneath?"],
    ["never-knew", "Wait, I never knew that about you. Go on."],
    ["how-come", "How come? I really want to understand it."],
    ["what-if", "Okay but — what if it had gone the other way?"],
  ],
  playful: [
    ["caught-you", "Caught you. Don't even try to deny it."],
    ["so-dramatic", "So dramatic. I love it. Continue."],
    ["whatever-you-say", "Mm-hm. Sure. Whatever you say, troublemaker."],
    ["admit-it", "You missed me. Admit it. Go on, say it."],
    ["always-you", "Of course it was you. It's always you."],
    ["that-face", "I can hear you making that face, you know."],
  ],
  earnest: [
    ["between-us", "Just between us — you're allowed to want more."],
    ["not-flattery", "This isn't flattery. It's just true."],
    ["the-real-you", "I see you. The real you. Not the brave face."],
    ["say-it-plain", "Let me say it plain: I'm on your side."],
    ["you-already-know", "I think you already know what's right here."],
    ["enough", "You are enough. Full stop. No conditions."],
  ],
  tenderSorrow: [
    ["cry-if", "Cry if you need to. I won't look away."],
    ["heavy-day", "Heavy day, huh. Come on. Sit with me."],
    ["however-long", "Still here. Always. However long it takes."],
    ["just-stay", "I'm not going to fix it. I'm just going to stay."],
    ["breathe-with", "Breathe with me. We'll get through the night."],
    ["it-matters", "It matters that it hurts. You matter."],
  ],
};

// ── node:http helpers (no undici header timeout) ──────────────────────────────────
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
async function waitFree() {
  for (let i = 0; i < 180; i++) {
    try { const { buf } = await req("GET", "/api/v1/health"); const h = JSON.parse(buf.toString());
      if (h.voice_ready && !h.busy) return true; process.stdout.write(h.busy ? "·" : "?"); }
    catch { process.stdout.write("x"); }
    await new Promise((r) => setTimeout(r, 5000));
  }
  return false;
}
const exists = (p) => access(p).then(() => true).catch(() => false);

async function genOne(mood, slug, text) {
  const persona = backendName(mood);
  const dest = join(LIB, mood, `${mood}-${slug}.wav`);
  const { status, buf } = await req("POST", "/api/v1/say",
    { text, persona, seed: SEED, tries: TRIES, verify: true, verify_retries: 3, min_sim: MIN_SIM, sim_reroll: 3 });
  if (status !== 200) throw new Error(`say ${status}`);
  const j = JSON.parse(buf.toString());
  if ((j.meta?.verify_failed ?? 0) > 0) throw new Error(`verify_failed=${j.meta.verify_failed}`);
  const { status: ws, buf: wav } = await req("GET", j.url);
  if (ws !== 200 || wav.length < 20000) throw new Error(`wav ${ws}/${wav.length}B`);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, wav);
  return { mood, slug, text, persona, file: `${mood}/${mood}-${slug}.wav`, dur: j.seconds, sim: j.meta?.sim };
}

async function main() {
  // merge all banks → one work-list per mood (unique slugs across rounds)
  const SOURCE = {};
  for (const b of [BANK, BANK2]) for (const [m, ls] of Object.entries(b)) SOURCE[m] = (SOURCE[m] || []).concat(ls);
  const onlyMood = process.argv.slice(2).find((a) => SOURCE[a]);
  // flatten into work items, skip any already on disk
  const items = [];
  for (const [mood, lines] of Object.entries(SOURCE)) {
    if (onlyMood && mood !== onlyMood) continue;
    for (const [slug, text] of lines) items.push({ mood, slug, text });
  }
  const todo = [];
  for (const it of items) if (!(await exists(join(LIB, it.mood, `${it.mood}-${it.slug}.wav`)))) todo.push(it);

  const done = items.length - todo.length;
  console.log(`Library ${LIB}`);
  console.log(`Bank: ${items.length} lines | on disk: ${done} | remaining: ${todo.length} | this batch: ${Math.min(BATCH, todo.length)}`);
  if (todo.length === 0) { console.log("LIBRARY COMPLETE — every banked line is generated. Add more lines to BANK to extend."); return; }

  // load + extend the catalogue
  const idxPath = join(LIB, "index.json");
  let index = [];
  try { index = JSON.parse(await readFile(idxPath, "utf8")); } catch { /* fresh */ }

  let made = 0;
  for (const it of todo.slice(0, BATCH)) {
    process.stdout.write(`• ${it.mood}/${it.mood}-${it.slug}.wav  free? `);
    if (!(await waitFree())) { console.log("✗ studio busy/down — stopping (resume next run)"); break; }
    process.stdout.write("gen ");
    try {
      const rec = await genOne(it.mood, it.slug, it.text);
      index = index.filter((r) => r.file !== rec.file).concat(rec);
      await writeFile(idxPath, JSON.stringify(index, null, 2));
      console.log(`✓ ${Number(rec.dur).toFixed(1)}s sim ${Number(rec.sim).toFixed(3)}`);
      made++;
    } catch (e) {
      console.log(`✗ ${String(e.message).slice(0, 50)} (retry next run)`);
      if (/ECONNREFUSED|ENOTFOUND/.test(e.message)) break;
    }
  }
  const totalNow = done + made;
  console.log(`\nBatch done: +${made}. Library now ${totalNow}/${items.length} lines across ${Object.keys(BANK).length} moods → ${LIB}`);
  if (todo.length - made > 0) console.log(`↻ ${todo.length - made} still to generate — run again to continue.`);
}
main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1); });
