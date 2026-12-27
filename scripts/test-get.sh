#!/bin/bash
# Test suite for public/get.sh. It stubs docker, curl, nvidia-smi and lspci on PATH, then
# walks every branch under real dash. It asserts the exit code, the text, and the stream
# that each line goes to. No Docker, no downloads.
#
#   bash scripts/test-get.sh            run everything
#   bash scripts/test-get.sh amd        run one scenario
#
# Run it from WSL or any Linux shell:
#   wsl bash /mnt/c/.../Mel/scripts/test-get.sh
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
SOURCE="$HERE/../public/get.sh"
ONLY=${1:-}
H=$(mktemp -d)
trap 'rm -rf "$H"' EXIT

# ---- stubs -----------------------------------------------------------------------------
mkdir -p "$H/bin"
cat > "$H/bin/docker" <<'EOF'
#!/bin/sh
a="$*"
[ -n "${DLOG:-}" ] && printf '%s\n' "$a" >> "$DLOG"
case "$a" in
  *"DockerRootDir"*)        echo /var/lib/docker; exit 0;;
  info*)                    [ "${SCEN:-}" = enginedown ] && exit 1
                            if [ "${SCEN:-}" = nosock ]; then
                              echo "permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock"   # ste-ignore docker's own text
                              exit 1
                            fi
                            exit 0;;
  "ps -a -q --filter"*)     [ "${SCEN:-}" = sigterm ] && echo 0123abcd; exit 0;;   # the label test: ours?
  "ps -a --filter"*)        case "${SCEN:-}" in reuse|byo|reusefail|sigreuse|update*) echo iris-voice;; esac; exit 0;;
  start*)                   [ "${SCEN:-}" = reusefail ] && exit 1; exit 0;;
  port*)                    echo 127.0.0.1:8080; exit 0;;
  "image inspect busybox"*) exit 1;;
  # The update scenarios: the tag moved to a new image, the container runs the old one.
  "image inspect -f"*)      case "${SCEN:-}" in update*) echo sha256:new;; esac; exit 0;;
  *"{{.Image}}"*)           case "${SCEN:-}" in update*) echo sha256:old;; esac; exit 0;;
  "image inspect"*)         case "${SCEN:-}" in reuse|byo|sigreuse|update*) exit 0;; *) exit 1;; esac;;
  cp*)
    if [ "${SCEN:-}" = updatecpfail ]; then
      echo "Error response from daemon: permission denied"; exit 1
    fi
    exit 0;;
  "image rm"*)              exit 0;;
  "run --rm --gpus all busybox"*)
    if [ "${SCEN:-}" = noplumbing ]; then
      echo "docker: Error response from daemon: OCI runtime create failed: nvidia-container-cli: initialization error: nvml error: driver not loaded: unknown"
      exit 125
    fi
    exit 0;;
  pull*)                    [ "${SCEN:-}" = pullfail ] && exit 1; echo "(stub) pull complete"; exit 0;;
  "run -d"*)
    case "${SCEN:-}:$a" in
      portclash:*127.0.0.1:8080:*)
        echo "docker: Error response from daemon: Bind for 127.0.0.1:8080 failed: port is already allocated."   # ste-ignore docker's own text
        exit 125;;
      conflict:*)
        echo 'docker: Error response from daemon: Conflict. The container name "/iris-voice" is already in use by container "0123abcd".'   # ste-ignore docker's own text
        exit 125;;
    esac
    if [ "${SCEN:-}" = runfail ]; then
      echo 'docker: Error response from daemon: could not select device driver "" with capabilities: [[gpu]].'   # ste-ignore docker's own text
      exit 125
    fi
    if [ "${SCEN:-}" = portsbusy ]; then
      echo "docker: Error response from daemon: Bind for 127.0.0.1:8080 failed: port is already allocated."   # ste-ignore docker's own text
      exit 125
    fi
    echo stubcontainerid; exit 0;;
  "rm -f"*)                 exit 0;;
  *"State.Running"*)        echo true; exit 0;;
  inspect*)
    case "${SCEN:-}" in                                  # ste-ignore:V1 docker's state words
      crashloop)  echo "restarting 4";;   # ste-ignore docker's state word
      exitedonce) echo "exited 0";;
      *)          echo "running 0";;   # ste-ignore docker's state word
    esac
    exit 0;;
  logs*)                    printf "server: torch.cuda.OutOfMemoryError: CUDA out of memory.\nserver: exiting\n"; exit 0;;   # ste-ignore a log sample
  "exec -it"*)              exit 0;;
  stop*)                    exit 0;;
  *)                        exit 0;;
esac
EOF
cat > "$H/bin/curl" <<'EOF'
#!/bin/sh
case "${SCEN:-}" in slow|crashloop|exitedonce) exit 22;; esac
# Ctrl-C or a kill during the wait. The harness writes the installer's PID to this file.
case "${SCEN:-}" in sigterm|sigreuse) kill -TERM "$(cat "$PIDFILE")"; exit 22;; esac
for u in "$@"; do :; done     # the URL is the last argument
case "$u" in
  */api/v1/voice)
    case "${SCEN:-}" in
      seed)     echo '{"ok":true,"override":false,"baked_voice":true,"baked_voice_synthetic":true,"voice_installed":true}';;
      seedold)  echo '{"ok":true,"override":false,"baked_voice":true,"voice_installed":true}';;
      ownvoice) echo '{"ok":true,"override":{"reference":"references/custom_voice.wav","seconds":7.5},"baked_voice":true,"baked_voice_synthetic":true,"voice_installed":true}';;
      *)        exit 22;;     # an older image has no such route
    esac
    exit 0;;
  */api/v1/status)
    ed=personal; [ "${SCEN:-}" = seedold ] && ed=byo
    echo '{"ok":true,"service":"iris-voice","phase":"warming","voice_ready":false,"edition":"'"$ed"'","gpu":{"vram_used_mb":5321},"events":[{"ts":1,"phase":"model_loading","msg":"x"}]}'
    exit 0;;
esac
case "${SCEN:-}" in
  # The server answers before the voice model is ready: one warm pass, then ready. Not
  # two: each pass sleeps 2 s, and on a slow runner two passes missed the 6 s limit.
  warming)
    n=$(cat "$PIDFILE.n" 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > "$PIDFILE.n"
    if [ "$n" -le 1 ]; then echo '{"ok":true,"voice_ready":false,"voice_installed":true}'
    else echo '{"ok":true,"voice_ready":true,"voice_installed":true}'; fi
    exit 0;;
  warmtimeout) echo '{"ok":true,"voice_ready":false,"voice_installed":true}'; exit 0;;
esac
if [ "${SCEN:-}" = byo ]; then echo '{"ok":true,"voice_ready":true,"voice_installed":false}'
else echo '{"ok":true,"voice_installed":true}'; fi
EOF
cat > "$H/bin/nvidia-smi" <<'EOF'
#!/bin/sh
case "${SCEN:-}" in
  smallgpu)  echo "NVIDIA GeForce GTX 1660 Ti, 6144, 546.33"; exit 0;;
  olddriver) echo "NVIDIA GeForce RTX 3090, 24576, 535.104.05"; exit 0;;
  olddriverminor) echo "NVIDIA GeForce RTX 4090, 24564, 550.40.07"; exit 0;;
  newdriverminor) echo "NVIDIA GeForce RTX 4090, 24564, 550.120"; exit 0;;
  amd|skipgpu|nosmi) exit 1;;
esac
echo "NVIDIA GeForce RTX 4070 SUPER, 12282, 610.74"
EOF
cat > "$H/bin/lspci" <<'EOF'
#!/bin/sh
case "${SCEN:-}" in
  amd|skipgpu) echo "0a:00.0 VGA compatible controller: Advanced Micro Devices, Inc. [AMD/ATI] Navi 32 [Radeon RX 7800 XT]";;   # ste-ignore lspci's own text
  nosmi) ;;
  *)     echo "01:00.0 VGA compatible controller: NVIDIA Corporation AD104 [GeForce RTX 4070 SUPER]";;
esac
exit 0
EOF
# xdg-open writes to the docker log, so a test can see whether the installer called it.
cat > "$H/bin/xdg-open" <<'EOF'
#!/bin/sh
[ -n "${DLOG:-}" ] && printf 'xdg-open %s\n' "$*" >> "$DLOG"
exit 0
EOF
chmod +x "$H"/bin/*

# Copies that finish inside a test: seconds instead of minutes, and a fixed answer in place
# of the keyboard, so a runner without a terminal cannot block. A read from /dev/null hits
# EOF and declines every scenario, which it did once. Two terminal tests are forced true, so
# every scenario takes the PROMPT branch and then the ATTACH branch whether or not the
# runner has a terminal. `[ -t 1 ]` is the one that matters: while it stayed false here,
# MEL_KEEP_RUNNING had no observable effect and the `keep` scenario could not fail. The
# sibling suite patches the same two ideas (test-get.ps1 rewrites IsInputRedirected).
patch_copy() {  # patch_copy <dest> <answer>
    sed -e 's/READY_TIMEOUT_S=600/READY_TIMEOUT_S=6/' \
        -e "s|read answer < /dev/tty|answer=$2|" \
        -e 's|(exec < /dev/tty)|true|' \
        -e 's|\[ -t 1 \]|true|' \
        -e 's|iris top </dev/tty|iris top|' \
        "$SOURCE" > "$1"
}
# Guard every sed: one that stops matching fails silently, and the suite still says PASS
# while the branch it meant to reach is never entered. That happened once already - the tty
# guard read `[ -r /dev/tty ]` until 2026-07-25, when access(2) on a 0666 device node was
# found to say "readable" with no controlling terminal.
for pat in 'READY_TIMEOUT_S=600' 'read answer < /dev/tty' '(exec < /dev/tty)' \
           '[ -t 1 ]' 'iris top </dev/tty'; do
    if ! grep -qF -- "$pat" "$SOURCE"; then
        echo "FAIL  harness: get.sh no longer contains '$pat', which this suite patches" >&2
        exit 1
    fi
done
patch_copy "$H/get.sh" y
patch_copy "$H/get-decline.sh" n
# Mixed case must be accepted, because get.ps1 lowercases the answer before it compares.
patch_copy "$H/get-mixedcase.sh" Yes

fails=0
runs=0

check() {   # check <scenario> <code> <out-fragments|> <err-fragments|> [absent-from-stdout|]
  scen=$1; want=$2; outfrags=$3; errfrags=$4; nofrags=${5:-}
  [ -n "$ONLY" ] && [ "$ONLY" != "$scen" ] && return 0
  runs=$((runs + 1))
  extra_env=""
  target="$H/get.sh"
  case "$scen" in
    yes)       extra_env="MEL_YES=1" ;;
    yeszero)   extra_env="MEL_YES=0" ;;
    updateyes) extra_env="MEL_YES=1" ;;
    display)   extra_env="DISPLAY=:0" ;;
    skipgpu)   extra_env="MEL_SKIP_GPU_CHECK=1" ;;
    keep)      extra_env="MEL_KEEP_RUNNING=1" ;;
    slow)      extra_env="IRIS_TUI=simple" ;;
    decline)   target="$H/get-decline.sh" ;;
    mixedcase) target="$H/get-mixedcase.sh" ;;
  esac
  # shellcheck disable=SC2086
  : > "$H/$scen.docker"
  # `exec` keeps the PID, so the curl stub can send a signal to the installer itself.
  # No display unless the scenario sets one: the runner's own DISPLAY must not change a result.
  env -u DISPLAY -u WAYLAND_DISPLAY SCEN="$scen" PATH="$H/bin:$PATH" DLOG="$H/$scen.docker" PIDFILE="$H/$scen.pid" \
      $extra_env sh -c 'echo $$ > "$1"; exec sh "$2"' sh "$H/$scen.pid" "$target" \
      >"$H/$scen.out" 2>"$H/$scen.err"
  code=$?
  problems=""
  [ "$code" != "$want" ] && problems="exit $code, expected $want"
  IFS='|'
  for f in $outfrags; do
    [ -n "$f" ] && ! grep -qF -- "$f" "$H/$scen.out" && problems="$problems; stdout has no '$f'"
  done
  for f in $errfrags; do
    [ -n "$f" ] && ! grep -qF -- "$f" "$H/$scen.err" && problems="$problems; stderr has no '$f'"
  done
  # A line that must NOT be there. Only an absence test can hold a branch that prints less.
  for f in $nofrags; do
    [ -n "$f" ] && grep -qF -- "$f" "$H/$scen.out" && problems="$problems; stdout has '$f'"
  done
  unset IFS
  # Problems belong on stderr, facts on stdout. A leak in either direction is a bug.
  grep -qE '^(Error|Warning):' "$H/$scen.out" && problems="$problems; an Error or Warning on stdout"
  if [ -n "$problems" ]; then
    printf 'FAIL  %-14s %s\n' "$scen" "${problems#; }"
    fails=$((fails + 1))
  else
    printf 'PASS  %-14s exit %s\n' "$scen" "$code"
  fi
}

# ---- static checks ---------------------------------------------------------------------
# ASCII is the invariant least able to afford a silent pass: one UTF-8 em-dash through
# `irm | iex` swallows the rest of get.ps1, and get.sh must stay readable by dash.
#
# `grep -qP '[\x80-\xFF]'` was WRONG here. busybox grep and BSD grep reject -P and exit 2;
# GNU grep rejects -P under a UTF-8 locale and exits 2. `2>/dev/null` hid the message, the
# `if` was false, and the else printed PASS on a file that was never read. `tr -d` is POSIX,
# needs no PCRE and no locale, and counts the offending bytes.
#
# Prove the mechanism before trusting it: the probe holds two bytes above 0x7F, so a count
# of anything but 2 means this check cannot see high bytes and must say so.
probe=$(printf 'a\303\251b' | LC_ALL=C tr -d '\000-\177' | wc -c | tr -dc '0-9')
if [ "${probe:-x}" != "2" ]; then
  echo "FAIL  ascii: the probe found ${probe:-no} high bytes, expected 2; this check is broken"
  fails=$((fails + 1))
else
  high=$(LC_ALL=C tr -d '\000-\177' < "$SOURCE" | wc -c | tr -dc '0-9')
  if [ "${high:-1}" != "0" ]; then
    echo "FAIL  ascii: ${high:-?} bytes above 0x7F"; fails=$((fails + 1))
  else
    echo 'PASS  ascii'
  fi
fi
if grep -q $'\r' "$SOURCE"; then
  echo 'FAIL  line endings: CRLF found, must be LF'; fails=$((fails + 1))
else
  echo 'PASS  lf'
fi
if dash -n "$SOURCE" 2>/dev/null || sh -n "$SOURCE"; then
  echo 'PASS  syntax'
else
  echo 'FAIL  syntax'; fails=$((fails + 1))
fi
# The register is the deliverable: these words must not come back.   ste-ignore
banned='usually|should still|comfortable|close to the line|Nothing is wrong|here is what|a bit|please|simply|unfortunately|feel free|might want|of course|as you can see'   # ste-ignore
if grep -qiE "$banned" "$SOURCE"; then
  echo "FAIL  copy lint: $(grep -oiE "$banned" "$SOURCE" | sort -u | tr '\n' ' ')"
  fails=$((fails + 1))
else
  echo 'PASS  copy lint'
fi

# ---- scenarios -------------------------------------------------------------------------
check enginedown 2 '' 'Error: the Docker engine is not active'
# Docker is active, but this user is not in the docker group.
check nosock     2 '' 'permission denied on docker.sock|usermod -aG docker|log out'
check amd        3 '' 'Error: this machine has no NVIDIA GPU|Detected|Radeon|Override'
check smallgpu   3 '' 'below the 10240 MiB minimum|GTX 1660'
check noplumbing 3 '' 'Docker cannot access the GPU|nvidia-container-cli|nvidia-ctk'
check decline    4 'Continue? [Y/n]|Cancelled.' ''
# `Yes` is the same answer as `yes`. get.ps1 lowercases before it compares; get.sh case-folds
# in the patterns. This scenario is the only guard on that parity.
check mixedcase  0 'Ready.' '' 'Cancelled.'
check reusefail  6 '' 'exists but failed to start|Inspect'
check pullfail   5 '' 'Error: image pull failed|toomanyrequests'
check runfail    6 '' 'Error: container failed to start|Docker'
check portsbusy  6 '' 'ports 8080-8083 are all in use'
# Another container holds 8080: move on to 8081.
check portclash  0 'Ready.' '' 'are all in use'
# The name became taken between the check and the start: use that container.
check conflict   0 'The installer starts the container iris-voice|Ready.' ''
check crashloop  7 '' 'does not stay active|restarting, 4 restarts|Log|Reset'   # ste-ignore:V1 docker's state words
# A container that exits ONCE, restarts 0: the crashloop stub satisfies both halves of the
# state test, so only this case can catch a slip in it.
check exitedonce 7 '' 'does not stay active|exited, 0 restarts'
# Nothing readable about the GPU must NOT refuse.
check nosmi      0 'not readable|Ready.' ''
# The override turns a refusal into a warning and continues.
check skipgpu    0 'Ready.' 'You set MEL_SKIP_GPU_CHECK'
# IRIS_TUI must ride on every reopen command that gets printed, the not-ready one included.
# get.ps1 printed this row without the flag until 2026-07-25, which undid its own detection.
check slow       7 'Studio|Progress|docker exec -it -e IRIS_TUI=simple iris-voice iris top' 'not ready after'
# The dashboard is the session (owner, 2026-07-21): when it closes, the container stops.
# `first` holds the default half of that contract, `keep` the opt-out half.
check first      0 'Mel installer|Image|Download|Location|Disk free|GPU|Duration|Ready.|Ctrl-C closes it and stops Mel|The dashboard closed|Container stopped.|offline until you start the container|Remove' ''
check reuse      0 'The installer starts the container|Ready.|Container stopped.' ''
check byo        0 'Voice|Install' 'this build has no voice'
# /health answers before the voice model loads. "Ready." waits for voice_ready.
check warming     0 'The voice model loads|warming; 5321 MiB GPU memory in use|Ready.' ''   # ste-ignore:V1 the engine's phase word
check warmtimeout 7 'Studio|Progress' 'voice model is not ready after' 'Ready.'
# The BYO seed voice: voice_installed is true, but it is not your voice.
check seed        0 'synthetic placeholder|iris voice add' ''
check seedold     0 'synthetic placeholder|iris voice add' ''
check ownvoice    0 'Ready.' '' 'placeholder'
check olddriver  0 'Ready.' 'below the 550.54'
# The major alone is not enough: 550.40 is too old, 550.120 is not.
check olddriverminor 0 'Ready.' 'below the 550.54'
check newdriverminor 0 'Ready.' ''
check yes        0 'You set MEL_YES' ''
# Only 1, true or yes turns a flag on. MEL_YES=0 counted as a yes until 2026-12.
check yeszero    0 'Continue? [Y/n]|Ready.' '' 'You set MEL_YES'   # ste-ignore:P1 the prompt's own text
# MEL_KEEP_RUNNING must leave the container up. The absence test is the whole scenario: the
# stop lines below are what a broken KEEP prints, and every exit-0 run prints Studio anyway.
check keep       0 'Ctrl-C closes it and Mel stays live|Studio|Dashboard|Stop' '' \
                   'The dashboard closed|Container stopped.'

# A newer image: the answer (y in this copy) replaces the container, after a backup of the
# voice clip. MEL_YES keeps it. A failed backup keeps it too: the clip can be in there.
check update       0 'A newer image is available|copied your voice clip|removes the container|Backup|Ready.' 'a new container does not have the voice'
check updateyes    0 'keeps the current container|Ready.' '' 'removes the container'
check updatecpfail 0 'Ready.' 'cannot copy your voice clip' 'removes the container'

# A signal during the wait removes the container that this run created, and only that one.
check sigterm    143 'Cancelled.' ''
check sigreuse   143 'Cancelled.' ''
# The docker calls each run made. `rm -f` is the one that can delete a voice.
rmcheck() {   # rmcheck <scenario> yes|no
  [ -n "$ONLY" ] && [ "$ONLY" != "$1" ] && return 0
  if grep -q '^rm -f' "$H/$1.docker"; then got=yes; else got=no; fi
  if [ "$got" = "$2" ]; then
    printf 'PASS  rm %-11s %s\n' "$1" "$2"
  else
    printf 'FAIL  rm %-11s docker rm -f: %s, expected %s\n' "$1" "$got" "$2"
    fails=$((fails + 1))
  fi
}
rmcheck sigterm   yes   # created by this run, never answered
rmcheck sigreuse  no    # here before this run: it can hold a voice
rmcheck runfail   no    # the failed start left no container with this run's label
rmcheck portsbusy no
rmcheck update    yes   # the user said yes, after the backup
rmcheck updateyes no
rmcheck updatecpfail no

# After the stop, `docker cp` and `docker exec` need `docker start` first.
startfirst() {   # startfirst <scenario>
  [ -n "$ONLY" ] && [ "$ONLY" != "$1" ] && return 0
  prev=$(grep -B1 'docker cp ' "$H/$1.out" | head -1)
  case "$prev" in
    *"docker start iris-voice"*) printf 'PASS  start-first %s\n' "$1" ;;
    *) printf 'FAIL  start-first %s: the line before docker cp is: %s\n' "$1" "$prev"
       fails=$((fails + 1)) ;;
  esac
}
startfirst byo
startfirst seed

# 550.120 is newer than 550.54: no driver warning.
if [ -z "$ONLY" ] || [ "$ONLY" = newdriverminor ]; then
  if grep -q 'below the 550.54' "$H/newdriverminor.err"; then
    echo 'FAIL  newdriverminor: a driver warning for 550.120'; fails=$((fails + 1))
  else
    echo 'PASS  newdriverminor: no driver warning'
  fi
fi

# A browser opens only with a display. Without one, xdg-open can start a text browser in
# this terminal.
check display    0 'Ready.' ''
xdgcheck() {   # xdgcheck <scenario> yes|no
  [ -n "$ONLY" ] && [ "$ONLY" != "$1" ] && return 0
  if grep -q '^xdg-open' "$H/$1.docker"; then got=yes; else got=no; fi
  if [ "$got" = "$2" ]; then
    printf 'PASS  xdg-open %-9s %s\n' "$1" "$2"
  else
    printf 'FAIL  xdg-open %-9s called: %s, expected %s\n' "$1" "$got" "$2"
    fails=$((fails + 1))
  fi
}
xdgcheck display yes
xdgcheck first   no

# ---- line budget -----------------------------------------------------------------------
# patch_copy forces the terminal tests true, so each run is the install, the dashboard
# hand-off line, and the epilogue that stays on screen after the dashboard closes.
for pair in first:26 reuse:14; do
  scen=${pair%%:*}; limit=${pair##*:}
  [ -n "$ONLY" ] && [ "$ONLY" != "$scen" ] && continue
  [ -f "$H/$scen.out" ] || continue
  n=$(grep -c '[^[:space:]]' "$H/$scen.out")
  if [ "$n" -gt "$limit" ]; then
    printf 'FAIL  budget %-9s %s lines, limit %s\n' "$scen" "$n" "$limit"
    fails=$((fails + 1))
  else
    printf 'PASS  budget %-9s %s lines, limit %s\n' "$scen" "$n" "$limit"
  fi
done

echo
if [ "$fails" -gt 0 ]; then
  echo "$fails failed of $runs scenarios plus static checks"
  exit 1
fi
echo "all passed ($runs scenarios plus static checks)"
