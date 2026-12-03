#!/usr/bin/env bash
# Prints one warning line when the integration branch lacks commits from origin/master. It prints
# nothing when there is no origin/master or the branch already contains it. It always exits 0 and
# does not fetch, so the remote-tracking ref is only as current as the last fetch.
#
# Usage (from inside a worktree): scripts/origin-master-warning.sh <integration-branch>

branch="$1"

if ! git rev-parse --verify --quiet origin/master >/dev/null; then
  exit 0
fi
if git merge-base --is-ancestor origin/master "$branch"; then
  exit 0
fi

missing="$(git rev-list --count "$branch..origin/master")"
echo "warning: $branch lacks $missing origin/master commit(s); run git fetch origin and cut integration branches from origin/master"
exit 0
