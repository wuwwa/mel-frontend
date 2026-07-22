#!/bin/sh
# Mel - one command: install, start, watch.  (Linux, NVIDIA GPU)
#
#     curl -fsSL mel-voice.fly.dev/get.sh | sh
#
# Mel runs inside Docker; this script only starts Mel, opens the studio, and attaches
# the live dashboard. Everything stays on this machine. Needs an NVIDIA GPU with
# nvidia-container-toolkit configured. Windows: irm mel-voice.fly.dev/get | iex
#
# ASCII only, and POSIX sh only - this is piped to `sh`, which is dash on Debian and
# Ubuntu. No bashisms: no [[, no arrays, and no /dev/tcp (that one shipped, and since
# dash has no /dev/tcp the probe failed every time, so the port scan always "found"
# 8080 free and handed an occupied port to docker run).
#
# Source: the Mel site repo, public/get.sh. Canonical commands: docs/INSTALL-MEL.md.
set -u
NAME=iris-voice
IMAGE=${MEL_IMAGE:-wuwwa/mel:latest}   # MEL_IMAGE: owner-side override for testing a local build
PORTS="8080 8081 8082 8083"
DISK_NEEDED_GB=35                      # ~12 GB pulled, ~31 GB unpacked, plus room to run

say()  { printf '  %s\n' "$1"; }
note() { printf '  %s\n' "$1"; }

printf '\n  Mel installer\n'
note "On-device voice engine. Runs locally in Docker; no data leaves this machine."
printf '\n'

# Macs cannot run Mel at all: the engine is CUDA, and no Mac has an NVIDIA GPU that
# Docker can reach. Saying so here costs a second. Finding out afterwards cost a 12 GB
# download and an error message about drivers that do not exist on the machine.
if [ "$(uname -s 2>/dev/null)" = "Darwin" ]; then
  say "Error: macOS is not supported. Mel requires an NVIDIA GPU, which Docker on"
  say "macOS cannot access."
  note "Supported platforms: Windows or Linux with an NVIDIA GPU (about 12 GB of VRAM)."
  exit 1
fi

command -v docker >/dev/null 2>&1 || {
  say "Docker is not installed. Mel runs as a Docker container."
  note "https://docs.docker.com/get-docker/  (Linux also requires the NVIDIA Container Toolkit)"
  exit 1
}
docker info >/dev/null 2>&1 || {
  say "The Docker Engine is not running."
  note "Start it (open Docker Desktop, or: sudo service docker start), then run this command again."
  exit 1
}

if [ "$(docker ps -a --filter "name=^/${NAME}$" --format '{{.Names}}')" = "$NAME" ]; then
  say "Found an existing Mel container. Starting it."
  docker start "$NAME" >/dev/null 2>&1 || {
    say "Error: the existing container failed to start."
    note "This is usually a GPU or driver issue. Check the NVIDIA driver, then inspect: docker logs $NAME"
    exit 1
  }
  PORT=$(docker port "$NAME" 8080 2>/dev/null | head -1 | awk -F: '{print $NF}')
  PORT=${PORT:-8080}
else
  # Refuse a non-NVIDIA box before the 12 GB pull, mirroring get.ps1's pre-check. Confident
  # negative only: if lspci enumerates display controllers and none are NVIDIA, stop; if
  # lspci is missing or silent (a container, an odd VM, passthrough), say nothing and carry
  # on - a false refusal turns a working machine away, which is worse than a late error.
  if [ -z "${MEL_SKIP_GPU_CHECK:-}" ] && command -v lspci >/dev/null 2>&1; then
    gpus=$(lspci 2>/dev/null | grep -Ei 'vga|3d controller|display' || true)
    if [ -n "$gpus" ] && ! printf '%s' "$gpus" | grep -qi nvidia; then
      say "No NVIDIA GPU detected. Mel requires one and cannot continue."
      note "Detected: $(printf '%s' "$gpus" | sed 's/^[^ ]* //' | tr '\n' ' ')"
      note "Requirements: an NVIDIA GPU with about 12 GB of VRAM. AMD and Intel GPUs are not"
      note "supported, and there is no CPU fallback."
      note "If this detection is wrong (an eGPU, or passthrough lspci cannot see), set"
      note "MEL_SKIP_GPU_CHECK=1 and run this command again."
      exit 1
    fi
  fi

  if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
    # Advisory, never a block: the number is Docker's storage directory, and on a machine
    # that moved it we may well be reading the wrong filesystem. Better to warn on a guess
    # than to refuse a machine that has the room.
    root=$(docker info --format '{{.DockerRootDir}}' 2>/dev/null)
    free=$(df -Pk "${root:-/var/lib/docker}" 2>/dev/null || df -Pk / 2>/dev/null)
    free=$(printf '%s' "$free" | awk 'NR==2 {printf "%d", $4/1048576}')
    if [ -n "${free:-}" ] && [ "$free" -lt "$DISK_NEEDED_GB" ] 2>/dev/null; then
      say "Low disk space: ${free} GB free where Docker stores images; the install needs about ${DISK_NEEDED_GB} GB."
      note "Free up space and run this command again, or the download may fail partway through."
      printf '\n'
    fi
    say "Pulling $IMAGE (about 12 GB download, about 31 GB on disk)."
    note "This may take a while. An interrupted download resumes on the next run."
    printf '\n'
    docker pull "$IMAGE" || {
      say "Error: image pull failed."
      note "'not found': the image name has changed or is not yet public. Ask the person"
      note "who sent you Mel for the current image name."
      note "Out of disk space: free some and run this command again - completed layers are kept."
      note "Anything else is usually a network issue. Run this command again to resume."
      exit 1
    }
    printf '\n'
  fi

  # Take the first port docker will actually accept. There is no portable way to test a
  # port from POSIX sh, so we let docker do it: it holds the authoritative answer anyway
  # (something outside this machine's netstat, like another container, can own a port).
  say "Starting container."
  PORT=""
  err=""
  for p in $PORTS; do
    err=$(docker run -d --gpus all -p "127.0.0.1:${p}:8080" --restart unless-stopped \
            --name "$NAME" "$IMAGE" 2>&1) && { PORT=$p; break; }
    docker rm -f "$NAME" >/dev/null 2>&1     # a failed run can still leave the name taken
    case "$err" in
      # NOT a bare *"bind"*: OCI runtime and nvidia-container-cli failures say "bind mount"
      # too, so a machine with a broken GPU toolkit had all four ports "collide", then got
      # told to free a port. Docker's real port error always carries one of these two.
      *"already allocated"*|*"address already in use"*) continue ;;
      *) break ;;                            # not a port problem - stop and show it
    esac
  done

  if [ -z "$PORT" ]; then
    case "$err" in
      *"already allocated"*|*"address already in use"*)
        say "Ports 8080-8083 are all in use. Free one and run this command again."
        ;;
      *)
        say "Error: the container failed to start. Docker reported:"
        printf '\n'
        printf '%s\n' "$err" | sed 's/^/      /' | head -6
        printf '\n'
        note "This is usually a GPU issue. Requirements: an NVIDIA GPU with about 12 GB of"
        note "VRAM, a current driver, and the NVIDIA Container Toolkit (Linux) or the"
        note "WSL 2 backend (Docker Desktop). AMD and Intel GPUs are not supported; there is"
        note "no CPU fallback."
        ;;
    esac
    exit 1
  fi
fi

URL="http://localhost:${PORT}/studio"

# Forward IRIS_TUI the way get.ps1 does, so `curl ... | IRIS_TUI=simple sh` is honoured on
# Linux too (put the assignment on `sh`, not `curl` - a var prefix binds only to the first
# command of a pipeline, so `IRIS_TUI=simple curl ... | sh` would NOT reach this script).
# Windows has always passed it; here it was dropped, so the one escape hatch for a terminal
# that renders the full dashboard badly did nothing.
TUI=""
TOPCMD="docker exec -it $NAME iris top"
if [ -n "${IRIS_TUI:-}" ]; then
  TUI="-e IRIS_TUI=${IRIS_TUI}"
  # Every printed reopen command carries the flag too. get.ps1 builds its $topCmd the same
  # way for the same reason: a command we hand back without the flag undoes the detection.
  TOPCMD="docker exec -it -e IRIS_TUI=${IRIS_TUI} $NAME iris top"
fi


# On a non-8080 port, point the user at the right address. The studio bundle is built
# same-origin as of image f65c602, so the page reaches Mel on whatever port served it. An
# OLDER image hardcoded localhost:8080 and CORS-blocked every other port, leaving the console
# stuck in "engine off - takes are simulated"; docker pull fixes that. (It is also why the
# old broken port probe went unnoticed: it always chose 8080, the one port the page worked on.)
if [ "$PORT" != "8080" ]; then
  printf '\n'
  say "Port 8080 is in use; Mel is on port ${PORT} instead. Use the address shown below."
  printf '\n'
fi

say "Waiting for the service to become ready (typically about 30 seconds)."
up=""
health=""
i=0
while [ $i -lt 90 ]; do
  # 127.0.0.1, not localhost: the publish is IPv4-only, and localhost can resolve to ::1 first
  # `"ok":true`, not merely a 200: get.ps1 has always required it, and a proxy or a
  # half-started server can answer 200 with a body that says it is not ready. The two
  # installers must not disagree about what "Mel is live" means.
  health=$(curl -fsS -m 2 "http://127.0.0.1:${PORT}/api/v1/health" 2>/dev/null) || health=""
  case "$(printf '%s' "$health" | tr -d ' ')" in
    *'"ok":true'*) up=1; break ;;
  esac
  sleep 2
  i=$((i + 1))
done
# Slow to answer is NOT a failure to install: the container is running and will come up.
# This used to `exit 1` here, which skipped the closing block below -- the one whose comment
# claims it is always printed -- so the person whose machine was merely slow was left with
# no address, no dashboard command and no stop command.
if [ -z "$up" ]; then
  say "The service is taking longer than expected. Startup continues in the background."
  note "Follow progress with:  docker logs -f $NAME"
  note "Then open $URL - it works once the service responds."
  printf '\n'
  note "Dashboard:  $TOPCMD"
  note "Stop:       docker stop $NAME"
  printf '\n'
  exit 0
fi

printf '\n'
say "Mel is running: $URL"

# Remember whether a browser ACTUALLY opened. Every message below used to say "the page that
# just opened" unconditionally, and on a headless box or a desktop without xdg-open nothing
# opens at all - so the one instruction that mattered pointed at a window that was not there.
opened=""
if command -v xdg-open >/dev/null 2>&1 && xdg-open "$URL" >/dev/null 2>&1; then
  opened=1
fi

# NOTE: there is deliberately no port check here any more. The studio bundle is built
# same-origin as of image f65c602, so the page reaches Mel on whatever port served it. It
# used to hardcode localhost:8080 regardless, which made every other port a cross-origin
# fetch that CORS blocked, leaving the console silently in "engine off - takes are
# simulated". Someone on an OLDER image will still see that; docker pull fixes it.

# Will the dashboard take the screen? Same test used below to decide whether to attach. It
# matters here because the detailed no-voice instructions exist to be read BEFORE the
# alternate screen swallows them; with no tty nothing attaches, the closing block carries
# them anyway, and printing both puts the same four lines twice on one screen.
attaching=""
[ -t 1 ] && attaching=1

# Which edition did we just pull? The script cannot tell, but health can: `voice_installed`
# is false on the byo build, which ships with no voice and speaks nothing until one is added.
# An older image predating the field leaves it absent - that reads as a normal install.
novoice=""
case "$(printf '%s' "$health" | tr -d ' ')" in
  *'"voice_installed":false'*) novoice=1 ;;
esac

if [ -n "$novoice" ]; then
  say "No voice model is installed. This build ships without one; nothing will play"
  say "until a voice is added."
  if [ -z "$attaching" ]; then
    :                       # the closing block below says it all, and says it last
  elif [ -n "$opened" ]; then
    note "Add one on the page that just opened: it takes a 3 to 40 second recording of"
    note "one speaker plus a transcript of what was said. You can record it in the browser."
  else
    note "Open $URL and add one there: it takes a 3 to 40 second recording of"
    note "one speaker plus a transcript of what was said. You can record it in the browser."
  fi
else
  note "The voice model warms up on first run. Progress is shown in the dashboard below."
fi
if [ "${IRIS_TUI:-}" = "simple" ]; then
  note "This console uses the simplified read-only dashboard (Ctrl-C to exit)."
else
  note "The dashboard lists every take generated on this machine. Tab switches panes."
fi
if [ -n "$attaching" ]; then
  note "Ctrl-C closes the dashboard and stops Mel."
fi
printf '\n'

# piped to sh, stdin is the script itself - attach on the terminal instead.
#
# The dashboard is the session (owner, 2026-07-21): closing it stops the container, so no
# GPU or RAM stays claimed by a server nobody is watching. This applies ONLY to the
# dashboard this script attached - the timeout path and the no-tty path never attach, so
# they leave the container running and say so.
attached_ok=""
if [ -n "$attaching" ]; then
  # shellcheck disable=SC2086 - TUI is deliberately unquoted: empty must expand to nothing
  docker exec -it $TUI "$NAME" iris top </dev/tty
  rc=$?
  # Did a dashboard session actually happen? Only if docker could run it (rc 125/126/127 are
  # docker-level "could not exec" failures) AND the container is still up. On an instant
  # failure nothing was shown, so we leave the container running and fall through, rather
  # than tearing down a server the user was just told is live at $URL.
  running=$(docker inspect -f '{{.State.Running}}' "$NAME" 2>/dev/null || echo false)
  if [ "$running" = "true" ] && [ "$rc" != "125" ] && [ "$rc" != "126" ] && [ "$rc" != "127" ]; then
    attached_ok=1
  fi
fi

# ALWAYS printed, and printed last. The dashboard takes the alternate screen a second or
# two after the lines above appear and gives it back on exit, so everything said before it
# is wiped from a first-time reader who was still reading it. These are the only lines they
# need, and they are here on the normal screen once the dashboard closes.
#
# NOTE: unlike get.ps1, there is no Docker-Engine shutdown here. On Linux the engine is a
# shared system service this script never started (it only asks the user to start it), so
# stopping Mel means stopping the container and nothing else. There is no WSL 2 VM holding
# RAM after the container stops, so the Windows lingering-memory problem does not arise.
printf '\n'
if [ -n "$attached_ok" ]; then
  say "Dashboard closed. Stopping Mel."
  if docker stop "$NAME" >/dev/null 2>&1; then
    say "Mel is stopped."
  else
    say "Could not stop Mel automatically. Stop it with:  docker stop $NAME"
  fi
  if [ -n "$novoice" ]; then
    say "No voice model is installed yet; nothing will play until one is added."
  fi
  note "Start again:  curl -fsSL mel-voice.fly.dev/get.sh | sh"
  note "              (or: docker start $NAME  then open $URL)"
  if [ -n "$novoice" ]; then
    note "Then add the voice on that page, or with:"
    note "  docker cp ~/Downloads/clip.wav $NAME:/app/clip.wav"
    note "  docker exec -it $NAME iris voice add /app/clip.wav --text \"transcript of the clip\""
  fi
else
  say "Mel is running: $URL"
  if [ -n "$novoice" ]; then
    note "No voice model is installed; nothing will play until one is added. Add it at"
    note "$URL, or with:"
    note "  docker cp ~/Downloads/clip.wav $NAME:/app/clip.wav"
    note "  docker exec -it $NAME iris voice add /app/clip.wav --text \"transcript of the clip\""
  fi
  note "Dashboard:  $TOPCMD"
  note "Stop:       docker stop $NAME"
fi
printf '\n'
