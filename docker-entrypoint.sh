#!/bin/sh
# Start the form API, then nginx in the foreground.
#
# The site is static; the API exists only so form submissions can reach MongoDB without a
# database credential being shipped to the browser. Two processes in one container is a
# deliberate trade: the alternative is a second fly app for one endpoint that runs a few
# times a day.
set -eu

# Drop the API to the unprivileged `node` user (uid 1000, already in node:22-alpine).
# It is the one process here that parses bytes from the public internet, and it does not
# need to write anything — least of all /usr/share/nginx/html, which is this container's
# live docroot AND the source of get.ps1 / get.sh, the two files the site serves for
# visitors to pipe into `iex` and `sh`. Root is not required to open a loopback port above
# 1024, so this costs nothing. (nginx's master still needs root to bind 8080 and to spawn
# its own unprivileged workers.)
su-exec node node /srv/form-api/index.mjs &
API_PID=$!

nginx -g 'daemon off;' &
NGINX_PID=$!

term() { kill "$API_PID" "$NGINX_PID" 2>/dev/null || true; exit 0; }
trap term TERM INT

# If EITHER dies, bring the container down rather than serve a site whose forms silently
# 502; fly restarts it, and a crash-loop is visible where a half-dead container is not.
#
# Polled, NOT `wait -n`: this is busybox ash (node:22-alpine has no bash), where `wait -n`
# does not exist. The original line was `wait -n … || wait "$API_PID" "$NGINX_PID"`, and the
# fallback waits for BOTH — so a dead API left nginx serving a site whose forms were broken,
# which is exactly the state this block was written to prevent.
while kill -0 "$API_PID" 2>/dev/null && kill -0 "$NGINX_PID" 2>/dev/null; do
  sleep 5
done
echo "[entrypoint] a child exited — stopping the container" >&2
kill "$API_PID" "$NGINX_PID" 2>/dev/null || true
exit 1
