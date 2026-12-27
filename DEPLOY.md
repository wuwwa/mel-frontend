# Deploy Mel to fly.io

Mel is a Next.js 15 **static export** (`output: "export"` writes `./out`). fly.io runs it as a
container. nginx serves the export. A small Node service in `server/` takes the contact
form's `POST /api/contact`.

The site also serves the installers at `/get` and `/get.sh`. Those two URLs are the product
entry point, so a deploy that breaks them breaks the install for everybody.

## Facts this file depends on

Check these against the repo before you trust a step.

| | | Where |
|---|---|---|
| App name | `mel-voice` | `fly.toml` |
| Live host | `https://melspeech.com` (also `https://mel-voice.fly.dev`) | `lib/content.ts` `site.url` |
| Port | 8080 | `fly.toml`, `Dockerfile`, `nginx.conf` |
| Form secret | `MONGODB_URI`, a fly secret read only by `server/` | `fly secrets list` |

Every asset is in the repo: fonts come through `next/font` at build time, and images, video
and audio are under `public/`. The image needs no other host at run time.

## One-time setup

1. Install flyctl and log in with `fly auth login`. See https://fly.io/docs/flyctl/install/.
2. Create the app. The name must match `app` in `fly.toml`:
   ```
   fly launch --no-deploy --copy-config --name mel-voice
   ```

## Each deploy

### 1. Build clean, and check it

Stop every dev server first. `npm run build` refuses to run while one is up.

```
npm ci
npx tsc --noEmit
npm run build
node scripts/verify.mjs  # source hygiene, media paths, routes, SEO heads
```

Serve `out/` (`npx serve out`) and click through it in a real browser. Every clip must play
with no 404 in the network tab. A headless browser blocks audio autoplay.

### 2. Deploy

```
fly deploy --ha=false
```

`--ha=false` keeps it to one machine. The Dockerfile runs `npm ci` and `npm run build` inside
the image (the build needs network access for the fonts), then serves `out/` with nginx on
port 8080. A machine that reads `stopped` at rest is normal: `fly.toml` scales to zero.

### 3. Check it live

```
curl -I  https://melspeech.com              # 200, over HTTPS
curl -s  https://melspeech.com/robots.txt
curl -s  https://melspeech.com/sitemap.xml
curl -s  https://melspeech.com/get    | head -3   # get.ps1, as text/plain
curl -s  https://melspeech.com/get.sh | head -3   # get.sh
```

The two installer URLs must return the script itself. If either returns HTML, nginx serves
the 404 page and every new install fails at the first command.

Last, click through the live site in a real browser.

## Change the domain

1. Add a certificate for each name: `fly certs add <domain>`.
2. Read the addresses with `fly ips list`. Add an A record (v4) and an AAAA record (v6) at
   the registrar, and a CNAME from `www` to `mel-voice.fly.dev`.
3. Wait for `fly certs check <domain>` to pass, then open the site and both installer URLs.
4. **Only after the domain serves the site**, change `site.url` in `lib/content.ts`, the
   install command in `lib/content.ts` and `README.md`, and the install lines in
   `public/get.sh` and `public/get.ps1`. Then `git grep -n "<old domain>"` for the rest.
   The canonical URL, the OG tags and the sitemap all come from `site.url`.

## Gotchas

- **Never run `next build` while `next dev` is live.** It corrupts the dev server, which
  then throws `Cannot find module './NNN.js'` with a 500. Recover with `npm run dev:fresh`.
- **The image carries only what the repo carries.** If a file is in `public/` on your disk
  but not in git, production does not have it.
- **`NEXT_PUBLIC_*` values are public.** The build puts them into the JS bundle. The
  database credential stays in the `MONGODB_URI` fly secret.
