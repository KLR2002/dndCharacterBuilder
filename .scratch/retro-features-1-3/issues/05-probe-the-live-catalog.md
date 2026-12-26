# 05: The probe recipe names the live catalog

**What to build:** a repair claimed "there are no XPHB copies" after probing the tracked snapshot; the live catalog had them with wrong rolls, and the user saw it on a device. The probe recipe in `AGENTS.md` names only `loadTestCatalogs()` (the snapshot). `npm run catalog:live` writes `.cache/live-catalog/catalog.json` (`scripts/build-live-catalog.mjs`), which no doc mentions. Add it to the probe recipe for questions about what the in-app sync produces.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `AGENTS.md` Navigation's probe line names `.cache/live-catalog/catalog.json` after `npm run catalog:live`, for questions about the synced catalog.

## Constraints

- Markdown only; main session edits it.
