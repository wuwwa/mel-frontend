#!/usr/bin/env python3
"""
Forced-alignment for the Mel read-along — frame-exact per-word timings.

WHY: the reading section lights each word as Mel speaks it. That is only frame-exact when
every ON-SCREEN word has a real [start,end] in the audio. The stitched long takes today
fall back to hand-authored {t,x} marks (~2% drift, docs/CLIP-BRIEF.md). This does it
properly: CTC *forced alignment* of the EXISTING wav against its KNOWN transcript, so each
display word gets its exact time by construction — no ASR-tokenization guesswork (no
under-counting "Okay okay okay", no merging "Wait, wait"), no regeneration, no GPU studio.

OUTPUT (per take): public/audio/longform/<key>.words.json
    { "words": [ {"word": "<display token>", "start": <s>, "end": <s>}, ... ],
      "dur": <clip seconds>, "wordsDur": <clip seconds> }
`words` is exactly transcript.split() in order — one entry per display token — because
LongformPlayer pairs words[i] with display-word[i] positionally. `dur` mirrors the legacy
sidecar key (check-longbreath-sync reads j.dur); `wordsDur` is the name the read-along uses;
same value. Pure-punctuation tokens (a bare "—", a leading "...") carry a span distributed
across the silent gap so the light glides the pause and the positional contract still holds.

RUN (on WSL, where the CSM backend's torch/torchaudio live — no studio/GPU needed; CPU is
fine for a ~12s clip). The repo is on the Windows disk, reachable from WSL at /mnt/c/...:
    python scripts/align-longform.py            # the 8 "long breath" monologues
    python scripts/align-longform.py --all       # + the 12 house/peach/letter passages
    python scripts/align-longform.py warm-intro  # one (or several) keys
    python scripts/align-longform.py --check      # align + assert invariants, do NOT write
    python scripts/align-longform.py <key> "<transcript>" <path.wav>   # ad-hoc

Then `node scripts/bake-longbreath.mjs` inlines the timings and `node
scripts/check-longbreath-sync.mjs` proves the light lands on every word. Requires
torchaudio >= 2.1 (MMS_FA); falls back to Wav2Vec2 + functional.forced_align on older builds.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LONGFORM = ROOT / "public" / "audio" / "longform"

# ── the takes: key -> exact display transcript (verbatim from lib/content.ts) ──
MONOLOGUES = {
    "warm-intro": "Hey. I'm really glad you're here, actually. I was just sitting with my thoughts, and you crossed my mind, like you do. Tell me about your day. I want the whole thing, the good and the messy parts.",
    "supportive-intro": "Okay. Whatever's sitting on your chest right now, you don't have to hold it up alone. I'm not going anywhere, and I'm not keeping score. You have gotten through every hard day so far. Every single one. And you'll get through this one too, with me right here.",
    "excited-intro": "Okay okay okay, you are NOT going to believe what just happened. I got the call. I actually got it. They want me to start in two weeks! I'm shaking, I can't sit still. We have to celebrate, tonight, I mean it!",
    "soothing-intro": "Hey. You don't have to say anything. Just settle in for a minute. It's getting late, I know. But you're okay. Everything that felt so big today can wait until morning. I'm right here. Close your eyes, and just breathe with me. In, and out.",
    "curious-intro": "Wait, wait — back up a second. Tell me the part you skipped, the bit right before you decided. What was going through your head? No, really — I want the whole picture, the messy middle and all. I could listen to you figure things out all day.",
    "playful-intro": "Oh, here we go. Look who finally decided to show up. Five minutes, you said. That was an hour ago — you know I counted. And now you're doing that little smile, the one you do when you're caught. You're trouble. Absolute trouble. ...I missed you, though.",
    "earnest-intro": "I'm going to be honest with you, because you matter too much for me to just nod along. I don't think you're giving yourself enough credit here. I have watched you do the hard thing, more than once. So when you call it luck, I'm not going to agree with you.",
    "tenderSorrow-intro": "Hey. You don't have to say anything. We can just sit here, the two of us, for as long as you need. I'm not going to try to fix it, or talk you out of it. It's heavy, I know. So set it down for a minute. I'll stay right here while you do.",
}

# The existing house/peach/letter passages share three page texts across their registers.
# Aligning these too replaces their hand-marks and removes the ~2% drift (opt in with --all).
_QUIET = "The house gets quiet around this hour. I used to fill it with noise — the radio, the dishes, anything. Now I let it stay quiet, and I sit with whatever the day left behind. Some nights that's a lot. Some nights it's almost nothing. Either way, I stay until it settles."
_BRIGHT = "So the market on Fifth finally reopened. The one with the crooked awning. I walked the whole length of it twice, bought exactly one peach, and ate it standing up like it was the best decision I'd made all year. Honestly? It might have been."
_LETTER = "There's a letter in the second drawer that I never sent. Every spring I take it out, read it twice, and put it back under the good scissors. I always mean to burn it. I never do. Some things you keep not to remember, but to prove you were there."
PASSAGES = {
    "passage-quiet-warm": _QUIET, "passage-quiet-soothing": _QUIET,
    "passage-quiet-earnest": _QUIET, "passage-quiet-tenderSorrow": _QUIET,
    "passage-bright-excited": _BRIGHT, "passage-bright-playful": _BRIGHT,
    "passage-bright-curious": _BRIGHT, "passage-bright-warm": _BRIGHT,
    "passage-letter-warm": _LETTER, "passage-letter-earnest": _LETTER,
    "passage-letter-playful": _LETTER, "passage-letter-tenderSorrow": _LETTER,
}


def wav_path(key: str) -> Path:
    return LONGFORM / f"{key}.wav"


def normalize(word: str, charset: set[str]) -> str:
    """Display token -> a token the aligner can consume (only chars in the model's dictionary),
    or "" for a pure-punctuation token (em-dash, bare ellipsis). The original display token is
    preserved separately; this is only what we feed the aligner."""
    w = word.lower().replace("’", "'")  # curly apostrophe -> straight
    return "".join(c for c in w if c in charset)


# ── aligner backends: return run(waveform16k, words)->[(start_s,end_s)], sample_rate, charset ──
def build_mms(torch, torchaudio, device):
    """Primary: torchaudio MMS_FA forced-alignment bundle (torchaudio >= 2.1)."""
    bundle = torchaudio.pipelines.MMS_FA
    try:
        model = bundle.get_model(with_star=False)
    except TypeError:
        model = bundle.get_model()
    model = model.to(device).eval()
    tokenizer = bundle.get_tokenizer()
    aligner = bundle.get_aligner()
    sr = bundle.sample_rate
    charset = {c for c in bundle.get_dict().keys() if len(c) == 1}

    def run(waveform, words):
        with torch.inference_mode():
            emission, _ = model(waveform.to(device))
        spans = aligner(emission[0], tokenizer(words))  # one span-list per input word
        ratio = waveform.size(1) / emission.size(1)
        return [(float(ws[0].start * ratio / sr), float(ws[-1].end * ratio / sr)) for ws in spans]

    return run, sr, charset


def build_wav2vec2(torch, torchaudio, device):
    """Fallback: Wav2Vec2 CTC + functional.forced_align + merge_tokens (older torchaudio)."""
    bundle = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H
    model = bundle.get_model().to(device).eval()
    sr = bundle.sample_rate
    labels = bundle.get_labels()  # index 0 is blank
    label_to_id = {c.lower(): i for i, c in enumerate(labels)}
    charset = {c for c in label_to_id if c not in ("-", "|")}

    def run(waveform, words):
        with torch.inference_mode():
            emissions, _ = model(waveform.to(device))
            emissions = torch.log_softmax(emissions, dim=-1)  # (1, frames, vocab)
        owner, targets = [], []
        for wi, w in enumerate(words):
            for ch in w:
                tid = label_to_id.get(ch)
                if tid is not None:
                    owner.append(wi)
                    targets.append(tid)
        if not targets:
            return [(0.0, 0.0) for _ in words]
        tgt = torch.tensor([targets], dtype=torch.int32, device=emissions.device)
        aligned, scores = torchaudio.functional.forced_align(emissions, tgt, blank=0)
        token_spans = torchaudio.functional.merge_tokens(aligned[0], scores[0].exp())
        ratio = waveform.size(1) / emissions.size(1)
        per_word: dict[int, list] = {}
        for span, wi in zip(token_spans, owner):
            per_word.setdefault(wi, []).append(span)
        out = []
        for wi in range(len(words)):
            fs = per_word.get(wi)
            if not fs:
                prev = out[-1][1] if out else 0.0
                out.append((prev, prev))
            else:
                out.append((fs[0].start * ratio / sr, fs[-1].end * ratio / sr))
        return out

    return run, sr, charset


def load_backend(torch, torchaudio, device):
    errors = []
    for name, builder in (("MMS_FA", build_mms), ("Wav2Vec2", build_wav2vec2)):
        try:
            run, sr, charset = builder(torch, torchaudio, device)
            print(f"  aligner: {name} @ {sr} Hz on {device}")
            return run, sr, charset
        except Exception as e:  # noqa: BLE001 - report and try the next
            errors.append(f"{name}: {type(e).__name__}: {e}")
    raise SystemExit(
        "No forced-alignment backend available. Tried:\n  " + "\n  ".join(errors)
        + "\nFix: pip install -U 'torchaudio>=2.1' (for MMS_FA); ensure model weights can "
        "download (set HF_HOME / run once online)."
    )


def assemble(display, norm_list, timed, dur):
    """Scatter aligned times onto their display slots; distribute each run of pure-punctuation
    holes EVENLY across the silent gap between neighbours (a lone em-dash lights mid-pause and
    the light glides it); clamp to monotonic non-decreasing starts within [0, dur]."""
    alignable = [i for i, n in enumerate(norm_list) if n]
    times: list[tuple[float, float] | None] = [None] * len(display)
    for j, i in enumerate(alignable):
        times[i] = timed[j]
    i = 0
    while i < len(display):
        if times[i] is not None:
            i += 1
            continue
        j = i
        while j < len(display) and times[j] is None:
            j += 1
        prev = times[i - 1][1] if i > 0 and times[i - 1] else 0.0
        nxt = times[j][0] if j < len(display) and times[j] else dur
        gap = max(0.0, nxt - prev)
        run_len = j - i
        for k in range(run_len):
            t = prev + gap * (k + 1) / (run_len + 1)
            times[i + k] = (t, t)
        i = j
    words, last = [], 0.0
    for w, (s, e) in zip(display, times):
        s = max(last, min(s, dur))
        e = max(s, min(e, dur))
        last = s
        words.append({"word": w, "start": round(s, 3), "end": round(e, 3)})
    return words


def align_wav(src: Path, transcript: str, run, sr, charset, torch, torchaudio):
    waveform, in_sr = torchaudio.load(str(src))
    if waveform.size(0) > 1:  # to mono
        waveform = waveform.mean(dim=0, keepdim=True)
    dur = waveform.size(1) / in_sr  # REAL clip seconds == the <audio>.duration the player divides by
    if in_sr != sr:
        waveform = torchaudio.functional.resample(waveform, in_sr, sr)
    display = transcript.split()
    norm_list = [normalize(w, charset) for w in display]
    alignable = [norm_list[i] for i in range(len(display)) if norm_list[i]]
    if not alignable:
        raise RuntimeError("nothing alignable in transcript")
    timed = run(waveform, alignable)
    if len(timed) != len(alignable):
        raise RuntimeError(f"aligner returned {len(timed)} spans for {len(alignable)} words")
    words = assemble(display, norm_list, timed, dur)
    return {"words": words, "dur": round(dur, 3), "wordsDur": round(dur, 3)}


def check_result(key, transcript, data):
    disp = transcript.split()
    ok = len(data["words"]) == len(disp)
    starts = [w["start"] for w in data["words"]]
    mono = all(b >= a for a, b in zip(starts, starts[1:]))
    tokens_ok = all(w["word"] == d for w, d in zip(data["words"], disp))
    tag = "OK " if (ok and mono and tokens_ok) else "FAIL"
    print(f"  {tag} {key}: {len(data['words'])}/{len(disp)} words, dur {data['dur']}s, "
          f"monotonic={mono}, tokens={'match' if tokens_ok else 'MISMATCH'}")
    if data["words"]:
        head = ", ".join(f'{w["word"]}@{w["start"]}' for w in data["words"][:3])
        tail = ", ".join(f'{w["word"]}@{w["start"]}' for w in data["words"][-3:])
        print(f"       {head}  ...  {tail}")
    if not (ok and mono and tokens_ok):
        raise SystemExit(f"{key}: alignment failed its invariants — do not bake this one.")


def main():
    ap = argparse.ArgumentParser(description="Forced-align Mel long-form read-along takes.")
    ap.add_argument("keys", nargs="*", help="take keys, or '<key> \"<text>\" <wav>' for ad-hoc")
    ap.add_argument("--all", action="store_true", help="also align the house/peach/letter passages")
    ap.add_argument("--check", action="store_true", help="align + assert invariants, do NOT write")
    ap.add_argument("--force", action="store_true", help="overwrite even if json newer than wav")
    args = ap.parse_args()

    adhoc = None
    if len(args.keys) == 3 and args.keys[2].lower().endswith(".wav"):
        adhoc = (args.keys[0], args.keys[1], Path(args.keys[2]))

    takes: dict[str, str] = {}
    if adhoc:
        takes[adhoc[0]] = adhoc[1]
    else:
        takes.update(MONOLOGUES)
        if args.all:
            takes.update(PASSAGES)
        if args.keys:
            allowed = {**MONOLOGUES, **PASSAGES}
            missing = [k for k in args.keys if k not in allowed]
            if missing:
                raise SystemExit(f"unknown key(s): {', '.join(missing)}")
            takes = {k: allowed[k] for k in args.keys}

    try:
        import torch
        import torchaudio
    except ImportError as e:
        raise SystemExit(f"torch/torchaudio not importable ({e}). Run on the WSL backend venv.")

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Forced-align {len(takes)} take(s)  [{'check-only' if args.check else 'write'}]")
    run, sr, charset = load_backend(torch, torchaudio, device)

    wrote = 0
    for key, text in takes.items():
        src = adhoc[2] if adhoc else wav_path(key)
        out = (LONGFORM / f"{key}.words.json") if not adhoc else (LONGFORM / f"{adhoc[0]}.words.json")
        if not src.exists():
            print(f"  ! {key}: missing {src}")
            continue
        if not args.check and not args.force and out.exists() and out.stat().st_mtime >= src.stat().st_mtime:
            print(f"  = {key}: up to date (--force to rebuild)")
            continue
        try:
            data = align_wav(src, text, run, sr, charset, torch, torchaudio)
        except Exception as e:  # noqa: BLE001
            print(f"  ! {key}: {type(e).__name__}: {e}")
            continue
        check_result(key, text, data)
        if not args.check:
            out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
            wrote += 1
            print(f"       -> {out.relative_to(ROOT)}")

    print(f"\nDone. {'checked' if args.check else f'wrote {wrote} file(s)'}.")
    if not args.check and wrote:
        print("Next: `node scripts/bake-longbreath.mjs` then `node scripts/check-longbreath-sync.mjs`.")


if __name__ == "__main__":
    main()
