# 04: Scoped layout runs cover every screen that renders a changed component

**What to build:** a ticket changed `SpellRow`; its scoped run (`ONLY="Spells cast"`) was green while "Spells" and "Builder Spells step" at 320 were red, found only later. The rule in `docs/agents/subagent-tiering.md` ("Run layout checks only when …, and only **scoped**: the scenarios your change touches") reads as "the ticket's feature". Reword it so the scope is every scenario that renders a component the change touched: find the component's importers, then the scenarios that open those screens.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The rule names the importer search as the way to pick `ONLY` terms.
- [ ] The rest of the bullet (one width, wide widths, `--integrated`, never the full suite) is unchanged.

## Constraints

- Markdown only; main session edits it.
