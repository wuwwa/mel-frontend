#!/bin/sh
# Mel installer for Linux with an NVIDIA GPU. Starts the Mel voice engine in Docker, opens
# the studio, attaches the live dashboard.
#
#     curl -fsSL https://melspeech.com/get.sh | sh
#
# Windows: irm https://melspeech.com/get | iex
#
# Options go on `sh`, NOT on `curl`: a variable prefix binds only to the first command of a
# pipeline, so `MEL_YES=1 curl ... | sh` never reaches this script.
#
#     curl -fsSL https://melspeech.com/get.sh | MEL_YES=1 sh
#
# A flag is on only for 1, true or yes. Any other value, 0 included, is off.
#
#   MEL_YES=1             skip the confirmation before the download
#   MEL_KEEP_RUNNING=1    leave the container live when the dashboard closes
#   MEL_SKIP_GPU_CHECK=1  ignore every GPU verdict (eGPU, passthrough, misreported card)
#   MEL_IMAGE=<ref>       use a specific image (a tag, or name@sha256:<digest>)
#   IRIS_TUI=full|simple  force a dashboard rung; do not test the terminal
#
# Exit codes:
#   0 live           2 prerequisite absent    3 unsupported hardware   4 declined
#   5 download failed  6 start failed         7 not ready
#   129/130/143 stopped by a signal (HUP, Ctrl-C, TERM)
#
# Facts go to stdout; warnings and errors go to stderr.
#
# ASCII only, POSIX sh only: curl pipes this to `sh`, which is dash on Debian and Ubuntu. No
# bashisms - no [[, no arrays, no /dev/tcp (that one shipped, and dash has no /dev/tcp, so
# the port probe silently "found" 8080 free every time).
#
# Kept at parity with get.ps1: same labels, same codes, same thresholds. Every past
# divergence became a bug.
#
# Design notes, and the incident behind each check: Iris/docs/INSTALLER-NOTES.md
set -u

# ---- configuration ---------------------------------------------------------------------
VERSION=2026-07-25
NAME=iris-voice                        # container name
# A release pins a digest here: IMAGE=${MEL_IMAGE:-wuwwa/mel@sha256:<digest>}
IMAGE=${MEL_IMAGE:-wuwwa/mel:latest}
PORTS="8080 8081 8082 8083"            # first one docker accepts wins
DOWNLOAD_GB=12                         # compressed transfer
UNPACKED_GB=31                         # on disk after the pull
DISK_REQUIRED_GB=35                    # unpacked, plus room to run
VRAM_MIN_MIB=10240                     # refuse below this
VRAM_WARN_MIB=12000                    # warn below this; not 12288, because a real 12 GB
                                       #   card reports about 12282
DRIVER_MIN_MAJOR=550                   # CUDA 12.4 needs 550.54 or newer on Linux
DRIVER_MIN_MINOR=54
RAM_MIN_GB=16                          # warn below this
READY_TIMEOUT_S=600                    # a cold first boot is not a failure
PROBE_IMAGE=busybox:latest             # 4 MB, used to test GPU access
INSTALL_CMD="curl -fsSL https://melspeech.com/get.sh | sh"
# ----------------------------------------------------------------------------------------

# 1, true or yes turns a flag on. MEL_YES=0 was a yes before, because any value counted.
is_on() {
  case "$1" in 1|[Tt][Rr][Uu][Ee]|[Yy][Ee][Ss]) return 0 ;; esac
  return 1
}
KEEP='';     is_on "${MEL_KEEP_RUNNING:-}"   && KEEP=1
SKIP_GPU=''; is_on "${MEL_SKIP_GPU_CHECK:-}" && SKIP_GPU=1
YES='';      is_on "${MEL_YES:-}"            && YES=1
BLANK='                                                                              '

say()    { printf '%s\n' "$1"; }
kv()     { printf '%-12s %s\n' "$1" "$2"; }
warn()   { printf 'Warning: %s\n' "$1" >&2; }
err()    { printf 'Error: %s\n' "$1" >&2; }
detail() { printf '  %-10s %s\n' "$1" "$2" >&2; }
tick()   { printf '\r%s... %ss%s%s' "$1" "$2" "$3" "$BLANK"; }
tickend(){ printf '\r%s\r' "$BLANK"; }

# ---- which container is ours -----------------------------------------------------------
# Every container this run creates carries this label. A container that was here before
# this run never carries it, and it can hold your voice, so no cleanup ever touches it.
TOKEN="$$-$(date +%s 2>/dev/null || echo 0)"
LABEL="mel.install=$TOKEN"
ours() {
  [ -n "$(docker ps -a -q --filter "name=^/${NAME}\$" --filter "label=$LABEL" 2>/dev/null)" ]
}
# Remove the container under $NAME only if this run created it.
drop_ours() {
  if ours; then docker rm -f "$NAME" >/dev/null 2>&1; fi
  return 0
}

# Reuse the container that is already here: an installed voice lives inside it.
start_existing() {
  say "The installer starts the container $NAME."
  if ! docker start "$NAME" >/dev/null 2>&1; then
    err "container $NAME exists but failed to start."
    detail 'Common'  'an out-of-date NVIDIA driver'
    detail 'Inspect' "docker logs $NAME"
    exit 6
  fi
  PORT=$(docker port "$NAME" 8080 2>/dev/null | head -1 | awk -F: '{print $NF}')
  PORT=${PORT:-8080}
}

# ---- questions -------------------------------------------------------------------------
# has_tty: the installer can ask a question only on a terminal.
#
# `[ -r /dev/tty ]` was WRONG here: test -r calls access(2) on the device node (mode
# 0666), so it says "readable" even with no controlling terminal. The read below then
# failed with ENXIO and `|| answer=n` DECLINED the install (exit 4, "Cancelled.") on every
# headless run - cron, CI, systemd, `ssh gpubox 'curl ... | sh'`, docker without -t - and
# the no-terminal branch was unreachable wherever /dev/tty exists at all.
#
# The redirect must happen in a SUBSHELL. `{ : < /dev/tty; } 2>/dev/null` looks tidier and
# is far worse: a failed redirection on a compound command is fatal to a non-interactive
# shell, so on a headless box dash and busybox sh both DIE right here, silently, instead
# of declining. Measured both ways before this line was written.
has_tty() { (exec < /dev/tty) 2>/dev/null; }

# confirm <prompt> <y|n>: ask on the terminal. This script is stdin (we are the right side
# of a pipe), so read the keyboard from the terminal. Enter gives the default. One re-ask,
# then an unrecognised answer is a decline.
#
# The bracket patterns are the case-fold. get.ps1 does `Read-Host.Trim().ToLower()`, so a
# plain `y|Y|yes|YES` list here declined `Yes` on Linux and installed on Windows for the
# same keystrokes. POSIX `read` already strips the leading and trailing blanks that .Trim()
# removes, so the two scripts accept the same answers.
confirm() {
  answer=''
  i=0
  while [ $i -lt 2 ]; do
    printf '%s' "$1"
    read answer < /dev/tty || answer=n
    case "$answer" in
      '')                   answer=$2; break ;;
      [Yy]|[Yy][Ee][Ss])    answer=y; break ;;
      [Nn]|[Nn][Oo])        answer=n; break ;;
      *)                    answer=n ;;
    esac
    i=$((i + 1))
  done
  [ "$answer" = "y" ]
}

# ---- updates ---------------------------------------------------------------------------
# The image is here from an earlier run. Pull the tag again: if the registry has a newer
# image, docker downloads it now, and the tag moves to it. A pinned digest never changes,
# so the installer does not look.
pulled=''
pull_newer() {
  case "$IMAGE" in *@sha256:*) return 1 ;; esac
  say "The installer looks for a newer $IMAGE. If one exists, it downloads now (up to ${DOWNLOAD_GB} GB)."
  if ! docker pull -q "$IMAGE" >/dev/null 2>&1; then
    warn 'the installer cannot look for a newer image (no network?). It uses the current image.'
    return 1
  fi
  pulled=1
  return 0
}

# The container is here, and its image can be older than the tag. Ask before a new
# container replaces it: your voice lives inside the container, not in the image. After
# it removes the old container, it clears $exists.
CLIP='~/Downloads/clip.wav'
backup=''
offer_update() {
  pull_newer || return 0
  new_id=$(docker image inspect -f '{{.Id}}' "$IMAGE" 2>/dev/null || true)
  cur_id=$(docker inspect -f '{{.Image}}' "$NAME" 2>/dev/null || true)
  if [ -z "$new_id" ] || [ -z "$cur_id" ] || [ "$new_id" = "$cur_id" ]; then
    return 0
  fi
  say "A newer image is available. The container $NAME uses an older image."
  warn 'a new container does not have the voice that you added to this container.'
  detail 'Keep'   'your voice clip and its transcript, to add the voice again'
  detail 'Backup' 'if you replace the container, the installer copies the clip to your home folder first'
  if [ -n "$YES" ]; then
    say 'You set MEL_YES, so the installer keeps the current container.'
    return 0
  fi
  if ! has_tty; then
    say 'The installer has no terminal for a question. It keeps the current container.'
    return 0
  fi
  if ! confirm 'Replace the container with one from the new image? [y/N] ' n; then   # ste-ignore:P1
    say 'The installer keeps the current container. Run this command again to replace it.'
    return 0
  fi
  # A clip that you uploaded is at /app/references/custom_voice.wav. If docker cannot find
  # the file, you added no clip. Any other failure stops the replacement: the clip can be
  # there.
  bk="${HOME:-.}/mel-voice-$(date +%Y%m%d-%H%M%S 2>/dev/null || echo backup)"
  if cp_err=$(docker cp "$NAME:/app/references/custom_voice.wav" "$bk.wav" 2>&1); then
    docker cp "$NAME:/app/references/custom_voice.txt" "$bk.txt" >/dev/null 2>&1 || true
    say "The installer copied your voice clip to $bk.wav (transcript: $bk.txt)."
    backup=$bk
    CLIP="$bk.wav"
  else
    case "$cp_err" in
      *"Could not find"*|*"No such file"*|*"No such container:path"*) : ;;
      *)
        err 'the installer cannot copy your voice clip out of the container.'
        detail 'Docker' "$(printf '%s' "$cp_err" | head -1)"
        detail 'Result' 'the installer keeps the current container'
        return 0
        ;;
    esac
  fi
  say "The installer removes the container $NAME."
  if ! docker rm -f "$NAME" >/dev/null 2>&1; then
    err "the installer cannot remove the container $NAME."
    detail 'Result' 'the installer keeps the current container'
    return 0
  fi
  exists=''
}

# Ctrl-C, a closed terminal, or a kill. A container from this run that never answered is
# half made. Remove it, so that the next run does not reuse a broken one.
up=''
on_signal() {
  printf '\n'
  if [ -z "$up" ]; then drop_ours; fi
  say 'Cancelled.'
  exit "$1"
}

# All of the work is in main, and the last line of the file calls it. If the download
# stops part way, sh finds no last brace and runs nothing. Without main, sh runs each
# line as it arrives and can stop in the middle of the install.
main() {
trap 'on_signal 129' HUP
trap 'on_signal 130' INT
trap 'on_signal 143' TERM

say ''
say "Mel installer $VERSION"
say 'On-device voice engine. Runs in Docker; no data leaves this machine.'
say ''

# ---- prerequisites ---------------------------------------------------------------------
# No Mac can run Mel: the engine is CUDA and Docker on macOS reaches no NVIDIA GPU. One
# second here, against a 12 GB download and an error about drivers that do not exist.
if [ "$(uname -s 2>/dev/null)" = "Darwin" ]; then
  err 'Mel does not support macOS.'
  detail 'Cause'    'the engine is CUDA; Docker on macOS cannot reach an NVIDIA GPU'
  detail 'Supported' 'Windows or Linux with an NVIDIA GPU, 12 GB VRAM'
  exit 3
fi

if ! command -v docker >/dev/null 2>&1; then
  err 'this machine does not have Docker.'
  detail 'Needs'    'https://docs.docker.com/get-docker/ plus the NVIDIA Container Toolkit'
  detail 'Action'   'install both, then re-run this command'
  exit 2
fi
if ! info_txt=$(docker info 2>&1); then
  # Docker is active, but this user cannot use its socket. A new Docker install puts
  # only root in the docker group.
  case "$info_txt" in
    *"permission denied"*)
      err 'this user cannot use the Docker engine (permission denied on docker.sock).'
      detail 'Action' 'sudo usermod -aG docker $USER'
      detail 'Then'   'log out and log in again, then re-run this command'
      exit 2
      ;;
  esac
  err 'the Docker engine is not active.'
  detail 'Action' 'start it (sudo service docker start, or open Docker Desktop), then re-run'
  exit 2
fi

created=''
exists=''
if [ "$(docker ps -a --filter "name=^/${NAME}$" --format '{{.Names}}')" = "$NAME" ]; then
  exists=1
  docker image inspect "$IMAGE" >/dev/null 2>&1 && offer_update
fi
if [ -n "$exists" ]; then
  start_existing
else
  # ---- hardware, before the download rather than after ---------------------------------
  # nvidia-smi ships with the driver and is the only source for VRAM and driver version;
  # lspci is the only route to a confident "no NVIDIA here". Refuse only on a confident
  # negative. If it cannot read the machine it carries on, because a false refusal turns
  # away a machine that works.
  GPU_NAME=''; GPU_VRAM=''; GPU_DRIVER=''; GPU_NVIDIA=''
  if command -v nvidia-smi >/dev/null 2>&1; then
    smi=$(nvidia-smi --query-gpu=name,memory.total,driver_version \
            --format=csv,noheader,nounits 2>/dev/null || true)
    if [ -n "$smi" ]; then
      # Largest card wins: that is the one `--gpus all` hands the container.
      best=$(printf '%s\n' "$smi" | awk -F',[ ]*' 'NF>=3 {
               v=$2; gsub(/[^0-9]/,"",v);
               if (v+0 > m) { m=v+0; n=$1; d=$3 }
             } END { if (m>0) printf "%s|%d|%s", n, m, d }')
      if [ -n "$best" ]; then
        GPU_NAME=$(printf '%s' "$best" | cut -d'|' -f1)
        GPU_VRAM=$(printf '%s' "$best" | cut -d'|' -f2)
        GPU_DRIVER=$(printf '%s' "$best" | cut -d'|' -f3)
        GPU_NVIDIA=yes
      fi
    fi
  fi
  if [ -z "$GPU_NVIDIA" ] && command -v lspci >/dev/null 2>&1; then
    gpus=$(lspci 2>/dev/null | grep -Ei 'vga|3d controller|display' || true)
    if [ -n "$gpus" ]; then
      if printf '%s' "$gpus" | grep -qi nvidia; then
        GPU_NVIDIA=yes
      else
        GPU_NVIDIA=no
        GPU_NAME=$(printf '%s' "$gpus" | sed 's/^[^ ]* //' | tr '\n' ' ')
      fi
    fi
  fi

  STOPMSG=''
  if [ "$GPU_NVIDIA" = "no" ]; then
    STOPMSG='this machine has no NVIDIA GPU.'
  elif [ -n "$GPU_VRAM" ] && [ "$GPU_VRAM" -lt "$VRAM_MIN_MIB" ] 2>/dev/null; then
    STOPMSG="GPU memory ${GPU_VRAM} MiB is below the ${VRAM_MIN_MIB} MiB minimum."
  fi
  if [ -n "$STOPMSG" ]; then
    if [ -n "$SKIP_GPU" ]; then
      warn "$STOPMSG You set MEL_SKIP_GPU_CHECK, so the installer continues."
    else
      err "$STOPMSG"
      [ -n "$GPU_NAME" ] && detail 'Detected' "$GPU_NAME"
      detail 'Needs'    'NVIDIA GPU with 12 GB VRAM; no AMD, Intel or CPU fallback'
      detail 'Override' "curl -fsSL https://melspeech.com/get.sh | MEL_SKIP_GPU_CHECK=1 sh"
      exit 3
    fi
  else
    if [ -n "$GPU_VRAM" ] && [ "$GPU_VRAM" -lt "$VRAM_WARN_MIB" ] 2>/dev/null; then
      warn "GPU memory ${GPU_VRAM} MiB, below the ${VRAM_WARN_MIB} MiB recommended."
    fi
    if [ -n "$GPU_DRIVER" ]; then
      # Major and minor: 550.40 has the right major and is still too old. "550" alone has
      # minor 0.
      dmaj=${GPU_DRIVER%%.*}
      dmin=${GPU_DRIVER#*.}
      [ "$dmin" = "$GPU_DRIVER" ] && dmin=0
      dmin=${dmin%%.*}
      case "$dmin" in ''|*[!0-9]*) dmin=0 ;; esac
      case "$dmaj" in
        ''|*[!0-9]*) : ;;
        *)
          if [ "$dmaj" -lt "$DRIVER_MIN_MAJOR" ] || \
             { [ "$dmaj" -eq "$DRIVER_MIN_MAJOR" ] && [ "$dmin" -lt "$DRIVER_MIN_MINOR" ]; }; then
            warn "NVIDIA driver $GPU_DRIVER, below the $DRIVER_MIN_MAJOR.$DRIVER_MIN_MINOR that CUDA 12.4 needs."
          fi
          ;;
      esac
    fi
  fi
  if [ -r /proc/meminfo ]; then
    ramgb=$(awk '/^MemTotal:/ {printf "%d", $2/1048576}' /proc/meminfo 2>/dev/null || true)
    if [ -n "${ramgb:-}" ] && [ "$ramgb" -gt 0 ] 2>/dev/null && \
       [ "$ramgb" -lt "$RAM_MIN_GB" ] 2>/dev/null; then
      warn "System RAM ${ramgb} GB, below the ${RAM_MIN_GB} GB recommended."
    fi
  fi

  if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
    # The common failure is not the absence of a GPU. It is that Docker cannot reach one.
    # This test takes the same `--gpus all` path as the real image, for 4 MB instead of
    # 12 GB. Only a confident runtime error stops the installer; no network, or a message it
    # does not know, is inconclusive and says nothing.
    if [ -z "$SKIP_GPU" ]; then
      had_probe=''
      docker image inspect "$PROBE_IMAGE" >/dev/null 2>&1 && had_probe=1
      say 'The installer tests GPU access with a 4 MB image.'
      probe_rc=0
      probe_err=$(docker run --rm --gpus all "$PROBE_IMAGE" true 2>&1) || probe_rc=$?
      [ -n "$had_probe" ] || docker image rm "$PROBE_IMAGE" >/dev/null 2>&1 || true
      if [ "$probe_rc" != "0" ]; then
        case "$probe_err" in
          *"could not select device driver"*|*"nvidia-container-cli"*|\
          *"unknown or invalid runtime"*|*"nvidia-container-runtime"*)
            err 'Docker cannot access the GPU.'
            detail 'Docker'   "$(printf '%s' "$probe_err" | head -1)"
            detail 'Needs'    'NVIDIA driver plus the NVIDIA Container Toolkit'
            detail 'Action'   'sudo nvidia-ctk runtime configure --runtime=docker && sudo systemctl restart docker'
            detail 'Override' "curl -fsSL https://melspeech.com/get.sh | MEL_SKIP_GPU_CHECK=1 sh"
            exit 3
            ;;
        esac
      fi
    fi

    # ---- what it costs, where it goes, how to undo it ---------------------------------
    root=$(docker info --format '{{.DockerRootDir}}' 2>/dev/null || true)
    root=${root:-/var/lib/docker}
    free=$(df -Pk "$root" 2>/dev/null || df -Pk / 2>/dev/null)
    free=$(printf '%s' "$free" | awk 'NR==2 {printf "%d", $4/1048576}')
    say ''
    kv 'Image'    "$IMAGE"
    kv 'Download' "${DOWNLOAD_GB} GB (${UNPACKED_GB} GB unpacked)"
    kv 'Location' "$root"
    if [ -n "${free:-}" ]; then
      kv 'Disk free' "${free} GB there (${DISK_REQUIRED_GB} GB needed)"
    fi
    if [ -n "$GPU_NAME" ] && [ -n "$GPU_VRAM" ]; then
      kv 'GPU' "$GPU_NAME, ${GPU_VRAM} MiB, driver ${GPU_DRIVER}"
    elif [ -n "$GPU_NAME" ]; then
      kv 'GPU' "$GPU_NAME"
    else
      kv 'GPU' 'not readable; checks skipped'
    fi
    kv 'Duration' '10-40 min download, then about 8 min first-run warm-up'
    say ''
    if [ -n "${free:-}" ] && [ "$free" -lt "$DISK_REQUIRED_GB" ] 2>/dev/null; then
      warn "Disk free ${free} GB is below the ${DISK_REQUIRED_GB} GB needed. The download can fail."
    fi

    if [ -n "$YES" ]; then
      say 'You set MEL_YES, so the installer continues.'
    elif has_tty; then
      if ! confirm 'Continue? [Y/n] ' y; then   # ste-ignore:P1 - the standard prompt affordance
        say 'Cancelled.'
        exit 4
      fi
    else
      say 'The installer has no terminal for a question. It continues.'
    fi
    say ''

    say "The installer downloads $IMAGE."
    if ! docker pull "$IMAGE"; then
      err 'image pull failed.'
      detail 'not found'       'the tag changed or is not public; ask for the current name'
      detail 'no space left'   'free space; docker keeps the completed layers'
      detail 'toomanyrequests' 'anonymous pull limit; docker login with a free account'
      detail 'otherwise'       'network; re-run this command to resume'
      exit 5
    fi
    say ''
  elif [ -z "$pulled" ]; then
    pull_newer || :
  fi

  # Let docker arbitrate the port: there is no portable way to test one from POSIX sh, and
  # docker holds the authoritative answer anyway (another container can own a port).
  say 'The installer starts the container.'
  PORT=''
  err_txt=''
  conflict=''
  for p in $PORTS; do
    err_txt=$(docker run -d --gpus all -p "127.0.0.1:${p}:8080" --restart unless-stopped \
                --label "$LABEL" --name "$NAME" "$IMAGE" 2>&1) && { PORT=$p; created=1; break; }
    # A failed run can still leave the container that it created, and that holds the name.
    # Remove that one only. This was an unconditional `docker rm -f` once, which can remove
    # a container that was here before, with the voice in it.
    drop_ours
    case "$err_txt" in
      # NOT a bare *"bind"*: OCI and nvidia-container-cli failures say "bind mount" too, so a
      # broken GPU toolkit made all four ports "collide" and then blamed the ports.
      *"already allocated"*|*"address already in use"*) continue ;;
      # The name is in use: a container came here after the check above. Use it.
      *"is already in use by container"*) conflict=1; break ;;
      *) break ;;
    esac
  done
  [ -n "$conflict" ] && start_existing

  if [ -z "$PORT" ]; then
    case "$err_txt" in
      *"already allocated"*|*"address already in use"*)
        err 'ports 8080-8083 are all in use.'
        detail 'Action' 'free one, then re-run this command'
        ;;
      *)
        err 'container failed to start.'
        printf '%s\n' "$err_txt" | head -3 | while read -r line; do
          [ -n "$line" ] && detail 'Docker' "$line"
        done
        detail 'Needs'    'NVIDIA GPU with 12 GB VRAM, current driver, NVIDIA Container Toolkit'
        ;;
    esac
    exit 6
  fi
fi

URL="http://localhost:${PORT}/studio"

# Forward IRIS_TUI the way get.ps1 does, and carry the flag in every command printed later:
# one printed without it undoes the detection.
TUI=''
TOPCMD="docker exec -it $NAME iris top"
if [ -n "${IRIS_TUI:-}" ]; then
  TUI="-e IRIS_TUI=${IRIS_TUI}"
  TOPCMD="docker exec -it -e IRIS_TUI=${IRIS_TUI} $NAME iris top"
fi

# ---- readiness -------------------------------------------------------------------------
# 127.0.0.1, not localhost: the publish is IPv4-only and localhost can resolve to ::1 first.
# Need "ok":true, not merely a 200: a proxy or a half-started server can answer 200 with a
# body that says it is not ready, and both installers must agree on what live means.
#
# But "ok":true does not mean ready. The engine answers /health when its server starts.
# Then the voice model loads, for minutes on a cold start. The voice_ready field says when
# the model can speak. Until then, the installer shows two facts from /status: the phase,
# and the GPU memory in use, which climbs while the model loads. For an older image with
# no voice_ready field, "ok":true is ready.
say 'The installer waits for the engine.'
up=''; ready=''; health=''; dead_state=''; dead_restarts=''; ticked=''
t0=$(date +%s 2>/dev/null || echo 0)
last_check=-20
loops=0
while :; do
  el=$(( $(date +%s 2>/dev/null || echo 0) - t0 ))
  [ "$el" -ge "$READY_TIMEOUT_S" ] && break
  # If `date` is unavailable the clock never advances, so cap the iterations too.
  loops=$(( loops + 1 ))
  [ "$loops" -ge 400 ] && break
  health=$(curl -fsS -m 2 "http://127.0.0.1:${PORT}/api/v1/health" 2>/dev/null) || health=''
  h=$(printf '%s' "$health" | tr -d ' ')
  case "$h" in
    *'"ok":true'*)
      up=1
      case "$h" in
        *'"voice_ready":false'*) : ;;
        *) ready=1; break ;;
      esac
      ;;
  esac
  # A container that exited, or is restart-looping under `--restart unless-stopped`, will
  # never answers. To wait out the whole budget and then say so is the worst of both.
  # Once in 20 s, measured from the last inspection. `el % 20 < 3` missed whole windows
  # when one pass took longer than 3 s. With no clock (t0 is 0), inspect on every pass.
  if [ $(( el - last_check )) -ge 20 ] || [ "$t0" = 0 ]; then
    last_check=$el
    st=$(docker inspect -f '{{.State.Status}} {{.State.RestartCount}}' "$NAME" 2>/dev/null || true)
    if [ -n "$st" ]; then
      cstate=$(printf '%s' "$st" | awk '{print $1}')
      crestarts=$(printf '%s' "$st" | awk '{print $2+0}')
      case "$cstate" in
        exited|dead|restarting) dead_state=$cstate; dead_restarts=$crestarts ;;
      esac
      # A healthy container never restarts, so any repeat is a crash loop.
      if [ "${crestarts:-0}" -ge 2 ] 2>/dev/null; then
        dead_state=$cstate; dead_restarts=$crestarts
      fi
      [ -n "$dead_state" ] && break
    fi
  fi
  suffix=''
  if [ -n "$up" ]; then
    # The top-level "phase" comes before the first nested object, so [^{]* finds it and no
    # event's phase.
    status=$(curl -fsS -m 2 "http://127.0.0.1:${PORT}/api/v1/status" 2>/dev/null | tr -d ' ') || status=''
    phase=$(printf '%s' "$status" | sed -n 's/^[^{]*{[^{]*"phase":"\([a-z_]*\)".*/\1/p')
    vram=$(printf '%s' "$status" | sed -n 's/.*"vram_used_mb":\([0-9][0-9]*\).*/\1/p')
    if [ -n "$phase" ] && [ -n "$vram" ]; then suffix=" ($phase; ${vram} MiB GPU memory in use)"
    elif [ -n "$phase" ]; then suffix=" ($phase)"; fi
    tick 'The voice model loads' "$el" "$suffix"
  else
    if [ "$el" -ge 150 ]; then
      suffix=" (cold start; run docker logs -f $NAME to see more)"
    fi
    tick 'The engine starts' "$el" "$suffix"
  fi
  ticked=1
  sleep 2
done
[ -n "$ticked" ] && tickend
elapsed=$(( $(date +%s 2>/dev/null || echo 0) - t0 ))

if [ -z "$ready" ]; then
  if [ -n "$dead_state" ]; then
    # One message for two states: a container that exited once, and one that loops
    # under `--restart unless-stopped`. The State row says which of the two it is.
    err 'the container does not stay active.'
    detail 'State' "$dead_state, $dead_restarts restarts"
    docker logs --tail 30 "$NAME" 2>&1 | tail -12 | while read -r line; do
      [ -n "$line" ] && detail 'Log' "$line"
    done
    detail 'Causes' 'VRAM below 12 GB; driver below 550.54; another program has the GPU'
    detail 'Retry'  "docker start $NAME"
    detail 'Reset'  "docker rm -f $NAME, then re-run this command"
    exit 7
  fi
  if [ -n "$up" ]; then
    warn "the engine is active, but the voice model is not ready after ${elapsed}s."
    detail 'Cause'  'the voice model continues to load in the background'
    detail 'Result' 'the studio opens, but it cannot speak until the model is ready'
  else
    warn "the engine is not ready after ${elapsed}s. It continues to start in the background."
  fi
  say ''
  kv 'Studio'    "$URL"
  kv 'Progress'  "docker logs -f $NAME"
  kv 'Dashboard' "$TOPCMD"
  kv 'Stop'      "docker stop $NAME"
  say ''
  exit 7
fi
[ "$elapsed" -ge 2 ] && say "The engine started in ${elapsed}s."
say 'Ready.'

# `voice_installed` is false on a BYO image with no voice: it speaks nothing until you add
# one. An older image omits the field: treat that as a normal install.
novoice=''
case "$(printf '%s' "$health" | tr -d ' ')" in
  *'"voice_installed":false'*) novoice=1 ;;
esac

# The BYO edition installs a synthetic seed voice at its first start, so voice_installed is
# true there before you add a voice. "A voice" is not "your voice". GET /api/v1/voice tells
# them apart: "override" is false until you upload a clip, and baked_voice_synthetic is
# true while the seed is the voice. For an image without that field, the edition from
# /status ("byo") is the fallback.
seed=''
if [ -z "$novoice" ]; then
  voice=$(curl -fsS -m 3 "http://127.0.0.1:${PORT}/api/v1/voice" 2>/dev/null | tr -d ' ') || voice=''
  case "$voice" in
    *'"override":false'*)
      case "$voice" in
        *'"baked_voice_synthetic":true'*)  seed=1 ;;
        *'"baked_voice_synthetic":false'*) : ;;
        *)
          status=$(curl -fsS -m 3 "http://127.0.0.1:${PORT}/api/v1/status" 2>/dev/null | tr -d ' ') || status=''
          case "$status" in *'"edition":"byo"'*) seed=1 ;; esac
          ;;
      esac
      ;;
  esac
fi

# Did a browser actually open? On a headless box or without xdg-open, nothing does, and the
# one instruction that matters must not point at a window that is not there. With no
# display, xdg-open can start a text browser in this terminal, or report success and show
# nothing. So try it only when there is a display.
opened=''
if { [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; } && \
   command -v xdg-open >/dev/null 2>&1 && xdg-open "$URL" >/dev/null 2>&1; then
  opened=1
fi
[ -n "$opened" ] || kv 'Studio' "$URL"
[ -n "$novoice" ] && warn 'this build has no voice; nothing plays until you add one.'
[ -n "$seed" ] && say 'The voice is a synthetic placeholder. Add your own voice in the studio.'

# Will the dashboard take the screen? Same test used below to decide whether to attach.
attaching=''
[ -t 1 ] && attaching=1
if [ -n "$attaching" ]; then
  if [ "${IRIS_TUI:-}" = "simple" ]; then panes='read-only on this console'
  else panes='Tab switches panes'; fi
  if [ -n "$KEEP" ]; then say "Dashboard: $panes; Ctrl-C closes it and Mel stays live."
  else say "Dashboard: $panes; Ctrl-C closes it and stops Mel."; fi
fi
say ''

# Piped to sh, stdin is the script itself - attach on the terminal instead.
# The dashboard is the session (owner, 2026-07-21): when it closes, the container stops. No
# GPU or RAM then stays with a server that nobody watches. MEL_KEEP_RUNNING opts out.
attached=''
if [ -n "$attaching" ]; then
  # shellcheck disable=SC2086 - TUI must expand to nothing when empty
  docker exec -it $TUI "$NAME" iris top </dev/tty
  rc=$?
  # 125/126/127 are docker-level "could not exec" failures (ste-ignore: docker's wording):
  # claim a session and do not tear down what was just declared live.
  running=$(docker inspect -f '{{.State.Running}}' "$NAME" 2>/dev/null || echo false)
  if [ "$running" = "true" ] && [ "$rc" != "125" ] && [ "$rc" != "126" ] && [ "$rc" != "127" ]; then
    attached=1
  fi
fi

# Printed last, always: the dashboard takes the alternate screen a second after the lines
# above appear, and gives it back on exit, which erases them. These lines land after.
#
# Unlike get.ps1 there is no engine shutdown here: on Linux the Docker engine is a shared
# system service this script never started, and no WSL 2 VM holds RAM after the container
# stops.
say ''
stopped=''
if [ -n "$attached" ] && [ -z "$KEEP" ]; then
  say 'The dashboard closed. The installer stops the container.'
  if docker stop "$NAME" >/dev/null 2>&1; then
    say 'Container stopped.'
    stopped=1
  else
    warn 'the installer cannot stop the container.'
    detail 'Action' "docker stop $NAME"
  fi
  say ''
  kv 'Start' "$INSTALL_CMD"
  kv ''      "docker start $NAME"
  # A stopped container serves no page. Say so, or the studio link reads as broken.
  [ -n "$stopped" ] && kv 'Studio' "$URL (offline until you start the container)"
else
  kv 'Studio'    "$URL"
  kv 'Dashboard' "$TOPCMD"
  kv 'Stop'      "docker stop $NAME"
  if [ -z "$KEEP" ] && [ -n "$attaching" ]; then
    kv 'Keep alive' "curl -fsSL https://melspeech.com/get.sh | MEL_KEEP_RUNNING=1 sh"
  fi
fi

# `docker cp` and `docker exec` need an active container. After the stop above, the first
# command must start it again.
if [ -n "$novoice" ] || [ -n "$seed" ] || [ -n "$backup" ]; then
  if [ -n "$novoice" ]; then kv 'Voice' 'none installed; nothing plays until you add one'
  elif [ -n "$seed" ]; then kv 'Voice' 'a synthetic placeholder; add your own voice to replace it'; fi
  # The clip that the update copied out, so the add lines point at a real file.
  [ -n "$backup" ] && kv 'Backup' "$backup.wav, transcript in $backup.txt"
  kv 'Install' 'in the studio: a 3-40 s clip of one speaker, plus its transcript'
  [ -n "$stopped" ] && kv '' "docker start $NAME"
  kv ''        "docker cp $CLIP $NAME:/app/clip.wav"
  kv ''        "docker exec -it $NAME iris voice add /app/clip.wav --text \"transcript\""
fi

kv 'Remove' "docker rm -f $NAME; docker rmi $IMAGE"
if [ -n "$created" ]; then
  kv '' 'that also deletes any voice installed in the container'
fi
say ''
exit 0
}

main "$@"
