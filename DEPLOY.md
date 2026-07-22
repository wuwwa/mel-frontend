# Deploying Mel (fly.io)

Mel is a Next.js 15 **static-export** site (`output: "export"` → `./out`). It plays
pre-recorded clips — no live inference, no runtime server logic. It deploys to **fly.io**
as a container that builds the export and serves it with nginx.

The site is a public ad and serves a third party's media unless assets are self-hosted.
**Always self-host before a public deploy** (step 2). The audio clips are the product and are
already local.

## One-time setup

1. Install + log in: `fly auth login` (https://fly.io/docs/flyctl/install/).
2. Create the app (matches `app = "mel"` in `fly.toml`; pick your region):
   ```
   fly launch --no-deploy --copy-config --name mel
   ```
   (or edit `fly.toml` `app`/`primary_region` to taste.)
3. Register the domain **mel.audio** (it is NOT yet registered — until it is, the canonical /
   OG / sitemap URLs in `lib/content.ts` `site.url` point at a dead host). See step 5.

## Each deploy

### 1. Build clean (locally, for verification)
A `next build` and a live `next dev` corrupt each other's caches, so **stop any `next dev`
server first** (`npm run build` refuses to run while one is up — that guard is intentional).
```
npm run build            # → ./out (also strips any NON_PUBLIC_ROUTES; none right now)
node scripts/verify.mjs  # NUL corruption / asset hygiene / route + SEO completeness
```

### 2. Self-host assets (drop the giga.ai dependency)
The site hotlinks fonts + the hero image + the footer-ambient video from giga.ai by default.
Mirror them into `public/` and flip the switch. Run on a machine with open network access.
```
node scripts/download-assets.mjs --fonts   # mirrors fonts→public/fonts, images/video→public/, rewrites globals.css font URLs
# set SELF_HOST = true in lib/assets.ts
npm run build                              # rebuild against the local assets
grep -rl "giga.ai" out/ && echo "STILL HOTLINKING — investigate" || echo "no giga.ai hotlinks"
```
Then click through `npx serve out` in a **real browser**: Emilio serif headlines render, the
hero + footer video load locally, every mood/greeting/longform/memory clip plays (no 404s in
the network tab — audio autoplay needs a real browser, headless blocks it).

> `.gitignore` ignores `public/*` then re-includes the originals (`public/audio`, `public/og`,
> `public/fonts`, `public/assets`). After mirroring, `git status` should show the new
> `public/fonts/` + `public/assets/` files as additions — commit them, or the deploy ships
> without them.

### 3. Deploy
```
fly deploy
```
The Dockerfile runs `npm ci && FORCE_BUILD=1 npm run build` inside the image and serves `out/`
with nginx on port 8080 (matches `fly.toml internal_port`). First, smoke-test the fly URL:
```
fly open                 # opens https://<app>.fly.dev
```
Click through on a real browser. If you launch on the `*.fly.dev` URL before mel.audio is live,
temporarily set `site.url` to that URL so the SEO heads aren't lying, then flip back at cutover.

### 4. Verify live
```
curl -I https://<app>.fly.dev            # 200, HTTPS
curl -s https://<app>.fly.dev/robots.txt
curl -s https://<app>.fly.dev/sitemap.xml
curl -sI https://<app>.fly.dev/voices | head -1       # expect 404 (route retired 2026-07-03)
```

### 5. Custom domain (mel.audio)
```
fly certs add mel.audio
fly certs add www.mel.audio
fly ips list                 # the A (v4) / AAAA (v6) to point DNS at
```
At your registrar, add the A + AAAA records fly prints (or a CNAME to `<app>.fly.dev` for
`www`), then:
```
fly certs check mel.audio    # wait for the cert to go green
```
Confirm `site.url = "https://mel.audio"` in `lib/content.ts` (it already is), rebuild + redeploy
so canonical/OG/sitemap match the live host.

## Gotchas
- **Never `next build` while `next dev` is live** — corrupts the dev server (`Cannot find module './NNN.js'` 500). Recover with `npm run dev:fresh`.
- **The image carries only what's in the repo** — it cannot reach giga.ai at runtime. Skipping the self-host step ships broken fonts/images.
- RESOLVED 2026-07-03: the YouTube-backdrop question is gone. `/voices` and `/voices-lab` were retired and the ocean is generated in-house on the homepage hero (`HeroOcean.tsx`); no third-party embeds remain.
