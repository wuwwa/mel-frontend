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
# Every asset is in the repo (public/), and next/font downloads the OFL fonts from
# Google Fonts during `npm run build`, so this stage needs network access; the image
# itself contacts no other host at run time.

# ---- stage 1: build the static export ----
FROM node:22-alpine AS builder
WORKDIR /app

# Install deps against the lockfile (cached unless package*.json change).
COPY package.json package-lock.json ./
RUN npm ci

# Build. FORCE_BUILD=1 because no dev server runs in the image (the build.mjs
# preflight guard only matters on a dev machine). build.mjs emits ./out.
# NEXT_PUBLIC_MEL_BACKEND: the HOSTED /studio drives the visitor's OWN local engine —
# the installer publishes it on 127.0.0.1:8080 (the console also scans 8081–8083), and
# the engine's CORS default admits this site's origin. The Docker-bundled studio is a
# separate build (build-bundled.mjs) with the var EMPTY (same-origin); do not copy this
# value there.
COPY . .
# NEXT_PUBLIC_CONTACT_ENDPOINT is a same-origin PATH, not a secret and not a third-party URL:
# the form POSTs to this image's own /api/contact, which nginx proxies to the Node service in
# server/. The database credential lives in MONGODB_URI, a RUNTIME fly secret that only that
# service ever sees — it must never become a NEXT_PUBLIC_* value, because those are inlined
# into the JS bundle and are readable by anyone who opens devtools.
RUN FORCE_BUILD=1 \
    NEXT_PUBLIC_MEL_BACKEND=http://localhost:8080 \
    NEXT_PUBLIC_CONTACT_ENDPOINT=/api/contact \
    npm run build

# ---- stage 2: the form API's dependencies ----
# Installed in their own stage so the mongodb driver never enters the site build, and so a
# change to the site does not reinstall it.
FROM node:22-alpine AS api-deps
WORKDIR /srv/form-api
# LOCKFILE + `npm ci`, matching stage 1 and what .dockerignore already claims this build
# does ("ship only source + lockfile"). It was `COPY server/package.json` + `npm install`
# against a floating "^6.12.0" with no lockfile at all, which meant every deploy re-resolved
# the driver and its whole transitive tree to whatever npm served that day — the range had
# already drifted to 6.21.0 — with no integrity hashes and nothing in the git history to say
# so. Two deploys of the same commit could ship different code, and the code in question runs
# in the one process holding MONGODB_URI. `npm ci` installs exactly the locked tree and
# verifies each tarball's sha512.
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# ---- stage 3: serve ----
# node:22-alpine + the nginx package, rather than nginx:alpine, because the image now runs
# two processes: nginx for the static export and the Node service for POST /api/contact.
FROM node:22-alpine AS runner
# su-exec: the entrypoint drops the form API to the unprivileged `node` user. See the note
# there — it is the only process in this image that reads bytes from the public internet,
# and the docroot it must not be able to write also holds the piped installers.
RUN apk add --no-cache nginx su-exec && mkdir -p /run/nginx /usr/share/nginx/html

# Listen on 8080 to match fly.toml internal_port (non-root-friendly).
COPY nginx.conf /etc/nginx/http.d/default.conf
COPY --from=builder /app/out /usr/share/nginx/html
COPY --from=api-deps /srv/form-api/node_modules /srv/form-api/node_modules
COPY server/index.mjs server/package.json /srv/form-api/
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

EXPOSE 8080
CMD ["/docker-entrypoint.sh"]
