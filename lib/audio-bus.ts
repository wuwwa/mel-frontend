"use client";

/**
 * Tiny single-playback coordinator — the site's "one voice at a time" rule. The
 * page has more than one <audio> (the orb / section 01, the range demo / section
 * 02); without coordination, starting one while another is mid-line makes two
 * takes of Mel's voice overlap. Each player registers its element; when any
 * starts, the rest pause.
 *
 * A player may pass `onPreempted` to reset its own UI when IT is the one silenced
 * (e.g. clear a "now playing" chip highlight). It fires only on an external
 * preemption — never when the player pauses, switches, or ends itself — so a
 * player that swaps its own <audio>.src mid-take won't false-clear its own state.
 */
type Entry = { onPreempted?: () => void };
const elements = new Map<HTMLAudioElement, Entry>();

export function registerAudio(el: HTMLAudioElement, onPreempted?: () => void): () => void {
  elements.set(el, { onPreempted });
  const onPlay = () => {
    elements.forEach((entry, other) => {
      if (other !== el && !other.paused) {
        other.pause();
        entry.onPreempted?.();
      }
    });
  };
  el.addEventListener("play", onPlay);
  return () => {
    el.removeEventListener("play", onPlay);
    elements.delete(el);
  };
}
