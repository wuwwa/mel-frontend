# Contact form → mail-forwarding endpoint

> **⚠️ The MongoDB plan that used to live in this file is DEAD — do not re-implement it.**
> Both options it described were **EOL'd by MongoDB on 2025-09-30**: the Atlas Data API
> and Atlas App Services HTTPS endpoints no longer exist as products. Any doc, comment,
> or commit that references `NEXT_PUBLIC_CONTACT_API_KEY` / `DATA_SOURCE` / `DB` /
> `COLLECTION` predates this rewrite (2026-07-19) and describes deleted code.

The `/request` form is one email field. Submissions are fulfilled **manually**: they land
in the owner's inbox, and the owner replies personally by email (the canned reply lives in
the voice-backend mirror at `docs/REQUEST-REPLY.md`). That is the whole system — there is
no database, and nothing to poll.

## What it requests (changed 2026-07-20)

The form asks for **the voice**, not the build. It was cut from the page on 2026-07-19
because the image was public and the one-liner was live, so there was nothing left to
request. That changed with the product decision behind it: **the image that ships is the
BYO edition** (bring your own voice). It carries the engine and no voice; the Studio takes
one clip, 3 to 40 s, from whoever is running it and re-anchors all eight moods to that. The
voice heard on the site is the owner's own recordings and is **not** in the download, so
there is a real ask again. Beat 02 of `/request` is that ask; the BYO fact itself is stated
only by one row in the requirements sheet (`Voice / Your own clip, 3 to 40 seconds`).

`REQUEST-REPLY.md` in the WSL backend is still the old canned reply — it hands over the
install one-liner, which is now the answer to a question nobody is asking here. **It needs
rewriting for a voice request before the first submission lands.**

### Deploy ordering (do not get this wrong)

`irm mel-voice.fly.dev/get | iex` currently pulls the **voice-baked** image. Until the BYO
image is what that command pulls, the `Voice` requirements row and beat 02 describe a build
the reader cannot get. **Ship the BYO image first, then the site**, or hold both.

## The constraint (unchanged)

Mel is a **static export** (`next.config.mjs` → `output: "export"`) served by nginx.
There is **no server and no serverless function at runtime** — the container just serves
files. So the form cannot run server code on submit; it POSTs **directly from the
browser** to a mail-forwarding form endpoint (Formspree-class). That maps exactly onto
manual fulfillment: email in inbox, no console to poll.

## How it's wired

- `lib/contact.ts` — POSTs `{email, source}` as JSON to `NEXT_PUBLIC_CONTACT_ENDPOINT`
  with an `Accept: application/json` header (without it, Formspree-class services answer
  with an HTML redirect). `source` is the submitting origin, so the owner can tell the
  public site from an image-bundled copy.
- `components/contact/ContactForm.tsx` — the UI, client-side email validation, and the
  `company` honeypot (off-screen field; a filled honeypot pretends success and sends
  nothing).
- **Unconfigured builds fail loudly.** If `NEXT_PUBLIC_CONTACT_ENDPOINT` is empty,
  `submitContact` throws and the form shows the error branch with the direct-email
  fallback. There is no simulated success — an unconfigured build must not swallow a
  real request. (A fake-success branch existed before 2026-07-19; it's gone.)

## Configure it

Copy `.env.example` → `.env.local` (gitignored) and set the single var:

```
NEXT_PUBLIC_CONTACT_ENDPOINT=https://formspree.io/f/<form-id>
```

It is `NEXT_PUBLIC_*`, so Next **inlines it into the client bundle at build time** — a
rebuild or dev-server restart is required for changes, and the value is **public** (fine:
a form endpoint exists to accept public POSTs).

## Choosing the service / settings

- **No domain allowlist.** The Docker image (`wuwwa/mel`) bundles this site, so a copy
  of `/request` runs on every recipient's machine and POSTs from
  `http://localhost:8080` — not from the public origin. Pick a service/tier that accepts
  submissions from any origin, or leave its domain restriction OFF. (If a restriction is
  ever forced on, the bundled copy's form fails into the direct-email fallback — degraded
  but honest.)
- **Spam**: the honeypot plus the service's own filtering is the floor. Volume is tiny by
  design (manual fulfillment); revisit only if real spam shows up in the inbox.
- **Validation**: the client checks the email shape, but a browser can bypass it — the
  inbox is the final filter, which manual fulfillment absorbs.

## Deploy note

The deploy builds from the local checkout and `.dockerignore` does **not** exclude
`.env.local`, so keep `.env.local` present locally when building for deploy (or move the
var to a build arg / secret). Same for the backend's image bundle: the export synced into
`~/csm-streaming/web/` must come from a build that had the endpoint set, or every
recipient's bundled form lands in the error branch.
