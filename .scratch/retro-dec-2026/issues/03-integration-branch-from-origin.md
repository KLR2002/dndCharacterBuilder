# 03: Integration branches start from origin/master

**Status:** done
**Landed:** e1c4b830, 3887ddcf (test environment typed in 983c1a89). Three red-green cases. An early run of the test wrote core.bare=true to the shared git config; it was reset, and the test now strips every GIT_ variable, which held under the hook. Gate on 983c1a89: check:all, layout:check (SRD, all widths) and layout:check --integrated at 320 passed.

## What to build

A branch cut from a stale local `master` (468 commits behind `origin/master`) produced a confusing history and an 859 KB review diff. Two changes:

- `docs/agents/subagent-tiering.md`, in the main session's part near "Brief contents": one line saying the main session cuts an integration branch from `origin/master` after `git fetch origin`, since local `master` can lag.
- `scripts/worktree.sh`: after merging the integration branch, when `origin/master` exists and is not an ancestor of the integration branch, print one warning line naming the number of `origin/master` commits the integration branch lacks (`git rev-list --count <branch>..origin/master`). A warning only: the script's exit status does not change. No network access (no fetch).

## Acceptance Criteria

- [x] The doc carries the line.
- [x] `worktree.sh` prints the warning for an integration branch missing `origin/master` commits, prints nothing extra when it contains `origin/master`, and prints nothing extra when there is no `origin` remote; the exit status is unchanged in all three.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| Warning | the warning logic | a test in `checks/` in the style of `checks/stopDevSince.test.ts` that builds a throwaway git repo with an `origin` and runs the warning (extract it into a small function or script the test can call if `worktree.sh` as a whole is too heavy to run), red before, green after |

`npm run check:all` passes.

## Constraints

- Keep the rest of `worktree.sh` unchanged.

## Blocked by

None
