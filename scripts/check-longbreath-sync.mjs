// check-longbreath-sync.mjs — PROVE the "The long breath" read-along is frame-exact, OFFLINE.
// ---------------------------------------------------------------------------------------------
// Generalizes scripts/check-longform-sync.mjs from a count-only gate into a full, deterministic
// proof that each breath take's per-word reading-light lands on the spoken word to the frame.
//
//   node scripts/check-longbreath-sync.mjs                 # all 8 breath takes
//   node scripts/check-longbreath-sync.mjs warm earnest    # a subset
//   node scripts/check-longbreath-sync.mjs --no-content    # ignore lib/content.ts; reconstruct
//                                                          #   display from the .words.json tokens
//
// WHAT IT PROVES (per take, entirely offline — the studio is unreachable, curl is blocked):
//   1. COUNT    — words[].length === display-word count. This is THE load-bearing invariant: the
//                 player pairs studio word[i] with display word[i] POSITIONALLY, so any count skew
//                 drifts the light. (Only checkable when an independent display source exists.)
//   2. SEQUENCE — the baked tokens actually SPELL the display line (content tokens, in order). The
//                 tautological ONSET replay can't see this; a stray dash can rebalance the raw count
//                 while a word is dropped/hallucinated. Catches raw-ASR drops/phantoms/wrong words.
//   3. DUR      — wordsDur === the SHIPPED <key>-intro.wav duration (dataSamples/sr). The player
//                 feeds p = audio.currentTime / audio.duration and reads it back as t = start/wordsDur,
//                 so if wordsDur != the wav's real duration the whole timeline is scaled wrong.
//   4. RANGE    — words[] monotonic non-decreasing starts, start<=end, all inside [0, wordsDur].
//   5. MARKS    — timeMarks (rebuilt with the player's EXACT code) cover 0->1 and never invert.
//   6. ONSET    — the heart: for every display word i, replay the REAL timeToText(start/wordsDur)
//                 and paint-frontier math and assert the light sits on word i (posErr ~ 0, litCount
//                 frontier === i) at the instant it is spoken (timeErr ~ 0). Tautological BY
//                 CONSTRUCTION for clean data — which is the point: it surfaces the ways it silently
//                 breaks (monotonic-clamp collisions, off-by-one wordSpans, wordsDur skew).
//
// It prints a per-take PASS/FAIL table, a human spot-check protocol (which words to watch at which
// seconds), and — for every take that PASSES — a paste-ready content.ts take block.
//
// The math replicas below are copied VERBATIM (behaviour-for-behaviour) from
// components/home/LongformPlayer.tsx: wordSpans (132-141), timeMarks (199-212), timeToText
// (214-225), paint frontier (229-256). Keep them in lockstep if the component changes.

import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const P = (...s) => join(ROOT, ...s);

// The 8 breath takes, cool -> warm (the picker order in lib/content.ts). Meta is STABLE (from the
// page spec) and independent of the monologue copy, so the emitted snippets are correct even
// before content.ts carries the page.
const KEYS = ["curious", "soothing", "tenderSorrow", "earnest", "supportive", "warm", "playful", "excited"];
const META = {
  curious:      { label: "Curious",    accent: "#4fb6c4" },
  soothing:     { label: "Soothing",   accent: "#7aa7e8" },
  tenderSorrow: { label: "With you",   accent: "#6b7a99" },
  earnest:      { label: "Earnest",    accent: "#8f7ae0" },
  supportive:   { label: "Supportive", accent: "#6cc04a" },
  warm:         { label: "Warm",       accent: "#e8a23c" },
  playful:      { label: "Playful",    accent: "#e07ab0" },
  excited:      { label: "Excited",    accent: "#ff7a59" },
};

// Optional escape hatch: paste the 8 breath transcripts here (key -> exact display text) to enable
// the COUNT check BEFORE the page is pasted into lib/content.ts. Leave empty to read them from
// content.ts (preferred — that is the real ship surface); if neither exists the harness falls back
// to reconstructing the display from the .words.json tokens and disables the count check (loudly).
const DISPLAY_OVERRIDE = {
  // curious: "Wait, start over — ...",
};

// ── thresholds ────────────────────────────────────────────────────────────────────────────────
const EPS_X    = 1e-4;   // onset position error (text-fraction) allowed for a NORMAL word (~0 real)
const EPS_DUR  = 0.03;   // |wordsDur - wav duration| that still passes (30 ms ~ 1.5 whisper frames)
const COLLIDE  = 1e-6;   // two word starts this close count as a co-onset (light together), not drift
const GAP_WARN = 1.5;    // inter-word silence (s) worth eyeballing in the spot-check
const COVER_EPS = 1e-6;  // timeMarks must start (0,0) and end (1,1) within this

// ── tiny console helpers ────────────────────────────────────────────────────────────────────────
const c = { g: (s) => `\x1b[32m${s}\x1b[0m`, r: (s) => `\x1b[31m${s}\x1b[0m`, y: (s) => `\x1b[33m${s}\x1b[0m`, d: (s) => `\x1b[2m${s}\x1b[0m`, b: (s) => `\x1b[1m${s}\x1b[0m` };
const ms = (s) => `${(s * 1000).toFixed(1)}ms`;
const pad = (s, n) => String(s).padEnd(n);
const padL = (s, n) => String(s).padStart(n);

// ── WAV: read sample rate + true duration (dataSamples/sr) — what the browser reports for PCM ────
function wavInfo(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF") throw new Error("not RIFF");
  let p = 12, sr = 0, bits = 0, ch = 0, dataLen = 0, seenData = false;
  while (p + 8 <= buf.length) {
    const id = buf.toString("ascii", p, p + 4), sz = buf.readUInt32LE(p + 4);
    if (id === "fmt ") { ch = buf.readUInt16LE(p + 10); sr = buf.readUInt32LE(p + 12); bits = buf.readUInt16LE(p + 22); }
    else if (id === "data") { dataLen = Math.min(sz, buf.length - (p + 8)); seenData = true; }
    p += 8 + sz + (sz & 1);
  }
  if (!sr || !seenData) throw new Error("missing fmt/data");
  const bytesPerFrame = (bits / 8) * ch || 2;
  const frames = Math.floor(dataLen / bytesPerFrame);
  return { sr, bits, ch, frames, dur: frames / sr };
}

// ── PLAYER MATH REPLICAS (verbatim from LongformPlayer.tsx) ──────────────────────────────────────
// wordSpans: each display word's [start,end] on a 0..1 line, weighted by (length + 1 for the space).
function wordSpansOf(words) {
  const lens = words.map((w) => w.length + 1);
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  return words.map((_, i) => {
    const start = acc / total;
    acc += lens[i];
    return { start, end: acc / total };
  });
}
// timeMarks: {t,x} anchor at every real word boundary, prepended (0,0) / appended (1,1), t clamped
// monotonic. Returns null exactly when the player would fall back to take.marks.
function timeMarksOf(w, dur, spans) {
  if (!w || !w.length || !dur) return null;
  const n = Math.min(w.length, spans.length);
  const pts = [{ t: 0, x: 0 }];
  for (let i = 0; i < n; i++) {
    const t = Math.max(0, Math.min(1, w[i].start / dur));
    pts.push({ t, x: spans[i].start });
  }
  pts.push({ t: 1, x: 1 });
  for (let i = 1; i < pts.length; i++) if (pts[i].t < pts[i - 1].t) pts[i].t = pts[i - 1].t;
  return pts;
}
// timeToText: piecewise-linear progress(0..1) -> text-fraction(0..1) over the marks.
function timeToText(p, m) {
  if (!m || m.length < 2) return p;
  if (p <= m[0].t) return m[0].x;
  for (let i = 1; i < m.length; i++) {
    if (p <= m[i].t) {
      const f = (p - m[i - 1].t) / Math.max(1e-4, m[i].t - m[i - 1].t);
      return m[i - 1].x + f * (m[i].x - m[i - 1].x);
    }
  }
  return 1;
}
// paint frontier: word i is "lit" once x passes its span start (d>0). The number of lit words at a
// given x is the count of spans strictly below x — the frontier index the light has reached.
const litCount = (x, spans) => spans.reduce((n, s) => (s.start < x ? n + 1 : n), 0);

// ── content.ts parsing (string/comment aware) ────────────────────────────────────────────────────
function matchBracket(src, openIdx, open, close) {
  let depth = 0, inStr = false, q = "", esc = false, line = false, block = false;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i], nx = src[i + 1];
    if (line) { if (ch === "\n") line = false; continue; }
    if (block) { if (ch === "*" && nx === "/") { block = false; i++; } continue; }
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === q) inStr = false; continue; }
    if (ch === "/" && nx === "/") { line = true; i++; continue; }
    if (ch === "/" && nx === "*") { block = true; i++; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { inStr = true; q = ch; continue; }
    if (ch === open) depth++;
    else if (ch === close) { depth--; if (depth === 0) return i; }
  }
  return -1;
}
function splitObjects(body) {
  const objs = [];
  let depth = 0, start = -1, inStr = false, q = "", esc = false, line = false, block = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i], nx = body[i + 1];
    if (line) { if (ch === "\n") line = false; continue; }
    if (block) { if (ch === "*" && nx === "/") { block = false; i++; } continue; }
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === q) inStr = false; continue; }
    if (ch === "/" && nx === "/") { line = true; i++; continue; }
    if (ch === "/" && nx === "*") { block = true; i++; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { inStr = true; q = ch; continue; }
    if (ch === "{") { if (depth === 0) start = i; depth++; }
    else if (ch === "}") { depth--; if (depth === 0 && start >= 0) { objs.push(body.slice(start, i + 1)); start = -1; } }
  }
  return objs;
}
function unquote(q) {
  if (!q) return undefined;
  if (q[0] === '"') { try { return JSON.parse(q); } catch { /* fall through */ } }
  return q.slice(1, -1).replace(/\\(['"\\ntr])/g, (_, x) => (x === "n" ? "\n" : x === "t" ? "\t" : x === "r" ? "\r" : x));
}
const grabStr = (obj, field) => {
  const m = obj.match(new RegExp(`\\b${field}\\s*:\\s*("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*')`));
  return m ? unquote(m[1]) : undefined;
};
const grabNum = (obj, field) => {
  const m = obj.match(new RegExp(`\\b${field}\\s*:\\s*([-\\d.eE+]+)`));
  return m ? parseFloat(m[1]) : undefined;
};
function grabArray(obj, field) {
  const m = obj.match(new RegExp(`\\b${field}\\s*:\\s*\\[`));
  if (!m) return undefined;
  const open = obj.indexOf("[", m.index);
  const close = matchBracket(obj, open, "[", "]");
  return close < 0 ? undefined : obj.slice(open, close + 1);
}
function grabWords(obj) {
  const arr = grabArray(obj, "words");
  if (!arr) return undefined;
  const re = /\{\s*word\s*:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*,\s*start\s*:\s*([-\d.eE+]+)\s*,\s*end\s*:\s*([-\d.eE+]+)\s*\}/g;
  const out = [];
  let g;
  while ((g = re.exec(arr))) out.push({ word: unquote(g[1]), start: parseFloat(g[2]), end: parseFloat(g[3]) });
  return out.length ? out : undefined;
}
function grabMarks(obj) {
  const arr = grabArray(obj, "marks");
  if (!arr) return undefined;
  const re = /\{\s*t\s*:\s*([-\d.eE+]+)\s*,\s*x\s*:\s*([-\d.eE+]+)\s*\}/g;
  const out = [];
  let g;
  while ((g = re.exec(arr))) out.push({ t: parseFloat(g[1]), x: parseFloat(g[2]) });
  return out.length ? out : undefined;
}
async function readContentBreath() {
  // LONGBREATH_CONTENT lets you point at a staging copy of content.ts (also used by the tests);
  // defaults to the repo's lib/content.ts — the real ship surface.
  const path = process.env.LONGBREATH_CONTENT || P("lib", "content.ts");
  if (!existsSync(path)) return { present: false, takes: new Map() };
  const src = await readFile(path, "utf8");
  const bi = src.search(/\bkey\s*:\s*["']longbreath["']/);
  if (bi < 0) return { present: true, breath: false, takes: new Map() };
  const ti = src.indexOf("takes", bi);
  const ob = ti < 0 ? -1 : src.indexOf("[", ti);
  const cb = ob < 0 ? -1 : matchBracket(src, ob, "[", "]");
  const takes = new Map();
  if (cb > 0) {
    for (const o of splitObjects(src.slice(ob + 1, cb))) {
      const key = grabStr(o, "key");
      if (!key) continue;
      takes.set(key, { transcript: grabStr(o, "transcript"), srcPath: grabStr(o, "src"), wordsDur: grabNum(o, "wordsDur"), words: grabWords(o), marks: grabMarks(o) });
    }
  }
  return { present: true, breath: takes.size > 0, takes };
}

// ── token norm (REPORT-ONLY: locate where display and studio tokens diverge; NOT the aligner) ─────
const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
function norm(tok) {
  let s = (tok || "").normalize("NFKC").toLowerCase()
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/…/g, "").replace(/[—–−-]/g, "")
    .replace(/[^a-z0-9']/g, "").replace(/^'+|'+$/g, "");
  if (/^\d+$/.test(s) && +s <= 20) s = NUM[+s];
  return s; // "" === ELIDABLE (a standalone —, …, or punctuation-only display token)
}
function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const sim = (a, b) => { const L = Math.max(a.length, b.length); return L ? 1 - lev(a, b) / L : 1; };

// ── verify one take ──────────────────────────────────────────────────────────────────────────────
async function verify(key) {
  const meta = META[key] || { label: key, accent: "#ffffff" };
  const r = { key, meta, status: "MISSING", checks: [], notes: [], fails: [], warns: [], onsets: [] };

  // display source: OVERRIDE > content.ts breath take > reconstruction from .words.json tokens
  const cta = CONTENT.takes.get(key);
  let display = null, displaySrc = "";
  if (DISPLAY_OVERRIDE[key]) { display = DISPLAY_OVERRIDE[key]; displaySrc = "DISPLAY_OVERRIDE"; }
  else if (cta?.transcript) { display = cta.transcript; displaySrc = "content.ts"; }

  // word-time source: content.ts inline words (the ship surface, post-paste) > .words.json sidecar
  let words = null, wordsDur = null, wordsSrc = "";
  if (cta?.words && cta.words.length && cta.wordsDur) { words = cta.words; wordsDur = cta.wordsDur; wordsSrc = "content.ts inline"; }
  else {
    const wp = P("public", "audio", "longform", `${key}-intro.words.json`);
    if (existsSync(wp)) {
      try { const j = JSON.parse(await readFile(wp, "utf8")); if (j.words?.length) { words = j.words; wordsDur = j.dur; wordsSrc = `${key}-intro.words.json`; } }
      catch { r.notes.push(`could not parse ${key}-intro.words.json`); }
    }
  }

  // wav (shipped) — the ground truth for duration
  let wav = null;
  const wavp = P("public", "audio", "longform", `${key}-intro.wav`);
  if (existsSync(wavp)) { try { wav = wavInfo(await readFile(wavp)); } catch (e) { r.notes.push(`wav: ${e.message}`); } }
  r.wav = wav;
  r.displaySrc = displaySrc; r.wordsSrc = wordsSrc;

  // PENDING: a provisional take (marks only, no baked words) — expected until the studio run.
  if (!words) {
    if (cta?.marks?.length || (cta && !cta.words)) {
      r.status = "PENDING";
      const mk = cta?.marks;
      if (mk && mk.length >= 2) {
        const okEnds = Math.abs(mk[0].t) < COVER_EPS && Math.abs(mk[0].x) < COVER_EPS && Math.abs(mk[mk.length - 1].t - 1) < COVER_EPS && Math.abs(mk[mk.length - 1].x - 1) < COVER_EPS;
        let mono = true;
        for (let i = 1; i < mk.length; i++) if (mk[i].t < mk[i - 1].t - 1e-9 || mk[i].x < mk[i - 1].x - 1e-9) mono = false;
        if (!okEnds) r.warns.push("provisional marks do not span (0,0)->(1,1)");
        if (!mono) r.fails.push("provisional marks are non-monotonic");
        r.notes.push(`provisional marks: ${mk.length} anchors${okEnds && mono ? " (well-formed)" : ""}`);
      } else {
        r.notes.push("no baked words[] and no usable marks");
      }
      r.notes.push("frame-exact proof N/A until align-longform.py + bake-longbreath.mjs write co-measured words[]");
    } else {
      r.status = "MISSING";
      r.notes.push("no content.ts take, no words.json, no marks");
    }
    if (r.fails.length) r.status = "FAIL";
    return r;
  }

  // reconstruct a display if none is independent (disables COUNT check, but ONSET still proves the
  // sidecar's internal frame-exactness).
  if (!display) { display = words.map((w) => w.word).join(" "); displaySrc = "reconstructed from words[]"; r.displaySrc = displaySrc; }
  const disp = display.split(/\s+/).filter(Boolean);
  const spans = wordSpansOf(disp);
  const D = disp.length, W = words.length;
  r.D = D; r.W = W; r.wordsDur = wordsDur;

  const dN = disp.map(norm), wN = words.map((w) => norm(w.word));
  const independent = displaySrc !== "reconstructed from words[]";

  // 1. COUNT — the load-bearing invariant. The player pairs studio word[i] with display span[i]
  //    POSITIONALLY over the RAW split (silent —/… tokens included), so any raw-length skew shifts
  //    every downstream word. (Only meaningful against an independent display.)
  if (!independent) {
    r.warns.push("COUNT/SEQUENCE SKIPPED — no independent display (add DISPLAY_OVERRIDE or paste the breath page)");
  } else if (W !== D) {
    let at = -1;
    for (let i = 0; i < Math.min(W, D); i++) if (wN[i] !== dN[i]) { at = i; break; }
    r.fails.push(`COUNT ${W} words[] vs ${D} display` + (at >= 0 ? ` — first divergence @${at}: "${words[at].word}" vs "${disp[at]}"` : ` — ${W > D ? "extra trailing" : "missing trailing"} token (e.g. "${(W > D ? words[D]?.word : disp[W]) ?? "?"}")`) + " — run bake-longbreath.mjs to align");
  } else {
    r.checks.push(`COUNT ${W} = ${D}`);
  }

  // 2. SEQUENCE — the semantic cross-check the tautological ONSET replay CANNOT make: do the baked
  //    tokens actually spell the display line? Compare CONTENT tokens (silent —/… dropped) in order.
  //    Catches raw-ASR drops/phantoms/substitutions even when a stray dash rebalances the raw count.
  const dC = dN.filter((x) => x), wC = wN.filter((x) => x);
  if (independent) {
    if (dC.length !== wC.length) {
      let k = 0; while (k < Math.min(dC.length, wC.length) && dC[k] === wC[k]) k++;
      r.fails.push(`SEQUENCE ${wC.length} baked content tokens vs ${dC.length} display — diverge near "${dC[k] ?? "∅"}" vs "${wC[k] ?? "∅"}"; words[] are raw ASR, not aligned to the display — run bake-longbreath.mjs`);
    } else {
      const subs = [];
      for (let k = 0; k < dC.length; k++) if (dC[k] !== wC[k]) subs.push({ d: dC[k], w: wC[k], s: sim(dC[k], wC[k]) });
      const hard = subs.filter((x) => x.s < 0.6);
      if (hard.length) r.fails.push(`SEQUENCE ${hard.length} token(s) are the WRONG word (sim<0.6): ${hard.slice(0, 5).map((x) => `"${x.d}"≠"${x.w}"`).join(", ")}`);
      else if (subs.length) { r.checks.push(`SEQUENCE ${dC.length} content tokens align`); r.warns.push(`${subs.length} near-miss token(s) (sim≥0.6, likely fine): ${subs.slice(0, 5).map((x) => `"${x.d}"~"${x.w}"`).join(", ")}`); }
      else r.checks.push(`SEQUENCE ${dC.length} content tokens align exactly`);
    }
  }

  // report DIRECT (real faster-whisper onset) vs INTERPOLATED (silent —/… — onset glides the pause)
  const interpIdx = dN.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);
  r.interp = interpIdx.length; r.direct = D - r.interp;
  if (r.interp) r.notes.push(`${r.interp} interpolated silent token(s) at display #${interpIdx.join(", ")} (—/… — onset interpolated across the pause, perceptually free)`);

  // 3. DUR -----------------------------------------------------------------------------------------
  if (wav) {
    const dd = Math.abs(wordsDur - wav.dur);
    r.durDelta = wordsDur - wav.dur;
    if (dd > EPS_DUR) r.fails.push(`DUR wordsDur ${wordsDur.toFixed(3)}s vs wav ${wav.dur.toFixed(3)}s — off by ${ms(dd)} (the light drifts ~${ms(dd)} by the end); the words[] were measured over a DIFFERENT render than the shipped wav — regenerate co-measured`);
    else if (dd > 1.5 / wav.sr) { r.checks.push(`DUR within ${ms(dd)}`); r.warns.push(`wordsDur not sample-exact — emit ${wav.dur} (dataSamples/sr) so it === audio.duration to the sample`); }
    else r.checks.push(`DUR sample-exact (${ms(dd)})`);
  } else {
    r.warns.push("DUR unprovable — shipped wav missing");
  }

  // 3. RANGE ---------------------------------------------------------------------------------------
  let rangeOk = true;
  if (words[0].start < -1e-9) { rangeOk = false; r.fails.push(`RANGE first start ${words[0].start} < 0`); }
  for (let i = 0; i < W; i++) {
    if (words[i].end < words[i].start - 1e-9) { rangeOk = false; r.fails.push(`RANGE word ${i} end<start`); break; }
    if (words[i].start > wordsDur + 1e-6) { rangeOk = false; r.fails.push(`RANGE word ${i} start ${words[i].start} > wordsDur ${wordsDur}`); break; }
  }
  if (rangeOk) r.checks.push("RANGE ok");

  // 4. MARKS ---------------------------------------------------------------------------------------
  const marks = timeMarksOf(words, wordsDur, spans);
  if (!marks) { r.fails.push("MARKS timeMarks null (missing words/wordsDur) — player would fall back to take.marks"); return finalize(r); }
  const first = marks[0], last = marks[marks.length - 1];
  const cover = Math.abs(first.t) < COVER_EPS && Math.abs(first.x) < COVER_EPS && Math.abs(last.t - 1) < COVER_EPS && Math.abs(last.x - 1) < COVER_EPS;
  if (!cover) r.fails.push("MARKS do not cover (0,0)->(1,1)");
  let maxJump = 0, jumpAt = -1;
  for (let i = 1; i < marks.length; i++) {
    if (marks[i].t < marks[i - 1].t - 1e-9) r.fails.push(`MARKS t inverts at anchor ${i}`);
    const dx = marks[i].x - marks[i - 1].x;
    if (dx > maxJump) { maxJump = dx; jumpAt = i; }
  }
  const avgW = 1 / Math.max(1, D);
  if (independent && maxJump > Math.max(0.14, 5 * avgW)) r.warns.push(`MARKS large x-jump ${(maxJump * 100).toFixed(1)}% of line at anchor ${jumpAt} — a display span with no word anchor (likely a count skew)`);
  if (cover) r.checks.push("MARKS cover 0->1");

  // 5. ONSET — replay the exact player pipeline for every display word --------------------------
  let maxPos = 0, maxTime = 0, coOnset = 0, nonMono = 0, badWord = -1;
  const nAnchored = Math.min(W, D);
  for (let i = 0; i < nAnchored; i++) {
    const p = Math.max(0, Math.min(1, words[i].start / wordsDur)); // == marks[i+1].t
    const x = timeToText(p, marks);
    const posErr = Math.abs(x - spans[i].start);
    const tLight = p * (wav ? wav.dur : wordsDur);               // audio time the light reaches word i
    const timeErr = Math.abs(tLight - words[i].start);
    if (timeErr > maxTime) maxTime = timeErr;
    const collidesPrev = i > 0 && Math.abs(words[i].start - words[i - 1].start) <= COLLIDE;
    const decreasesPrev = i > 0 && words[i].start < words[i - 1].start - COLLIDE;
    if (decreasesPrev) { nonMono++; r.warns.push(`word ${i} "${disp[i] ?? words[i].word}" start ${words[i].start}s < prev ${words[i - 1].start}s — clamped, lights a touch early`); }
    else if (collidesPrev) { coOnset++; }
    else {
      // NORMAL word: the light FRONTIER must be exactly word i at its onset (litCount===i) AND land
      // on word i's span to EPS_X, or the data->light mapping is broken (off-by-one / clamp / skew).
      if (posErr > maxPos) maxPos = posErr;
      const lit = litCount(x, spans);
      if ((posErr > EPS_X || lit !== i) && badWord < 0) { badWord = i; r.fails.push(`ONSET frontier @${i} "${disp[i] ?? words[i].word}": light x=${x.toFixed(4)} lit ${lit} of ${D} words, span start ${spans[i].start.toFixed(4)} (Δ ${(posErr * 100).toFixed(2)}% of line)`); }
    }
    r.onsets.push({ i, word: disp[i] ?? words[i].word, start: words[i].start, dur: words[i].end - words[i].start, timeErr, coOnset: collidesPrev });
  }
  r.maxPos = maxPos; r.maxTime = maxTime; r.coOnset = coOnset; r.nonMono = nonMono;
  if (badWord < 0) r.checks.push(`ONSET all ${nAnchored} words land (max Δpos ${(maxPos * 100).toFixed(3)}% of line, max Δtime ${ms(maxTime)})`);
  if (coOnset) r.notes.push(`${coOnset} co-onset word(s) light together with a neighbour (same studio onset — perceptually free)`);

  // long silences (report for the spot-check; not a fault)
  r.gaps = [];
  for (let i = 1; i < W; i++) { const g = words[i].start - words[i - 1].end; if (g > GAP_WARN) r.gaps.push({ i, word: disp[i] ?? words[i].word, at: words[i].start, gap: g }); }

  return finalize(r);
}
function finalize(r) {
  r.status = r.fails.length ? "FAIL" : "PASS";
  return r;
}

// ── reporting ────────────────────────────────────────────────────────────────────────────────────
function pasteBlock(r) {
  const wd = r.wav ? r.wav.dur : r.wordsDur;               // sample-exact wordsDur (=== audio.duration)
  const durLbl = `~${Math.round(wd)}s`;
  const transcript = DISPLAY_OVERRIDE[r.key] ?? CONTENT.takes.get(r.key)?.transcript;
  const wordsArr = (r.wordsSrc.startsWith("content") ? CONTENT.takes.get(r.key).words : null);
  // pull the words to emit from whichever source verified
  const words = wordsArr ?? r._emitWords;
  const wline = (words || []).map((w) => `{ word: ${JSON.stringify(w.word)}, start: ${w.start}, end: ${w.end} }`).join(", ");
  const tLine = transcript ? `      transcript: ${JSON.stringify(transcript)},\n` : `      // transcript: paste the exact display copy here\n`;
  return (
    `    // ${r.key} — VERIFIED frame-exact (max onset error ${ms(r.maxTime)}${r.coOnset ? `, ${r.coOnset} co-onset` : ""})\n` +
    `    { key: ${JSON.stringify(r.key)}, label: ${JSON.stringify(r.meta.label)}, accent: ${JSON.stringify(r.meta.accent)}, dur: ${JSON.stringify(durLbl)},\n` +
    `      src: ${JSON.stringify(`/audio/longform/${r.key}-intro.wav`)},\n` +
    tLine +
    `      wordsDur: ${wd},\n` +
    `      words: [${wline}],\n` +
    `      marks: [{ t: 0, x: 0 }, { t: 1, x: 1 }] },`
  );
}

function printTake(r) {
  const tag = r.status === "PASS" ? c.g("[PASS]") : r.status === "FAIL" ? c.r("[FAIL]") : r.status === "PENDING" ? c.y("[PEND]") : c.d("[MISS]");
  console.log(`\n${tag} ${c.b(r.key)} ${c.d(`(${r.meta.label})`)}`);
  if (r.displaySrc) console.log(c.d(`   display: ${r.displaySrc}   words: ${r.wordsSrc || "—"}   wav: ${r.wav ? `${r.wav.dur.toFixed(3)}s` : "missing"}`));
  for (const ch of r.checks) console.log(`   ${c.g("ok")}  ${ch}`);
  for (const w of r.warns) console.log(`   ${c.y("!!")}  ${w}`);
  for (const f of r.fails) console.log(`   ${c.r("XX")}  ${f}`);
  for (const n of r.notes) console.log(c.d(`   ··  ${n}`));
}

function printTable(rows) {
  console.log(`\n${c.b("SUMMARY")}`);
  const H = ["take", "status", "W/D", "durΔ", "maxOnsetΔ", "co-onset", "dir/interp"];
  const w = [14, 8, 9, 10, 12, 9, 11];
  console.log("  " + H.map((h, i) => pad(h, w[i])).join(" "));
  console.log("  " + w.map((n) => "-".repeat(n)).join(" "));
  for (const r of rows) {
    const st = r.status === "PASS" ? c.g(pad("PASS", w[1])) : r.status === "FAIL" ? c.r(pad("FAIL", w[1])) : r.status === "PENDING" ? c.y(pad("PEND", w[1])) : c.d(pad("MISS", w[1]));
    const wd = r.W != null ? `${r.W}/${r.D}` : "—";
    const dd = r.durDelta != null ? ms(r.durDelta) : "—";
    const mo = r.maxTime != null ? ms(r.maxTime) : "—";
    const co = r.coOnset != null ? String(r.coOnset) : "—";
    const di = r.direct != null ? `${r.direct}/${r.interp}` : "—";
    console.log("  " + pad(r.key, w[0]) + " " + st + " " + pad(wd, w[2]) + " " + pad(dd, w[3]) + " " + pad(mo, w[4]) + " " + pad(co, w[5]) + " " + pad(di, w[6]));
  }
}

function printSpotCheck(rows) {
  const pass = rows.filter((r) => r.status === "PASS" && r.onsets.length);
  if (!pass.length) return;
  console.log(`\n${c.b("HUMAN SPOT-CHECK")}  —  npm run build && npx serve out, open the breath page.`);
  console.log(c.d("  For each take: press the orb, watch the reading-light. It must REACH each listed word AT its"));
  console.log(c.d("  time (±1 whisper frame ~20ms is imperceptible). Hardest first (most words / trickiest pauses)."));
  // hardest-first: most display words
  for (const r of [...pass].sort((a, b) => b.D - a.D)) {
    const picks = [];
    const first = r.onsets[0];
    const held = [...r.onsets].sort((a, b) => b.dur - a.dur)[0];
    const lastW = r.onsets[r.onsets.length - 1];
    const gapW = r.gaps?.[0];
    const co = r.onsets.find((o) => o.coOnset);
    const add = (o, why) => { if (o && !picks.some((p) => p.i === o.i)) picks.push({ ...o, why }); };
    add(first, "first word");
    if (gapW) add(r.onsets.find((o) => o.i === gapW.i), `resumes after a ${gapW.gap.toFixed(1)}s pause`);
    add(held, "longest-held word (light should pool here)");
    if (co) add(co, "co-onset — lights together with the word before it");
    add(lastW, "last word");
    picks.sort((a, b) => a.start - b.start);
    console.log(`\n  ${c.b(r.key)} ${c.d(`(${r.D} words, ${r.wav ? r.wav.dur.toFixed(1) : "?"}s)`)}`);
    for (const p of picks) console.log(`    t≈${padL(p.start.toFixed(2), 6)}s  word #${p.i} ${c.b(`"${p.word}"`)}  ${c.d(p.why)}`);
  }
}

// ── main ──────────────────────────────────────────────────────────────────────────────────────────
let CONTENT = { present: false, takes: new Map() };
async function main() {
  const argv = process.argv.slice(2);
  const noContent = argv.includes("--no-content");
  const wanted = argv.filter((a) => !a.startsWith("--"));
  const keys = wanted.length ? wanted.filter((k) => KEYS.includes(k)) : KEYS;
  if (wanted.length && keys.length !== wanted.length) console.log(c.y(`(ignoring unknown keys: ${wanted.filter((k) => !KEYS.includes(k)).join(", ")})`));

  CONTENT = noContent ? { present: false, takes: new Map() } : await readContentBreath();
  console.log(c.b(`\nThe long breath — read-along frame-exactness proof  (${keys.length} take${keys.length > 1 ? "s" : ""})`));
  if (CONTENT.present && CONTENT.breath) console.log(c.d(`  display source: lib/content.ts "breath" page (${CONTENT.takes.size} takes found)`));
  else if (noContent) console.log(c.d(`  display source: reconstructed from .words.json tokens (--no-content) — COUNT check disabled`));
  else console.log(c.y(`  lib/content.ts has no "breath" page yet — display reconstructed from .words.json; COUNT check disabled until pasted (or fill DISPLAY_OVERRIDE)`));

  const rows = [];
  for (const k of keys) {
    const r = await verify(k);
    // remember the words we actually verified, for the paste block
    if (r.status === "PASS") {
      const cta = CONTENT.takes.get(k);
      if (!(r.wordsSrc || "").startsWith("content") && existsSync(P("public", "audio", "longform", `${k}-intro.words.json`))) {
        try { r._emitWords = JSON.parse(await readFile(P("public", "audio", "longform", `${k}-intro.words.json`), "utf8")).words; } catch { /* noop */ }
      } else if (cta?.words) r._emitWords = cta.words;
    }
    rows.push(r);
    printTake(r);
  }

  printTable(rows);
  printSpotCheck(rows);

  const passes = rows.filter((r) => r.status === "PASS");
  if (passes.length) {
    console.log(`\n${c.b("PASTE-READY")}  —  drop these verified take blocks into home.voice.longform.pages[breath].takes[]:`);
    console.log(c.d("  (wordsDur is the shipped wav's dataSamples/sr so it === audio.duration to the sample; marks stays a trivial 2-pt fallback — timeMarks supersedes it.)\n"));
    for (const r of passes) console.log(pasteBlock(r) + "\n");
  }

  const fails = rows.filter((r) => r.status === "FAIL");
  const pend = rows.filter((r) => r.status === "PENDING");
  console.log(`\n${c.b("VERDICT")}  ${c.g(passes.length + " pass")}  ${fails.length ? c.r(fails.length + " fail") : c.d("0 fail")}  ${pend.length ? c.y(pend.length + " pending") : c.d("0 pending")}`);
  if (fails.length) console.log(c.r(`  NOT frame-exact yet: ${fails.map((r) => r.key).join(", ")} — see XX lines above.`));
  if (pend.length) console.log(c.y(`  awaiting forced-align + bake (align-longform.py → bake-longbreath.mjs): ${pend.map((r) => r.key).join(", ")}`));
  if (!fails.length && !pend.length) console.log(c.g("  all requested takes proven frame-exact. Ship it (after the human spot-check)."));
  process.exitCode = fails.length ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 2; });
