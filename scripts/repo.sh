#!/usr/bin/env bash
set -euo pipefail
# Git for this project inside the Cowork sandbox.
#
# WHY THIS EXISTS: .git cannot live in the synced project folder. The mount
# corrupts git's lock-file commits (writing a lock file while git holds an
# mmap of the old file, then renaming, NUL-pads the result — reproducible on
# `git init`, unfixable via config; details in SKILL.md §9). So the repo
# lives on sandbox-local disk and its complete state is persisted into
# ./giga.bundle — a single ordinary file, which syncs to the host fine —
# after every commit. On a normal machine (e.g. Windows host, CI) you don't
# need any of this: `git clone giga.bundle giga` or plain `git init` works.
#
#   scripts/repo.sh init      create the sandbox repo — restores from
#                             ./giga.bundle when present, else starts empty
#   scripts/repo.sh git <…>   run any git command (worktree = project folder)
#   scripts/repo.sh save      persist all refs to ./giga.bundle  ← run after
#                             every commit; without it the history dies with
#                             the sandbox
#
# Typical session:
#   scripts/repo.sh init
#   scripts/repo.sh git add -A && scripts/repo.sh git commit -m "…"
#   scripts/repo.sh save

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GITDIR="${GIGA_GITDIR:-/tmp/giga-repo.git}"
BUNDLE="$ROOT/giga.bundle"
G() { git --git-dir="$GITDIR" --work-tree="$ROOT" "$@"; }

case "${1:-}" in
  init)
    if [ -e "$GITDIR" ]; then
      echo "repo already exists at $GITDIR ($(G log --oneline 2>/dev/null | wc -l) commits)"
      exit 0
    fi
    if [ -f "$BUNDLE" ]; then
      git clone --quiet --bare "$BUNDLE" "$GITDIR"
      git --git-dir="$GITDIR" config core.bare false
      G reset --quiet --mixed HEAD   # rebuild the index so status is clean
      echo "restored from giga.bundle: $(G log --oneline | head -1)"
    else
      git init --quiet --bare -b main "$GITDIR"
      git --git-dir="$GITDIR" config core.bare false
      echo "new empty repo at $GITDIR — commit, then run: scripts/repo.sh save"
    fi
    git --git-dir="$GITDIR" config user.name  "${GIT_AUTHOR_NAME:-Wilson}"
    git --git-dir="$GITDIR" config user.email "${GIT_AUTHOR_EMAIL:-wwu697@gmail.com}"
    ;;
  save)
    [ -e "$GITDIR" ] || { echo "no repo — run: scripts/repo.sh init" >&2; exit 1; }
    # build the bundle on local disk, then plain-copy to the mount (a direct
    # `git bundle create` onto the mount would use the corrupting lock+rename)
    tmp="$(mktemp /tmp/giga-bundle.XXXXXX)"
    G bundle create "$tmp" --all 2>/dev/null
    cp "$tmp" "$BUNDLE"
    G bundle verify "$BUNDLE" >/dev/null 2>&1
    echo "saved $(G log --oneline | wc -l) commit(s), all refs → giga.bundle ($(du -h "$BUNDLE" | cut -f1))"
    ;;
  git)
    shift; G "$@"
    ;;
  *)
    sed -n '3,26p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
    ;;
esac
