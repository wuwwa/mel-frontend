# Mel — showcase site for the Iris voice engine

Mel is a text-to-speech engine that runs locally. It is CSM-1B with a pile of augments around
it. One short clip gives it a reference voice, and it speaks with a range of expression.

This repository holds **the website**, not the engine. The site is live at
https://melspeech.com. It is a Next.js 15 static export. It plays recorded clips; it runs no
inference.

## Install Mel

The engine ships as one Docker image. Run one command.

**Windows** — open PowerShell from the Start Menu, then run:

```
irm https://melspeech.com/get | iex
```

**Linux** — run:

```
curl -fsSL https://melspeech.com/get.sh | sh
```

The installer shows the cost and asks before it downloads anything. It then starts the
engine, opens the studio, and attaches a dashboard.

### Before you install

Read these numbers first. Three of the rows below stop the installer: no NVIDIA GPU, GPU
memory below 10 GB, and macOS. For GPU memory below 12 GB, an old driver, low RAM or low
disk, the installer prints a warning and continues. Check those four yourself.

| | |
|---|---|
| GPU | NVIDIA, 12 GB VRAM. Mel does not run on AMD, on Intel, or on a CPU. |
| Driver | 551.61 or newer on Windows, 550.54 or newer on Linux. The engine needs CUDA 12.4. |
| Disk | 12 GB to download, 31 GB unpacked. Keep 35 GB free. |
| RAM | 16 GB. |
| System | Windows or Linux. **macOS cannot run Mel** — Docker on macOS reaches no NVIDIA GPU. |
| Voice | Your own clip, 3 to 40 seconds, plus its transcript. |

The first start warms the voice model for about 8 minutes. That happens once.

To remove Mel completely, run the two commands below.

**If you installed a voice, keep your clip and its transcript first. These commands delete
the container, and the voice is in the container.** With the clip you can install the voice
again.

```
docker rm -f iris-voice
docker rmi wuwwa/mel:latest
```

## Work on the site

```
npm ci
npx next dev            # http://localhost:3000
npx tsc --noEmit        # fast type check while you edit
npm run build           # type-checks and writes the static site to ./out
node scripts/verify.mjs # post-build checks
```

Run **one** dev server at a time, and never run `npx next build` directly. Both share the
`.next` cache with the dev server and corrupt it. `npm run build` guards against this; the
raw command does not.

The build downloads the fonts (Inter, Geist Mono, Newsreader, all SIL OFL) from Google Fonts
through `next/font`, so it needs network access. The site then serves them itself.

## Where things are

| File | What it holds |
|---|---|
| `SKILL.md` | The design system: tokens, type, layout, components. Read it before you change the look. |
| `lib/content.ts` | All copy and data. Edit copy here, not in components. |
| `app/fonts.ts` | The three typefaces. |
| `DEPLOY.md` | How to deploy the site to fly.io. |
| `CONTACT-FORM.md` | How the contact forms reach the owner. |
| `public/get.ps1`, `public/get.sh` | The installers that the two commands above download. |

## House style

Text that a stranger reads on a machine we cannot see follows ASD-STE100 Simplified Technical
English: the installers, the CLI and error messages, and these documents.

The site's own copy in `lib/content.ts` is outside that rule. Its register is a deliberate
choice, so do not rewrite it to the standard.
