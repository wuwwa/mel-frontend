// align-words.mjs — map a studio ASR word-stream onto the KNOWN display transcript.
//
// WHY THIS EXISTS
// ---------------
// LongformPlayer's read-along lights display word i from `words[i].start / wordsDur`,
// pairing studio word[i] with display word[i] POSITIONALLY (see timeMarks / dwell in
// components/home/LongformPlayer.tsx). That positional pairing is only correct when the
// ASR token stream is exactly 1:1 with the display tokens — which it almost never is:
// faster-whisper drops/attaches punctuation, hallucinates tail tokens ("Thanks."), emits
// digits for spelled numbers, lowercases nothing / everything, splits or keeps
// contractions, and the display carries standalone glyphs (a bare "—", a leading "...")
// that were never spoken. Baking raw ASR straight in therefore DRIFTS the light.
//
// alignWords() closes that gap. It performs a global Needleman–Wunsch alignment of the
// normalized ASR tokens onto the normalized DISPLAY tokens and emits EXACTLY ONE
// {word,start,end} per display word — so the component's w[i] <-> displayWord[i] pairing
// is correct BY CONSTRUCTION and neither timeMarks nor dwell need any change.
//
//   import { alignWords } from "./align-words.mjs";
//   const words = alignWords(asrWords, displayText);
//   // words.length === displayText.split(/\s+/).filter(Boolean).length   (asserted)
//
// asrWords: [{ word: string, start: number /*sec*/, end: number /*sec*/ }, ...]
//           (faster-whisper's per-word stream, e.g. public/audio/longform/<key>.words.json
//            "words"; absolute seconds over the SHIPPED audio).
// displayText: the exact on-screen transcript (== a take's `transcript` in lib/content.ts).
//
// Returns display-indexed [{ word, start, end }] where `word` is the raw DISPLAY token
// (punctuation + case preserved, so the baked .words.json is self-verifiable) and
// [start,end] are absolute seconds. Real words carry faster-whisper's own onset
// (perfect to its ~20 ms frame floor); silent display glyphs (—, ...) get an interpolated
// onset inside the surrounding pause so the light GLIDES through the gap instead of
// stalling. The output is guaranteed monotonic non-decreasing with start_i <= end_i.
//
// The eventual ideal is a backend CTC forced-aligner over the known text (scripts/
// align-longform.py, CLIP-BRIEF ask #3); this DP-over-ASR is the studio-unreachable,
// pure-JS equivalent that ships today.
//
// Self-test:  node scripts/align-words.mjs --test
//   Runs simulated faster-whisper tokenizations of all 8 "long breath" monologues (each
//   seeded with its known divergence — phantom tail, digit swap, ALL-CAPS, dropped em-dash,
//   glued ellipsis, contraction split, zero-duration token, repeats) and asserts every
//   display word receives a monotonic non-decreasing [start,end] of the right length.

import { pathToFileURL } from "node:url";

// ────────────────────────────────────────────────────────────────────────────
// Normalization
// ────────────────────────────────────────────────────────────────────────────

// Spelled forms for the only digits that appear (or plausibly appear) in these texts.
// faster-whisper may transcribe "two weeks" as "2 weeks" / "Five minutes" as "5 minutes";
// unifying digit -> word lets norm("2") === norm("two"). 0..20 is the safe, closed range —
// a number > 20 would fall through unchanged (none exist in the 8 texts today; re-check if
// copy changes — see residualRisks).
const NUM = {
  "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five",
  "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten", "11": "eleven",
  "12": "twelve", "13": "thirteen", "14": "fourteen", "15": "fifteen", "16": "sixteen",
  "17": "seventeen", "18": "eighteen", "19": "nineteen", "20": "twenty",
};

/**
 * Normalize a token to a comparison key.
 *   NFKC → lowercase → unify curly quotes/apostrophes to straight → DROP ellipsis + ALL
 *   dash variants → strip to [a-z0-9'] → trim stray edge apostrophes → map a pure-digit
 *   token to its number word (0..20).
 * An EMPTY result marks an ELIDABLE token: a standalone "—", "...", or any punctuation-only
 * token that was never spoken (the alignment deletes it and gap-fills its time). All the
 * hazards in the 8 texts collapse cleanly here: 'NOT'→'not', 'Thanks.'→'thanks',
 * "Whatever's"→"whatever's", "I'm"→"i'm", '2'→'two', '...I'→'i', a bare '—'→''.
 */
export function normToken(tok) {
  if (tok == null) return "";
  let s = String(tok).normalize("NFKC").toLowerCase();
  // curly single quotes / primes → straight apostrophe; curly doubles → straight quote
  s = s.replace(/[‘’‚‛′]/g, "'");
  s = s.replace(/[“”„″]/g, '"');
  // drop the ellipsis char and EVERY dash (hyphen..horizontal-bar range, minus sign, ASCII
  // hyphen) explicitly, BEFORE the generic strip — so "well-being" joins to "wellbeing"
  // and a standalone dash becomes "" rather than surviving as stray punctuation.
  s = s.replace(/…/g, "");            // … HORIZONTAL ELLIPSIS
  s = s.replace(/[‐-―−\-]/g, ""); // hyphen, non-breaking hyphen, figure/en/em dash, horizontal bar, minus, "-"
  // keep only letters, digits, apostrophes
  s = s.replace(/[^a-z0-9']/g, "");
  // trim apostrophes that ended up on an edge ("'em" → "em", "parts'" → "parts")
  s = s.replace(/^'+/, "").replace(/'+$/, "");
  // a pure-digit token in range → its spelled form, so digits align to words
  if (/^[0-9]+$/.test(s) && NUM[s] !== undefined) s = NUM[s];
  return s;
}

// ────────────────────────────────────────────────────────────────────────────
// String similarity (Levenshtein → normalized 0..1)
// ────────────────────────────────────────────────────────────────────────────

/** Levenshtein edit distance over two strings (two-row DP). */
function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    let diag = prev[0];         // prev[i-1][j-1]
    prev[0] = i;
    const ai = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const tmp = prev[j];      // prev[i-1][j]
      const cost = ai === b.charCodeAt(j - 1) ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + cost);
      diag = tmp;
    }
  }
  return prev[n];
}

/** Similarity in [0,1]: 1 = identical, 0 = fully dissimilar. sim = 1 - lev/maxlen. */
export function similarity(a, b) {
  if (a === b) return 1;
  const maxlen = Math.max(a.length, b.length);
  if (maxlen === 0) return 1; // both empty → treat as identical
  return 1 - levenshtein(a, b) / maxlen;
}

// ────────────────────────────────────────────────────────────────────────────
// The aligner
// ────────────────────────────────────────────────────────────────────────────

// Cost knobs. A genuine mismatch (subCost up to 1) should prefer an indel (0.9), while a
// near-match still pairs cheaply (subCost = 1 - sim, small for picture/pictures). Deleting
// an ELIDABLE display token or skipping an EMPTY-norm ASR token is free (cost 0).
const DEL = 0.9;   // delete a display token (it carries no ASR time → later gap-filled)
const INS = 0.9;   // skip an ASR token (spurious/extra, e.g. a hallucinated "Thanks.")
const MERGE = 0.1; // base cost to let ONE display token absorb TWO adjacent ASR tokens

// backtrace op codes stored per DP cell
const OP_NONE = 0, OP_SUB = 1, OP_DEL = 2, OP_INS = 3, OP_MERGE2 = 4;

/**
 * Full alignment with per-display-word provenance. alignWords() is the thin wrapper that
 * returns just `.words`; this variant additionally reports which ASR token(s) each display
 * word drew its time from (or that it was interpolated), for the audio-truth report in
 * scripts/check-longform-sync.mjs (P2) — direct-matched vs interpolated, low-sim subs.
 */
export function alignWordsDetailed(asrWords, displayText) {
  // Display tokens: split on whitespace exactly like the component's `words` memo
  // (page.transcript.split(/\s+/).filter(Boolean)). filter(Boolean) drops the empty string
  // a leading/trailing space would produce, so length matches the component 1:1.
  const dispRaw = String(displayText == null ? "" : displayText).split(/\s+/).filter(Boolean);
  const N = dispRaw.length;

  // ASR tokens, defensively coerced and sorted by time (faster-whisper is already ordered;
  // a stable sort by start/end/original-index is a no-op there but repairs any disorder).
  const asr = (Array.isArray(asrWords) ? asrWords : [])
    .map((w, idx) => {
      const start = Number.isFinite(w?.start) ? w.start : 0;
      const endRaw = Number.isFinite(w?.end) ? w.end : start;
      return { word: w?.word ?? "", start, end: Math.max(start, endRaw), idx };
    })
    .sort((p, q) => p.start - q.start || p.end - q.end || p.idx - q.idx);
  const M = asr.length;

  const D = dispRaw.map(normToken); // normalized display keys
  const A = asr.map((w) => normToken(w.word)); // normalized ASR keys

  const subCost = (d, a) => (d === a ? 0 : 1 - similarity(d, a));
  const delCost = (i) => (D[i] === "" ? 0 : DEL);
  const insCost = (j) => (A[j] === "" ? 0 : INS);

  // ── DP tables ──────────────────────────────────────────────────────────────
  const cost = [];
  const bt = [];
  for (let i = 0; i <= N; i++) {
    cost.push(new Float64Array(M + 1).fill(Infinity));
    bt.push(new Int8Array(M + 1)); // OP_NONE
  }
  cost[0][0] = 0;
  for (let i = 1; i <= N; i++) { cost[i][0] = cost[i - 1][0] + delCost(i - 1); bt[i][0] = OP_DEL; }
  for (let j = 1; j <= M; j++) { cost[0][j] = cost[0][j - 1] + insCost(j - 1); bt[0][j] = OP_INS; }

  for (let i = 1; i <= N; i++) {
    const di = D[i - 1];
    for (let j = 1; j <= M; j++) {
      // match / substitute: display i-1 <-> asr j-1
      let best = cost[i - 1][j - 1] + subCost(di, A[j - 1]);
      let op = OP_SUB;
      // delete display i-1 (no ASR time → gap-filled)
      const del = cost[i - 1][j] + delCost(i - 1);
      if (del < best) { best = del; op = OP_DEL; }
      // skip ASR j-1 (extra/hallucinated token)
      const ins = cost[i][j - 1] + insCost(j - 1);
      if (ins < best) { best = ins; op = OP_INS; }
      // diagonal-2: one display token absorbs TWO adjacent ASR tokens (contraction split
      // "I'm"←"I","am" / number-split). Only for a non-elidable display token, and ONLY when
      // joining the two ASR tokens explains the display word STRICTLY BETTER than either
      // token alone — the signature of a genuine split. This gate is load-bearing: without
      // it a phantom tail ("...parts." + hallucinated "Thanks.") merges into the last word
      // (0.1 + 0.55 < the 0.9 to insert it), stretching its span past the real onset. When
      // one token already matches well (sim("parts","parts")=1), the concat can't beat it,
      // so the extra token is correctly INSERTED instead.
      if (j >= 2 && di !== "") {
        const concat = A[j - 2] + A[j - 1];
        const simC = similarity(di, concat);
        const simBest = Math.max(similarity(di, A[j - 2]), similarity(di, A[j - 1]));
        if (simC > simBest + 1e-9) {
          const merge = cost[i - 1][j - 2] + MERGE + (1 - simC);
          if (merge < best) { best = merge; op = OP_MERGE2; }
        }
      }
      cost[i][j] = best;
      bt[i][j] = op;
    }
  }

  // ── backtrace: record the ASR token(s) each display word matched ────────────
  const matchOf = Array.from({ length: N }, () => []); // display i → [asr indices]
  {
    let i = N, j = M;
    let guard = (N + M + 2) * 2; // hard cap: the path is at most N+M steps
    while ((i > 0 || j > 0) && guard-- > 0) {
      const op = bt[i][j];
      if (op === OP_MERGE2 && i > 0 && j >= 2) { matchOf[i - 1] = [j - 2, j - 1]; i -= 1; j -= 2; }
      else if (op === OP_SUB && i > 0 && j > 0) { matchOf[i - 1] = [j - 1]; i -= 1; j -= 1; }
      else if (op === OP_DEL && i > 0) { i -= 1; } // display i-1 unmatched (hole)
      else if (op === OP_INS && j > 0) { j -= 1; } // asr j-1 skipped
      else if (i > 0) { i -= 1; } // OP_NONE safety (only reachable at a corner)
      else { j -= 1; }
    }
  }

  // ── per-display interval from its matched ASR token(s) ──────────────────────
  const start = new Array(N).fill(null);
  const end = new Array(N).fill(null);
  const matched = new Array(N).fill(false);
  const simOf = new Array(N).fill(null);
  for (let k = 0; k < N; k++) {
    const m = matchOf[k];
    if (m.length === 1) {
      start[k] = asr[m[0]].start; end[k] = asr[m[0]].end; matched[k] = true;
      simOf[k] = similarity(D[k], A[m[0]]);
    } else if (m.length === 2) {
      // covered-by-2 → union of the two ASR spans
      start[k] = Math.min(asr[m[0]].start, asr[m[1]].start);
      end[k] = Math.max(asr[m[0]].end, asr[m[1]].end);
      matched[k] = true;
      simOf[k] = similarity(D[k], A[m[0]] + A[m[1]]);
    }
    // else: hole → filled below
  }

  // upper bound for TRAILING holes: the end of spoken content (max ASR end). alignWords is
  // not told wordsDur, so trailing display glyphs anchor here; the take's final {t:1,x:1}
  // mark and the component's t-clamp cover any remainder up to the real audio duration.
  let contentEnd = 0;
  for (const w of asr) if (w.end > contentEnd) contentEnd = w.end;

  // ── GAP-FILL every run of unmatched display tokens ──────────────────────────
  // Distribute the silent window (prevEnd, nextStart) across the run proportional to
  // (len+1) char-weight — the TIME-domain twin of the component's wordSpans, so a standalone
  // "—" / "..." gets an interpolated onset and the light glides through the pause.
  let k = 0;
  while (k < N) {
    if (matched[k]) { k++; continue; }
    const a = k;
    while (k < N && !matched[k]) k++;
    const b = k - 1; // holes a..b (inclusive)
    const L = a === 0 ? 0 : end[a - 1];               // leading holes anchor at 0
    const Rraw = b === N - 1 ? contentEnd : start[b + 1]; // trailing holes anchor at content end
    const R = Math.max(Rraw, L);                      // guard against inverted windows
    let tot = 0;
    for (let t = a; t <= b; t++) tot += dispRaw[t].length + 1;
    if (tot <= 0) tot = 1;
    const span = R - L;
    let acc = 0;
    for (let t = a; t <= b; t++) {
      const s = L + span * (acc / tot);
      acc += dispRaw[t].length + 1;
      const e = L + span * (acc / tot);
      start[t] = s; end[t] = e;
    }
  }

  // ── enforce the hard invariants: start_i <= end_i and non-decreasing across i ──
  // (allow start_i == end_{i-1} so back-to-back / zero-duration ASR tokens don't get pushed).
  let prevEnd = 0;
  for (let t = 0; t < N; t++) {
    if (start[t] == null) start[t] = prevEnd; // paranoia; every token is filled above
    if (end[t] == null) end[t] = start[t];
    if (start[t] < prevEnd) start[t] = prevEnd;
    if (end[t] < start[t]) end[t] = start[t];
    prevEnd = end[t];
  }

  // round to 0.1 ms (well under faster-whisper's ~20 ms floor; monotonicity-preserving) and
  // attach the raw DISPLAY token as `word` so the pairing is self-evident in the JSON.
  const r4 = (x) => Math.round(x * 1e4) / 1e4;
  const words = dispRaw.map((w, idx) => ({ word: w, start: r4(start[idx]), end: r4(end[idx]) }));

  // HARD INVARIANT — the single guarantee that makes "match perfectly" true regardless of
  // ASR quirks: exactly one interval per display token.
  const expected = dispRaw.length;
  if (words.length !== expected) {
    throw new Error(`alignWords: produced ${words.length} intervals for ${expected} display words`);
  }
  // defensive monotonic re-check after rounding (rounding is order-preserving, so this holds)
  for (let t = 1; t < words.length; t++) {
    if (words[t].start + 1e-9 < words[t - 1].end) {
      throw new Error(`alignWords: non-monotonic at ${t} (${words[t].start} < ${words[t - 1].end})`);
    }
  }

  const provenance = dispRaw.map((w, idx) => ({
    i: idx,
    word: w,
    matched: matched[idx],
    interpolated: !matched[idx],
    asr: matchOf[idx].slice(),        // indices into the (sorted) `asr` array
    sim: simOf[idx],                  // similarity of the display key to its ASR match (null if hole)
  }));

  return { words, provenance, asr, contentEnd };
}

/**
 * alignWords(asrWords, displayText) → [{ word, start, end }, ...]
 * length === displayText.split(/\s+/).filter(Boolean).length, each display word carrying its
 * best [start,end] from the ASR stream. See module header + alignWordsDetailed for detail.
 */
export function alignWords(asrWords, displayText) {
  return alignWordsDetailed(asrWords, displayText).words;
}

export default alignWords;

// ────────────────────────────────────────────────────────────────────────────
// Self-test — node scripts/align-words.mjs --test
// ────────────────────────────────────────────────────────────────────────────

// The 8 "long breath" monologues (verbatim display text), each with the ONE known
// divergence its simulated faster-whisper stream should inject:
//   phantomTail  — append an extra hallucinated ASR token (warm's real "Thanks.")
//   digitize     — emit a digit where the display spells the number ("two"→"2")
//   split        — split a contraction into two ASR tokens ("I'm"→["I","am"])
//   zeroDurWord  — force one matched token to zero duration (start==end, warm's real "I'm")
// Standalone em-dashes / "..." glyphs are auto-dropped (ASR never emits them), and ALL-CAPS
// is auto-lowercased, so curious/playful/excited exercise those without extra opts.
const MONOLOGUES = [
  { key: "warm-intro", text: "Hey. I'm really glad you're here, actually. I was just sitting with my thoughts, and you crossed my mind, like you do. Tell me about your day. I want the whole thing, the good and the messy parts.", opts: { phantomTail: "Thanks.", zeroDurWord: "I'm" } },
  { key: "supportive-intro", text: "Okay. Whatever's sitting on your chest right now, you don't have to hold it up alone. I'm not going anywhere, and I'm not keeping score. You have gotten through every hard day so far. Every single one. And you'll get through this one too, with me right here.", opts: { split: { "I'm": ["I", "am"] } } },
  { key: "excited-intro", text: "Okay okay okay, you are NOT going to believe what just happened. I got the call. I actually got it. They want me to start in two weeks! I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!", opts: { digitize: { two: "2" } } },
  { key: "soothing-intro", text: "Hey. You don't have to say anything. Just settle in for a minute. It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out.", opts: { split: { "you're": ["you", "are"] } } },
  { key: "curious-intro", text: "Wait, wait — back up a second. Tell me the part you skipped, the bit right before you decided. What was going through your head? No, really — I want the whole picture, the messy middle and all. I could listen to you figure things out all day.", opts: {} },
  { key: "playful-intro", text: "Oh, here we go. Look who finally decided to show up. Five minutes, you said. That was an hour ago — you know I counted. And now you're doing that little smile, the one you do when you're caught. You're trouble. Absolute trouble. ...I missed you, though.", opts: { digitize: { five: "5" } } },
  { key: "earnest-intro", text: "I'm going to be honest with you, because you matter too much for me to just nod along. I don't think you're giving yourself enough credit here. I have watched you do the hard thing, more than once. So when you call it luck, I'm not going to agree with you.", opts: { zeroDurWord: "nod" } },
  { key: "tenderSorrow-intro", text: "Hey. You don't have to say anything. We can just sit here, the two of us, for as long as you need. I'm not going to try to fix it, or talk you out of it. It's heavy, I know. So set it down for a minute. I'll stay right here while you do.", opts: { split: { "I'll": ["I", "will"] } } },
];

// Build a plausible faster-whisper token stream for a display text, injecting the given
// divergences and stamping monotonic times (word duration ∝ length + a pause after
// sentence/soft punctuation). Standalone dash/ellipsis tokens are dropped (heard as silence).
function synthAsr(display, opts = {}) {
  const digitize = opts.digitize || {};   // { normalizedWord: "digit" }
  const splits = opts.split || {};         // { displayToken: [a, b] }
  const toks = display.split(/\s+/).filter(Boolean);
  const out = [];
  let t = 0;
  const round3 = (x) => Math.round(x * 1e3) / 1e3;
  const push = (w, dur) => { const s = t; const e = t + dur; out.push({ word: w, start: round3(s), end: round3(e) }); t = round3(e); };

  for (const tok of toks) {
    const nrm = normToken(tok);
    if (nrm === "") { t = round3(t + 0.22); continue; } // standalone —, "..." → a pause, no token

    if (splits[tok]) {
      const [a, b] = splits[tok];
      push(a, 0.12 + 0.04 * a.length);
      push(b, 0.12 + 0.04 * b.length);
    } else {
      let w = tok;
      const letters = tok.replace(/[^A-Za-z]/g, "");
      if (digitize[nrm]) w = digitize[nrm];                                   // "two" → "2"
      else if (letters.length >= 2 && letters === letters.toUpperCase()) w = tok.toLowerCase(); // "NOT" → "not"
      push(w, 0.12 + 0.045 * Math.max(1, nrm.length));
    }

    if (/[.!?]["')\]]*$/.test(tok)) t = round3(t + 0.34);      // sentence pause
    else if (/[,;:]["')\]]*$/.test(tok)) t = round3(t + 0.14); // soft pause
  }

  if (opts.phantomTail) push(opts.phantomTail, 0.3); // hallucinated trailing token

  if (opts.zeroDurWord) {
    // collapse one matched token to zero width (the real warm "I'm" 0.7→0.7 case)
    const target = normToken(opts.zeroDurWord);
    const k = out.findIndex((o) => normToken(o.word) === target);
    if (k >= 0) out[k].end = out[k].start;
  }
  return out;
}

function runSelfTest() {
  let failures = 0;
  const fail = (key, msg) => { failures++; console.error(`  ✗ ${key}: ${msg}`); };

  console.log("align-words self-test — 8 monologues, simulated faster-whisper streams\n");
  for (const { key, text, opts } of MONOLOGUES) {
    const disp = text.split(/\s+/).filter(Boolean);
    const asr = synthAsr(text, opts);
    let res;
    try {
      res = alignWordsDetailed(asr, text);
    } catch (e) {
      fail(key, `threw: ${e.message}`);
      continue;
    }
    const words = res.words;
    let ok = true;

    // A — exactly one interval per display token
    if (words.length !== disp.length) { fail(key, `length ${words.length} !== display ${disp.length}`); ok = false; }

    // B — word field IS the display token (display-indexing proven)
    for (let i = 0; i < Math.min(words.length, disp.length); i++) {
      if (words[i].word !== disp[i]) { fail(key, `word[${i}] "${words[i].word}" !== display "${disp[i]}"`); ok = false; break; }
    }

    // C — every display word: start<=end AND non-decreasing across i (no overlap)
    const contentEnd = asr.reduce((m, w) => Math.max(m, w.end), 0);
    let prevEnd = 0;
    for (let i = 0; i < words.length; i++) {
      const { start, end } = words[i];
      if (!(Number.isFinite(start) && Number.isFinite(end))) { fail(key, `non-finite [${start},${end}] at ${i}`); ok = false; break; }
      if (start < -1e-9) { fail(key, `negative start ${start} at ${i}`); ok = false; break; }
      if (end + 1e-9 < start) { fail(key, `end < start (${end} < ${start}) at ${i} "${words[i].word}"`); ok = false; break; }
      if (start + 1e-9 < prevEnd) { fail(key, `non-monotonic start ${start} < prevEnd ${prevEnd} at ${i} "${words[i].word}"`); ok = false; break; }
      prevEnd = end;
    }
    // D — everything sits within [0, contentEnd] (+ rounding slack)
    if (ok && words.length && words[words.length - 1].end > contentEnd + 1e-3) {
      fail(key, `last end ${words[words.length - 1].end} > contentEnd ${contentEnd}`); ok = false;
    }

    if (ok) {
      const direct = res.provenance.filter((p) => p.matched).length;
      const interp = res.provenance.filter((p) => p.interpolated).length;
      const lowSim = res.provenance.filter((p) => p.matched && p.sim != null && p.sim < 0.6);
      const holes = res.provenance.filter((p) => p.interpolated).map((p) => p.i);
      console.log(
        `  ✓ ${key.padEnd(20)} disp ${String(disp.length).padStart(2)} · asr ${String(asr.length).padStart(2)} · ` +
        `direct ${String(direct).padStart(2)} · interp ${interp}` +
        (holes.length ? ` @[${holes.join(",")}]` : "") +
        (lowSim.length ? ` · ⚠ low-sim @[${lowSim.map((p) => `${p.i}:${p.sim.toFixed(2)}`).join(",")}]` : "")
      );
    }
  }

  console.log("");
  if (failures) {
    console.error(`FAILED — ${failures} assertion(s) failed.`);
    process.exit(1);
  } else {
    console.log(`PASSED — all ${MONOLOGUES.length} monologues align to monotonic display-indexed timings.`);
  }
}

// Run the self-test only when executed directly with --test (never on import).
const invokedDirectly =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  if (process.argv.includes("--test")) {
    runSelfTest();
  } else {
    console.log("align-words.mjs — ESM module. Import { alignWords } from it, or run:\n  node scripts/align-words.mjs --test");
  }
}
