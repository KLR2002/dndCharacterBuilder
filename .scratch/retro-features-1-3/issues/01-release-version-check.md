# 01: A check catches a release whose version files disagree

**What to build:** tags v2.5.5 through v2.6.1 were pushed while `app.json` still said 2.5.1 / 20501, and nothing noticed. F-Droid reads the version from `app.json` at the tag, so it would have listed v2.6.1 as 2.5.1 and its update bot would have seen no new version. The release steps are in `docs/fdroid/README.md` ("Version codes", "Releasing a new version").

Two checks:

1. A test in `checks/` (run by `check:all`) that reads the repo's own files and fails, naming the file and the values, when:
   - `expo.version` in `app.json`, `version` in `package.json`, and `version` and `packages[""].version` in `package-lock.json` are not all equal;
   - `expo.android.versionCode` is not major·10000 + minor·100 + patch of that version (2.6.2 → 20602);
   - any of the four files `fastlane/metadata/android/en-US/changelogs/<10·versionCode + n>.txt` (n = 1…4) is missing;
   - any of those four files is over 500 characters (F-Droid's limit).
   Only the current versionCode's files are checked; older changelogs are left alone.
2. A CI job in `.github/workflows/ci.yml` that runs on a pushed `v*` tag and fails unless the tag is `v` + `expo.version`. Put the comparison in a small script (for example `scripts/check-release-tag.mjs <tag>`) so a test can drive it; the job calls the script with the tag name.

**Blocked by:** None (can start immediately)

**Status:** done

**Landed:** chore/retro-features-1-3 (merge of t3/retro-01-release-version-check @ 15de5655). `checks/releaseVersion.test.ts` (12 tests), `scripts/lib/releaseVersion.mjs`, `scripts/check-release-tag.mjs`, `release-tag` CI job. The CI job has not run on GitHub yet.

- [x] The version test passes on the current tree (2.6.2 / 20602, changelogs 206021–206024 present).
- [x] Each failure case is covered on invented inputs (a version mismatch between the files, a wrong versionCode, a missing changelog, a changelog over 500 characters), and each failure message names the file. Red first: the tests fail before the check exists.
- [x] The tag script exits non-zero for `v2.6.1` against version 2.6.2 and zero for `v2.6.2`; a test covers both.
- [x] `ci.yml` triggers on `v*` tags and the new job runs only for tags; the existing jobs keep their branch and PR triggers.
- [x] "Releasing a new version" in `docs/fdroid/README.md` says the check and the tag job exist, in one sentence.

## Constraints

- Follow `docs/agents/subagent-tiering.md`, section "Implementer Rules".
- No layout or Android runs: nothing here touches UI.
