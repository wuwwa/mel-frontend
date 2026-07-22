"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon } from "@/components/primitives";

/**
 * The install command, standing where the request form used to stand (2026-07-19).
 *
 * /request asked for an email address and promised the build by reply. It does not need to:
 * the image is public at wuwwa/mel and https://mel-voice.fly.dev/get is live, so the thing the
 * form was gatekeeping is one line anyone can run. The owner's instruction was exactly that —
 * keep beat 01, "just replace the email part with the irm" — so this occupies the form's slot
 * in the left column and inherits its job: the one action on the page.
 *
 * It is COLUMN-SCOPED, not full-bleed. An earlier pass made it a full-bleed black band across
 * a white half, which was a bigger gesture but a different page; inside beat 01's flush-left
 * spread the command lives in six columns beside the reel, so it is framed by two hairlines
 * instead of a filled panel. On flat night a black plate would not read anyway.
 *
 * SIZING is exact, not eyeballed. The face is monospace at a measured 0.6em advance, so 31
 * characters need 18.6 × the font size in px. The binding constraint is `lg`, where the column
 * is 6 of 12 (644px at a 1440 viewport, 436px at 1024) — NOT the narrow breakpoints, where the
 * column goes full width. `2vw` capped at 1.75rem clears every width from 375 up. Change the
 * command string and this must be re-derived.
 *
 * THE COPY AFFORDANCE follows the convention every developer already has muscle memory for
 * (GitHub, Vercel, Stripe, shadcn/ui, the Tailwind docs): a clipboard glyph that swaps to a
 * check on success, the two crossfading in place with a small scale, the label going
 * copy → copied, and the whole thing reverting after ~2s. The check takes `sage`, the site's
 * existing success token. Deliberately NOT a bespoke animation: this control's whole job is to
 * be recognised instantly, so borrowed vocabulary beats invention. Both glyphs sit stacked in
 * one fixed box and the label has a fixed min-width, so nothing reflows on the swap. Under
 * reduced-motion the scale is dropped (motion-safe:) and only the opacity crossfade remains.
 *
 * The line itself stays clickable for mouse users, but the BUTTON is the real control — it
 * carries the accessible name and the keyboard path, which is why the line is plain selectable
 * text rather than a second button announcing the same action twice.
 *
 * MOTION for the line lives in globals.css (`.cmd-rule` draw, then `.cmd-line` type) and hangs
 * off `.reveal.visible`, the class the site's own Reveal primitive already sets on scroll-in.
 * No second observer, no animation dependency, and reduced-motion is handled there.
 *
 * Ligatures off so `|` renders verbatim.
 */
export function CommandLine({
  command,
  copy,
}: {
  command: string;
  copy: { idle: string; done: string };
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const onCopy = useCallback(() => {
    // No clipboard (insecure origin / old browser): leave the control alone rather than claim a
    // copy that did not happen — the text is selectable either way.
    navigator.clipboard?.writeText(command).then(
      () => {
        setCopied(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 2000);
      },
      () => {},
    );
  }, [command]);

  return (
    <div className="relative py-7 lg:py-8">
      <span aria-hidden className="cmd-rule absolute inset-x-0 top-0 block h-px bg-white/25" />
      <span aria-hidden className="cmd-rule cmd-rule--b absolute inset-x-0 bottom-0 block h-px bg-white/25" />
      {/* aria-hidden: the button below carries the command in its accessible name, and while
          this types its text content is a partial string that must never be announced. */}
      <div
        aria-hidden
        onClick={onCopy}
        className="cursor-copy font-mono leading-[1.1] tracking-[-0.02em] [font-variant-ligatures:none]"
        style={{ fontSize: "clamp(0.9375rem, 2vw, 1.75rem)" }}
      >
        <span className="cmd-line text-white" style={{ "--cmd-ch": command.length } as CSSProperties}>
          {command}
        </span>
      </div>
      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={onCopy}
          aria-label={`${copy.idle} the install command: ${command}`}
          className="inline-flex cursor-copy items-center gap-2 font-mono text-[12px] uppercase tracking-[0.14em] text-white/40 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/40"
        >
          <span className="relative block size-[13px]">
            <Icon
              name="copy"
              size={13}
              className={`absolute inset-0 transition duration-200 ease-out ${copied ? "opacity-0 motion-safe:scale-75" : "opacity-100 motion-safe:scale-100"}`}
            />
            <Icon
              name="check"
              size={13}
              className={`absolute inset-0 text-sage transition duration-200 ease-out ${copied ? "opacity-100 motion-safe:scale-100" : "opacity-0 motion-safe:scale-75"}`}
            />
          </span>
          {/* fixed width so the swap never reflows the row */}
          <span className="block min-w-[3.75rem] text-left">{copied ? copy.done : copy.idle}</span>
        </button>
      </div>
      {/* announced once, only when a copy actually lands */}
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? copy.done : ""}
      </span>
    </div>
  );
}
