/**
 * Request-form submission (client-side). Mel is a static export (output:"export")
 * served by nginx, there is NO server or serverless function at runtime, so the
 * /request form POSTs straight from the browser to a mail-forwarding form endpoint
 * (Formspree-class; see CONTACT-FORM.md). Submissions land in the owner's inbox and
 * fulfillment is manual: the owner replies personally, by email.
 *
 * NEXT_PUBLIC_CONTACT_ENDPOINT is inlined into the client bundle at build time and is
 * therefore public — which is fine: a form endpoint exists to accept public POSTs.
 */
export type ContactDoc = { email: string; name?: string; message?: string };

const ENDPOINT = process.env.NEXT_PUBLIC_CONTACT_ENDPOINT ?? "";

/** True once an endpoint is configured. Unconfigured builds FAIL LOUDLY on submit. */
export const contactConfigured = ENDPOINT.length > 0;

export async function submitContact(doc: ContactDoc): Promise<void> {
  if (!contactConfigured) {
    // No fake success. An unconfigured build must not swallow a real request — the
    // form's error branch shows the direct-email fallback, which still works.
    throw new Error("Contact endpoint not configured (NEXT_PUBLIC_CONTACT_ENDPOINT).");
  }
  // `source` tells the owner which copy of the site sent it — the public origin or an
  // image-bundled copy on the recipient's own machine (http://localhost:8080) — and, since
  // 2026-07-26, WHICH PAGE: /request asks for the voice on the site, /contact is the general
  // door. The path was hardcoded to "/request" when that was the only form; reading it off
  // the location keeps the inbox able to tell one ask from the other.
  const body = { ...doc, source: `${window.location.origin}${window.location.pathname}` };
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // Without this, Formspree-class endpoints answer with an HTML redirect.
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Submit failed (HTTP ${res.status}). ${detail.slice(0, 300)}`);
  }
}
