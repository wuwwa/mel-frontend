// bake-longbreath.mjs — inline the forced-aligned per-word timings into lib/content.ts.
//
// The executable middle between align-longform.py (writes <key>.words.json) and the site.
// For each "long breath" take it reads the sidecar, guarantees a DISPLAY-INDEXED words[]
// (length === the take's display-word count, words[i].word === display[i]), and injects
// `wordsDur` + `words` into that take in lib/content.ts right after its `src:` line. The
// existing `marks` stay as the permanent fallback; the player's timeMarks(words) supersedes
// them automatically. Idempotent — re-baking replaces prior words/wordsDur, never stacks.
//
//   node scripts/bake-longbreath.mjs             # bake every take that has a .words.json
//   node scripts/bake-longbreath.mjs --dry-run    # show what WOULD change, write nothing
//   node scripts/bake-longbreath.mjs warm-intro   # one/several keys
//
// align-longform.py emits display-indexed words (forced alignment against the KNOWN text —
// it cannot under-count), so bake uses them directly. If a sidecar is RAW ASR instead (e.g.
// from the studio gen-longbreath.mjs fallback), bake reconciles it through align-words.mjs;
// if that still can't reach 1:1, the take is refused (left on its provisional marks) rather
// than baking a drifted timeline.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { LONGBREATH, PASSAGES, jsonPath, wavPath, webSrc, displayWords, wavDurSeconds } from "./longbreath-takes.mjs";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const CONTENT = join(ROOT, "lib", "content.ts");
const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
const only = argv.filter((a) => !a.startsWith("--"));

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isDisplayIndexed = (words, disp) =>
  words.length === disp.length && words.every((w, i) => w.word === disp[i]);

async function reconcile(rawWords, transcript, disp) {
  // Studio raw-ASR sidecar → align to the display tokens via the DP aligner.
  const { alignWords } = await import("./align-words.mjs");
  const words = alignWords(rawWords, transcript);
  if (!isDisplayIndexed(words, disp)) {
    throw new Error(`align-words could not reach 1:1 (${words.length} vs ${disp.length})`);
  }
  return words;
}

// --all also bakes the house/peach/letter passages (each take matched into content.ts by its src).
const pool = argv.includes("--all") ? [...LONGBREATH, ...PASSAGES] : LONGBREATH;
const takes = only.length ? pool.filter((t) => only.includes(t.key)) : pool;
let content = readFileSync(CONTENT, "utf8");
const EOL = content.includes("\r\n") ? "\r\n" : "\n"; // content.ts is CRLF on Windows
let baked = 0, skipped = 0, failed = 0;

for (const t of takes) {
  const disp = displayWords(t.transcript);
  const jp = join(ROOT, jsonPath(t.key));
  if (!existsSync(jp)) { console.log(`~  ${t.key}: no ${jsonPath(t.key)} (still provisional — run align-longform.py)`); skipped++; continue; }

  let data;
  try { data = JSON.parse(readFileSync(jp, "utf8")); }
  catch (e) { console.log(`✗  ${t.key}: unreadable sidecar (${e.message})`); failed++; continue; }

  let words = data.words || [];
  const dur = data.wordsDur ?? data.dur;
  if (!Number.isFinite(dur)) { console.log(`✗  ${t.key}: sidecar has no numeric dur/wordsDur`); failed++; continue; }

  // Refuse a STALE sidecar (dur != the current wav's real duration): its word times were measured
  // over a DIFFERENT render, so baking them drifts the light. align-longform.py rewrites it co-measured.
  const wav = join(ROOT, wavPath(t.key));
  const realDur = existsSync(wav) ? wavDurSeconds(wav) : null;
  if (realDur != null && Math.abs(realDur - dur) > 0.06) {
    console.log(`✗  ${t.key}: STALE sidecar (dur ${dur}s vs wav ${realDur.toFixed(3)}s) — run align-longform.py to regenerate it co-measured. Skipping.`);
    failed++; continue;
  }

  if (!isDisplayIndexed(words, disp)) {
    try { words = await reconcile(words, t.transcript, disp); console.log(`·  ${t.key}: reconciled raw ASR via align-words.mjs`); }
    catch (e) { console.log(`✗  ${t.key}: sidecar not display-indexed and ${e.message} — leave on provisional marks`); failed++; continue; }
  }

  // build the inline block and splice it in right after the take's `src:` line
  const src = webSrc(t.key);
  const wline = words.map((w) => `{ word: ${JSON.stringify(w.word)}, start: ${w.start}, end: ${w.end} }`).join(", ");
  const inject = `              wordsDur: ${dur},${EOL}              words: [${wline}],${EOL}`;
  const re = new RegExp(`(\\r?\\n +src: "${esc(src)}",\\r?\\n)(              wordsDur:[^\\r\\n]*\\r?\\n)?(              words:[^\\r\\n]*\\r?\\n)?`);
  if (!re.test(content)) { console.log(`✗  ${t.key}: could not find src "${src}" in content.ts (page shape changed?)`); failed++; continue; }
  content = content.replace(re, `$1${inject}`);
  console.log(`✓  ${t.key}: ${words.length} words, dur ${dur}s`);
  baked++;
}

if (dryRun) {
  console.log(`\n[dry-run] ${baked} take(s) would be baked, ${skipped} skipped, ${failed} failed. No file written.`);
} else if (baked) {
  writeFileSync(CONTENT, content);
  console.log(`\nWrote lib/content.ts (${baked} baked, ${skipped} skipped, ${failed} failed).`);
  console.log("Next: `node scripts/check-longbreath-sync.mjs` to prove per-word onset, then `npx tsc --noEmit`.");
} else {
  console.log(`\nNothing baked (${skipped} skipped, ${failed} failed).`);
}
if (failed) process.exitCode = 1;
