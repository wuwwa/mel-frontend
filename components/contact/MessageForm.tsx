"use client";

import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { contactPage, site } from "@/lib/content";
import { submitContact } from "@/lib/contact";

const f = contactPage.form;
// Deliberately permissive, real addresses vary; this catches typos, not edge cases.
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Status = "idle" | "submitting" | "sent" | "error";
type Errors = { name?: string; email?: string; message?: string };

/** One type size for all three fields. Below the install command's clamp on purpose: that
 *  command is a single poster line, and three fields at 28px would run the band down the page
 *  and turn a form into a headline. 15px on phones, 18px from ~1290 up. */
const FIELD_TYPE: CSSProperties = { fontSize: "clamp(0.9375rem, 1.4vw, 1.125rem)" };

/** The sent line takes the install command's own clamp (CommandLine's, exactly). With the
 *  fields gone the band holds one line again, which is the one moment this page speaks at
 *  /request's size. */
const SENT_TYPE: CSSProperties = { fontSize: "clamp(0.9375rem, 2vw, 1.75rem)" };

/** No box, no rule of its own — the band is the frame and the row divider is the separation.
 *  Ligatures off to match every other mono field on the site. */
const FIELD =
  "w-full bg-transparent font-mono leading-[1.35] text-white outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ember placeholder:text-white/25 [font-variant-ligatures:none]";

/**
 * The /contact form: Name, Email, Message, Send (owner, 2026-07-26). Separate component from
 * /request's ContactForm, which stays a single email field asking for one specific thing —
 * see the note on `contactPage` in lib/content.ts for why they are not merged. Shared plumbing
 * only: submitContact, the honeypot, and manual fulfillment by reply. Unconfigured builds
 * throw, so the error branch and its direct-email fallback are load-bearing, not decorative.
 *
 * THE BAND is /request's, unchanged: two drawn hairlines, the same padding, the same
 * bottom-right control slot, the same .cmd-rule draw hanging off the .reveal.visible class the
 * Reveal primitive already sets (no second observer; reduced-motion is handled in globals.css).
 * Three fields sit inside it as a LEDGER, built from /request's requirements sheet: a mono
 * label in a fixed 88px column, the value beside it, rows divided by hairlines. That keeps the
 * site's habit of putting a label beside a value rather than above a boxed input, which is the
 * newsletter-signup shape /request rejected once already.
 *
 *   - Row dividers are white/10, the sheet's weight; the frame stays white/25. The dividers
 *     stay quieter than the frame that holds them.
 *   - The rules DRAW IN SEQUENCE, top to bottom (0 / 90 / 180 / 270 / 360ms) via inline
 *     animation-delay, the technique the roadmap timeline already uses. The band assembles
 *     itself the way a ruled form is ruled. Base state is the finished frame, so no-JS and
 *     reduced-motion simply see it drawn.
 *   - Labels stack ABOVE their field below `sm` only: an 88px column plus a message box inside
 *     327px of phone is not a measure anyone can type a paragraph into.
 *
 * The frame lights on focus-within (rules white/25 → white/50) and the focused row's own label
 * lifts (white/40 → white/70), so the caret is never the only thing saying where you are.
 *
 * The sent state REPLACES THE FIELDS IN PLACE, keeping the band and its rules, so the answer
 * arrives where the message was typed and the page does not jump.
 */
export function MessageForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [company, setCompany] = useState(""); // honeypot, humans never fill this
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>("idle");

  function validate(): boolean {
    const e: Errors = {};
    if (!name.trim()) e.name = f.vName;
    if (!emailRe.test(email.trim())) e.email = f.vEmail;
    if (!message.trim()) e.message = f.vMessage;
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
      await submitContact({ name: name.trim(), email: email.trim(), message: message.trim() });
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
        {/* the band: same construction as CommandLine, so the site has one frame for one line
            you copy out and one sheet you fill in */}
        <div className="group relative py-7 lg:py-8">
          <span
            aria-hidden
            className="cmd-rule absolute inset-x-0 top-0 block h-px bg-white/25 transition-colors group-focus-within:bg-white/50"
          />
          <span
            aria-hidden
            className="cmd-rule absolute inset-x-0 bottom-0 block h-px bg-white/25 transition-colors group-focus-within:bg-white/50"
            style={{ animationDelay: "360ms" }}
          />

          {sent ? (
            // The answer lands in the fields' own slot, at the command's size.
            <p className="font-mono leading-[1.1] tracking-[-0.02em] text-white" style={SENT_TYPE}>
              {f.sentTitle}
            </p>
          ) : (
            <>
              <Row htmlFor="mf-name" label={f.name} className="pb-5">
                <input
                  id="mf-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={!!errors.name}
                  aria-describedby={errors.name ? "mf-name-err" : undefined}
                  className={FIELD}
                  style={FIELD_TYPE}
                />
              </Row>

              <Row htmlFor="mf-email" label={f.email} className="py-5" rule="90ms">
                <input
                  id="mf-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder={f.placeholder}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? "mf-email-err" : undefined}
                  className={FIELD}
                  style={FIELD_TYPE}
                />
              </Row>

              <Row htmlFor="mf-message" label={f.message} className="py-5" rule="180ms" ruleB="270ms" top>
                <textarea
                  id="mf-message"
                  name="message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  aria-invalid={!!errors.message}
                  aria-describedby={errors.message ? "mf-message-err" : undefined}
                  className={`${FIELD} resize-none`}
                  style={FIELD_TYPE}
                />
              </Row>

              {/* the control slot /request fills with COPY */}
              <div className="mt-6 flex justify-end">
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
          <label htmlFor="mf-company">Company</label>
          <input id="mf-company" name="company" type="text" tabIndex={-1} autoComplete="off"
            value={company} onChange={(e) => setCompany(e.target.value)} />
        </div>
      </form>

      {/* Under the band, at the footnote scale /request uses for the note about the thing
          above it. */}
      <div aria-live="polite" className="mt-6 max-w-[52ch] space-y-2 text-[12px] leading-relaxed">
        {!sent && errors.name && <p id="mf-name-err" className="text-ember">{errors.name}</p>}
        {!sent && errors.email && <p id="mf-email-err" className="text-ember">{errors.email}</p>}
        {!sent && errors.message && <p id="mf-message-err" className="text-ember">{errors.message}</p>}
        {/* The standing promise, until a message actually lands; then `sentBody` says the same
            thing in the past tense, so the page never prints it twice. */}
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

/** One ledger row: the requirements sheet's label column, then the field.
 *  `rule` draws a divider along the row's top edge at that animation delay; `top` aligns the
 *  label to the first line of a multi-line field instead of centring it against the box.
 *
 *  `ruleB` closes the row underneath, and only the message row asks for it. A single-line
 *  field shows its own extent — it is one line tall wherever the caret sits — but a boxless
 *  textarea is four lines of nothing, indistinguishable from the empty space around it and
 *  from the name row above. The closing rule is what says "the field is this tall", and it is
 *  the same thing the requirements sheet does: every row there is ruled underneath, last one
 *  included. It also gives the Send button its own compartment inside the frame. */
function Row({
  htmlFor,
  label,
  children,
  className = "",
  rule,
  ruleB,
  top = false,
}: {
  htmlFor: string;
  label: string;
  children: ReactNode;
  className?: string;
  rule?: string;
  ruleB?: string;
  top?: boolean;
}) {
  return (
    <div className={`group/row relative flex flex-col gap-2 sm:flex-row sm:gap-4 ${top ? "sm:items-start" : "sm:items-baseline"} ${className}`}>
      {rule && (
        <span
          aria-hidden
          className="cmd-rule absolute inset-x-0 top-0 block h-px bg-white/10"
          style={{ animationDelay: rule }}
        />
      )}
      {ruleB && (
        <span
          aria-hidden
          className="cmd-rule absolute inset-x-0 bottom-0 block h-px bg-white/10"
          style={{ animationDelay: ruleB }}
        />
      )}
      <label
        htmlFor={htmlFor}
        className={`shrink-0 font-mono text-[11px] text-white/55 transition-colors group-focus-within/row:text-white/70 sm:w-[88px] sm:text-[12px] ${top ? "sm:pt-1" : ""}`}
      >
        {label}
      </label>
      {children}
    </div>
  );
}
