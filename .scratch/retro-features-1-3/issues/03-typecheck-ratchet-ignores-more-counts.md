# 03: The typecheck ratchet ignores the "... N more ..." count in messages

**What to build:** `scripts/typecheck-ratchet.mjs` identifies a baselined error by file, code and `normalizeMessage(message)` (`keyOf`, about line 89). tsc shortens long object types in messages to `"{ id: string; ...; ... 69 more ...; notes: string; }"`. Adding one field to `Character` changed that number in five unrelated baseline entries, so a commit failed the ratchet with no real new error, and the baseline had to be re-recorded.

Extend `normalizeMessage` so every `... <digits> more ...` becomes one fixed placeholder (for example `... N more ...`), then re-record the baseline once with `UPDATE_TYPECHECK_BASELINE=1 node scripts/typecheck-ratchet.mjs`. This ticket expects that re-record: the only changes in `checks/fixtures/typecheckBaseline.json` are the placeholders (and any entries that merge because they now share a key, with their counts summed).

**Blocked by:** None (can start immediately)

**Status:** done

**Landed:** chore/retro-features-1-3 @ 9fe98130, plus e2b80b70 (the same placeholder for a missing-properties "and N more."). 6 baseline entries changed to the "... N more ..." placeholder and 2 to "and N more.", none merged (58 entries, 298 errors).

- [x] Red first: a test in `checks/typecheckRatchet.test.ts` shows that two invented errors differing only in the `... N more ...` number compare as the same baselined error. It fails before the change.
- [x] Another test shows a message with a different text around the placeholder is still a new error.
- [x] The baseline is re-recorded through the recorder; the report lists every changed entry and why it changed.
- [x] `npm run typecheck:checks` and `npm run check:all` pass.

## Constraints

- Follow `docs/agents/subagent-tiering.md`, section "Implementer Rules". The baseline re-record above is the one this ticket allows.
- No layout or Android runs.
