"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/primitives";

export type AudioSampleProps = { src: string; label?: string };

/** Pill button that toggles playback of an audio sample. */
export function AudioSample({ src, label = "Hear a sample" }: AudioSampleProps) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  return (
    <button onClick={() => { const a = ref.current!; if (a.paused) { a.play(); setPlaying(true); } else { a.pause(); setPlaying(false); } }}
      className="pill pill-ghost">
      <audio ref={ref} src={src} preload="none" onEnded={() => setPlaying(false)} />
      <Icon name={playing ? "wave" : "play"} size={12} />
      {label}
    </button>
  );
}
