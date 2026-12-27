import type { VoiceMood } from "./content";
import type { OrbDesign } from "./orb-paint";

export type VoiceData = {
  name: string;
  design?: OrbDesign;
  restingAccents: readonly string[];
  reach: { greeting: { centerLine: string; centerSrc: string }; ariaLabel: string; roster: string };
  moods: VoiceMood[];
};
export type Line = { key: string; label: string; text: string; src: string; accent: string; arousal: number };

export const REPLY = "reply";
const EVEN_AROUSAL = 0.45;
const LOOP = ["playful", "supportive", "soothing", "earnest", REPLY, "tenderSorrow", "curious", "warm"];

export function linesOf({ reach, restingAccents, moods }: VoiceData): Line[] {
  const { centerLine, centerSrc } = reach.greeting;
  const reply = { key: REPLY, label: "Quick reply", text: centerLine, src: centerSrc, accent: restingAccents[1], arousal: EVEN_AROUSAL };
  const sides = moods.map(({ key, label, line, src = "", accent, arousal }) => ({ key, label, text: line, src, accent, arousal }));
  return LOOP.flatMap((key) => [reply, ...sides].find((line) => line.key === key) ?? []);
}
