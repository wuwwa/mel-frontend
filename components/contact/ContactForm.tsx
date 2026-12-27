"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { contact, site } from "@/lib/content";
import { submitContact } from "@/lib/contact";

const f = contact.form;
// Deliberately permissive, real addresses vary; this catches typos, not edge cases.
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Status = "idle" | "submitting" | "sent" | "error";
type Errors = { email?: string };

/** The band's one type size, shared by the field and the sent line. Identical to the install
 *  command's clamp (CommandLine) — that identity is the whole point of the treatment. */
const BAND_TYPE: CSSProperties = { fontSize: "clamp(0.9375rem, 2vw, 1.75rem)" };

/**
 * The /request form. UNPARKED 2026-07-20 with a new subject: it no longer asks for the build
 * (that is a public one-liner and needs no asking), it asks for the voice heard on this site,
 * which the BYO image does not carry. Logic is the 2026-07-19 form unchanged — one email
 * field, honeypot, permissive validation, submitContact to a mail-forwarding endpoint, manual
 * fulfillment by reply. Unconfigured builds throw, so the error branch and its direct-email
 * fallback are load-bearing, not decorative. Copy in lib/content.ts contact.form.
 *
 * WHAT CHANGED IS THE DRESS. The field now sits in the SAME FRAME as the install command in
 * beat 01: two drawn hairlines, the same clamp type size, the same bottom-right control slot,
 * the same .cmd-rule draw-in (it hangs off the .reveal.visible class the Reveal primitive
 * already sets, so no second observer and reduced-motion is handled in globals.css). The page
 * then reads as one armature used twice: a line you copy out of, a line you type into. The
 * label-above-a-hairline-input version it replaces was correct and quiet, and it also made the
 * form look like a newsletter signup pasted under a poster.
 *
 * The frame lights on focus-within (rules white/25 → white/50) instead of the field carrying
 * its own border. That keeps one rule per edge — a bordered input inside a ruled band is two
 * frames around one thing — and gives the field a focus indicator beyond the text caret.
 *
 * The sent state REPLACES THE FIELD IN PLACE, keeping the band and its rules, so the answer
 * arrives where the question was typed and the page does not jump.
 */
export function ContactForm() {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState(""); // honeypot, humans never fill this
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>("idle");

  function validate(): boolean {
    const e: Errors = {};
    if (!emailRe.test(email.trim())) e.email = f.vEmail;
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (status === "submitting") return;
    // Honeypot tripped: pretend success, send nothing.
    if (company) { setStatus("sent"); return; }
    if (!validate()) return;
    setStatus("submitting");
    try {
      await submitContact({ email: email.trim() });
      setStatus("sent");
    } catch (err) {
      console.error("[contact] submit failed:", err);
      setStatus("error");
    }
  }

  const sent = status === "sent";

  return (
    <div>
      <form onSubmit={onSubmit} noValidate>
        {/* the band: same construction as CommandLine, so the two beats share one frame */}
        <div className="group relative py-7 lg:py-8">
          <span
            aria-hidden
            className="cmd-rule absolute inset-x-0 top-0 block h-px bg-white/25 transition-colors group-focus-within:bg-white/50"
          />
          <span
            aria-hidden
            className="cmd-rule cmd-rule--b absolute inset-x-0 bottom-0 block h-px bg-white/25 transition-colors group-focus-within:bg-white/50"
          />

          {sent ? (
            // The answer lands in the field's own slot, at the field's own size.
            <p className="font-mono leading-[1.1] tracking-[-0.02em] text-white" style={BAND_TYPE}>
              {f.sentTitle}
            </p>
          ) : (
            <>
              <label htmlFor="cf-email" className="sr-only">{f.email}</label>
              <input
                id="cf-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder={f.placeholder}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "cf-email-err" : undefined}
                className="w-full bg-transparent font-mono leading-[1.1] tracking-[-0.02em] text-white outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ember placeholder:text-white/25 [font-variant-ligatures:none]"
                style={BAND_TYPE}
              />
              {/* the control slot beat 01 fills with COPY */}
              <div className="mt-5 flex justify-end">
                <button
                  type="submit"
                  disabled={status === "submitting"}
                  className="bg-white px-6 py-3 font-mono text-[12px] uppercase tracking-[0.12em] text-night transition hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ember disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {status === "submitting" ? f.sending : f.submit}
                </button>
              </div>
            </>
          )}
        </div>

        {/* honeypot, off-screen, not tabbable, ignored by humans; bots fill it */}
        <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
          <label htmlFor="cf-company">Company</label>
          <input id="cf-company" name="company" type="text" tabIndex={-1} autoComplete="off"
            value={company} onChange={(e) => setCompany(e.target.value)} />
        </div>
      </form>

      {/* Everything under the band shares the disclaimer's scale in beat 01: this is the slot
          that beat holds for the note about the line above it. */}
      <div aria-live="polite" className="mt-6 max-w-[52ch] space-y-2 text-[12px] leading-relaxed">
        {errors.email && !sent && (
          <p id="cf-email-err" className="text-ember">{errors.email}</p>
        )}
        {/* The standing promise: shown until a request actually lands, then `sentBody` says the
            same thing in the past tense, so the page never prints it twice. */}
        {!sent && <p className="text-white/55">{f.note}</p>}
        {sent && <p className="text-white/55">{f.sentBody}</p>}
        {status === "error" && (
          <p className="text-white/55">
            {f.errorLead}{" "}
            <a href={site.contactMailto} className="text-white underline underline-offset-4 transition hover:text-white/70">
              {site.contactEmail}
            </a>.
          </p>
        )}
      </div>
    </div>
  );
}
