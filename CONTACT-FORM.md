# Contact form → mail-forwarding endpoint

> **⚠️ The MongoDB plan that used to live in this file is DEAD — do not re-implement it.**
> Both options it described were **EOL'd by MongoDB on 2025-09-30**: the Atlas Data API
> and Atlas App Services HTTPS endpoints no longer exist as products. Any doc, comment,
> or commit that references `NEXT_PUBLIC_CONTACT_API_KEY` / `DATA_SOURCE` / `DB` /
> `COLLECTION` predates this rewrite (2026-07-19) and describes deleted code.

The `/request` form is one email field. The owner answers every submission **by hand**.
Submissions land in the owner's inbox, and the owner replies personally by email (the canned
reply lives in the voice-backend mirror at `docs/REQUEST-REPLY.md`). That is the whole
system: no database, and nothing to poll.

## What it requests (changed 2026-07-20)

The form asks for **the voice**, not the build. It came off the page on 2026-07-19
because the image was public and the one-liner was live, so the page had nothing left to
ask for.

The product decision behind it changed that: **the image that ships becomes the BYO edition**
(bring your own voice). It carries the engine and no voice. The Studio takes one clip, 3 to
40 s, from whoever runs it, and re-anchors all eight moods to that. That edition is not out
yet, which is what the deploy order below is about.

The voice on the site is the owner's own recordings, and it is **not** in the BYO download,
so the ask is real again. Beat 02 of `/request` is that ask, and today it is the only carrier
of the BYO fact on the page.

**The `Voice` requirements row does not exist.** The plan gave beat 01's requirements sheet
one quiet row for it (`Voice / Your own clip, 3 to 40 seconds`), and nobody wrote the row.
`contact.setup.requirements.rows` in `lib/content.ts` holds OS, Processor, Memory, Graphics
and Storage only, and `app/request/page.tsx` renders those five and nothing else. The
comments around that array still describe the row in the present tense, and so did this file
until 2026-07-25. Add the row, or drop the plan. Do not trust a document that says the row is
there.

`REQUEST-REPLY.md` in the WSL backend is still the old canned reply. It hands over the
install one-liner, which now answers a question nobody asks here. **Rewrite it for a voice
request before the first submission lands.**

### Deploy order (do not get this wrong)

`irm https://melspeech.com/get | iex` currently pulls the **voice-baked** image, which speaks as
soon as it starts. Beat 02 asks the visitor to request a voice by email, and that ask fits
the BYO image only. **Ship the BYO image first, then the site**, or hold both. The same gate
holds the `Voice` row, if somebody adds it.

## The constraint (unchanged)

Mel is a **static export** (`next.config.mjs` → `output: "export"`) that nginx serves.
The container only serves files: **no server and no serverless function runs at run time**.
So the form cannot run server code on submit. It POSTs **directly from the
browser** to a mail-forwarding form endpoint (Formspree-class). That maps exactly onto
manual fulfillment: email in inbox, no console to poll.

## The wiring

- `lib/contact.ts` — POSTs `{email, source}` as JSON to `NEXT_PUBLIC_CONTACT_ENDPOINT`
  with an `Accept: application/json` header (without it, Formspree-class services answer
  with an HTML redirect). `source` is the origin that submitted it, so the owner can tell the
  public site from an image-bundled copy.
- `components/contact/ContactForm.tsx` — the UI, client-side email validation, and the
  `company` honeypot (off-screen field; a filled honeypot pretends success and sends
  nothing).
- `components/contact/MessageForm.tsx` — **the second form** (2026-07-26), on its own page at
  `/contact`: Name, Email, Message, Send. Same endpoint, same inbox, same honeypot and the
  same fail-loud behaviour. It POSTs `{name, email, message, source}`; `ContactDoc` already
  allowed the two extra keys. Copy lives in `contactPage` in `lib/content.ts`.
- **`source` now carries the path**, not a hardcoded `/request`, so the inbox can tell a
  voice request from a general message.
- `/contact` is **not linked** from the nav or the footer. It is in the sitemap and reachable
  by URL. Link it from one of those two when the owner decides which.
- **Unconfigured builds fail loudly.** If `NEXT_PUBLIC_CONTACT_ENDPOINT` is empty,
  `submitContact` throws and the form shows the error branch with the direct-email
  fallback. Nothing simulates success, because an unconfigured build must not swallow a
  real request. (A fake-success branch existed before 2026-07-19. We deleted it.)

## Configure it

Copy `.env.example` → `.env.local` (gitignored) and set the single var:

```
NEXT_PUBLIC_CONTACT_ENDPOINT=https://formspree.io/f/<form-id>
```

It is `NEXT_PUBLIC_*`, so Next **inlines it into the client bundle at build time**. To
change it, rebuild or restart the dev server. The value is **public**, which is fine: a form
endpoint exists to accept public POSTs.

## Pick the service and its settings

- **No domain allowlist.** The Docker image (`wuwwa/mel`) bundles this site, so a copy
  of `/request` runs on every recipient's machine and POSTs from
  `http://localhost:8080` — not from the public origin. Pick a service or tier that accepts
  submissions from any origin, or leave its domain restriction OFF. (If a restriction is
  ever forced on, the bundled copy's form fails into the direct-email fallback — degraded
  but honest.)
- **Spam**: the honeypot plus the service's own filter is the floor. Volume is tiny by
  design (manual fulfillment); revisit only if real spam shows up in the inbox.
- **Validation**: the client checks the email shape, but a browser can bypass it — the
  inbox is the final filter, which manual fulfillment absorbs.

## Deploy note

The deploy builds from the local checkout and `.dockerignore` does **not** exclude
`.env.local`, so keep `.env.local` present locally when building for deploy (or move the
var to a build arg / secret). Same for the backend's image bundle: the export synced into
`~/csm-streaming/web/` must come from a build that had the endpoint set, or every
recipient's bundled form lands in the error branch.
