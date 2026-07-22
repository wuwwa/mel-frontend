# Mel — static showcase site, served on fly.io.
#
# fly.io runs a container, not a native static host, so this image builds the
# Next.js static export (output:"export" → ./out) and serves it with nginx.
#
# Two-stage: a Node builder produces ./out, then a tiny nginx:alpine serves it.
# The build runs INSIDE the image so `fly deploy` from a clean checkout is fully
# reproducible (no dependence on a locally-built out/). The site has zero runtime
# server logic — all clips + assets are static files.
#
# NOTE: assets must be self-hosted (lib/assets.ts SELF_HOST=true + public/fonts +
# public/assets populated via scripts/download-assets.mjs) BEFORE deploying — the
# image carries only what's in the repo, it cannot reach giga.ai at runtime.

# ---- stage 1: build the static export ----
FROM node:22-alpine AS builder
WORKDIR /app

# Install deps against the lockfile (cached unless package*.json change).
COPY package.json package-lock.json ./
RUN npm ci

# Build. FORCE_BUILD=1 because no dev server runs in the image (the build.mjs
# preflight guard only matters on a dev machine). build.mjs emits ./out and
# strips the dev-only /voices-lab route from the export.
COPY . .
RUN FORCE_BUILD=1 npm run build

# ---- stage 2: serve ----
FROM nginx:alpine AS runner
# Listen on 8080 to match fly.toml internal_port (non-root-friendly).
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/out /usr/share/nginx/html
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
