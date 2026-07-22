/* RETIRED 2026-07-12 (unmounted, retained): the readings moved INSIDE the orb -
   after her greeting, each press at Mel's center reads the next page (see
   MoodPlayer's `reads` memo; user: "I don't want the options on the bottom.
   Just integrate it in."). This coda title row was the last standalone
   renderer. To restore: re-export in components/home/index.ts and remount
   below <MoodPlayer /> in app/page.tsx (it still reads
   home.voice.longformBreath.reads). */

"use client";

import { useEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent } from "react";
import { home } from "@/lib/content";
import { Reveal } from "@/components/primitives";
import { registerAudio } from "@/lib/audio-bus";

type Page = (typeof home.voice.longform.pages)[number];
type Take = Page["takes"][number] & { transcript?: string };

/**
 * "The aside" - the coda of 01 / The voice: the book's contents (2026-07-12,
 * "simple but clever". Reduced to titles earlier the same day; the user then
 * brought the other pages back).
 *
 * Three serif titles in a row - The house, The peach, The letter - set in
 * the orb caption's exact voice (roman .h-serif, xl to 2xl; the earlier
 * italic read as a different register than her words above) and
 * inset like a marginal note after the orb. Press one and she reads you that
 * page; nothing is shown, only heard (transcripts ride along sr-only). Each
 * page is read in a DIFFERENT register (data below), so each title underlines
 * in its own accent while she reads it - the range the chips used to announce,
 * implied instead. The row remembers: a page she has finished stays a shade
 * brighter, a quiet reading history. Starting one page hushes another
 * (lib/audio-bus). Escape stops her.
 *
 * Which pages, and in which registers, is home.voice.longformBreath.reads.
 * The retired lantern section (LongformPlayer) and the breath-set read-along
 * engine (git history) both read from the same live `longform` data.
 */
export function LongformBreath() {
  const lf = home.voice.longform;
  const c = home.voice.longformBreath;
  const reads = c.reads.map(({ pageKey, takeKey }) => {
    const page = (lf.pages.find((p) => p.key === pageKey) ?? lf.pages[0]) as Page;
    const take = (page.takes.find((t) => t.key === takeKey) ?? page.takes[0]) as Take;
    return { page, take, transcript: take.transcript ?? page.transcript };
  });

  const audioRefs = useRef<(HTMLAudioElement | null)[]>([]);
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  const [readKeys, setReadKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    const cleanups = audioRefs.current
      .filter((a): a is HTMLAudioElement => !!a)
      .map((a) => registerAudio(a));
    return () => cleanups.forEach((fn) => fn());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle(i: number) {
    const a = audioRefs.current[i];
    if (!a) return;
    if (a.paused) a.play().catch(() => setPlayingIdx(null));
    else a.pause();
  }
  function onKeyDown(e: RKeyboardEvent, i: number) {
    if (e.key === "Escape") {
      e.preventDefault();
      const a = audioRefs.current[i];
      if (a && !a.paused) a.pause();
    }
  }

  return (
    <Reveal>
      <section className="relative py-2">
        {/* inset like a marginal note: the aside does not open at the page edge */}
        <div className="max-w-[68rem] min-[1024px]:pl-[25%]">
          <div className="flex flex-wrap items-baseline gap-x-7 gap-y-2">
            {reads.map(({ page, take }, i) => {
              const on = playingIdx === i;
              const read = readKeys.has(page.key);
              return (
                <button
                  key={page.key}
                  type="button"
                  onClick={() => toggle(i)}
                  onKeyDown={(e) => onKeyDown(e, i)}
                  aria-label={on ? "Pause Mel" : `Hear Mel read ${page.title}`}
                  className={`h-serif rounded px-0.5 text-xl outline-none min-[810px]:text-2xl transition-colors duration-500 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-4 focus-visible:ring-offset-night ${
                    on
                      ? "text-white"
                      : read
                        ? "text-white/70 hover:text-white/85"
                        : "text-white/40 hover:text-white/70"
                  }`}
                  style={{
                    textDecoration: on ? "underline" : "none",
                    textDecorationColor: take.accent,
                    textUnderlineOffset: 8,
                    textDecorationThickness: 1,
                  }}
                >
                  {page.title}
                </button>
              );
            })}
          </div>
          {reads.map(({ page, transcript }) => (
            <p key={page.key} className="sr-only">{page.title}. Transcript: {transcript}</p>
          ))}
        </div>

        {reads.map(({ page, take }, i) => (
          <audio
            key={page.key}
            ref={(el) => { audioRefs.current[i] = el; }}
            src={take.src}
            preload="none"
            onPlay={() => setPlayingIdx(i)}
            onPause={() => setPlayingIdx((cur) => (cur === i ? null : cur))}
            onEnded={() => {
              setPlayingIdx((cur) => (cur === i ? null : cur));
              setReadKeys((prev) => (prev.has(page.key) ? prev : new Set(prev).add(page.key)));
            }}
          />
        ))}
      </section>
    </Reveal>
  );
}
