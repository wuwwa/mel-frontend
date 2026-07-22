# mel-frontend

The landing & showcase site for **Iris**, a fully on-device, voice-cloning text-to-speech
engine. Mel is an ad for the engine, not a technical demo: a single-page experience where
pressing the orb makes one voice answer in one of eight registers.

Built with **Next.js 15** (App Router, static export), **TypeScript** (strict), and
**Tailwind CSS v4**.

## Running it

```bash
npm install
npm run dev      # local dev server on http://localhost:3000
npm run build    # type-checks and emits the static site to ./out
```

`npm run build` writes the static export to `out/`. Serve it with any static file server,
e.g. `npx serve out`.

## Try the voice engine

The site's **Request** page links a one-command installer (`/get` and `/get.sh`) that pulls
the Iris engine's Docker image so you can run it on your own machine. See the requirements
before installing.

## Layout

- `app/` — routes (`/`, `/how-it-works`) and per-page metadata
- `components/` — `home/` (hero, orb player), the `subpage/` kit, shared `primitives/`
- `lib/` — all copy/data (`content.ts`), asset plumbing (`assets.ts`), the ocean shader
- `public/` — fonts, images, audio clips, and the installer scripts
- `scripts/` — build/verify tooling and the audio-clip generation pipeline
- `SKILL.md` — the design system: tokens, layout conventions, component kit, page recipes

## Deploy

Containerized (`Dockerfile` + `nginx.conf`) and deployed to fly.io (`fly.toml`).
See `DEPLOY.md`.
