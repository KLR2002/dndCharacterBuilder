# 0028 Spell Rolls Live in the Catalog

## Context
Casting a spell from the sheet rolls its dice. A spell's damage, healing and temporary HP dice, how they grow with a higher slot or with character level, and whether the spellcasting modifier is added exist in the source as tagged prose. Most of these spells are non-SRD.

## Decision
- A spell's Rolls are structured data on the spell record. The scraper extracts them from the source's tags and cantrip scaling data, with reviewed overrides for text it cannot parse, following ADR 0015. The app reads the field and names no spell.
- The SRD Baseline gets the same field through the grant enrichment step.
- The field is a Catalog Format change, so a synced catalog rolls nothing until it is synced again.

## Considered Options
- Parsing the rendered description in the app was rejected: rendering drops the tags that tell damage apart from other numbers.
- A table of dice by spell name in `src/` was rejected: it would bundle non-SRD rule content in the app (ADR 0014).
- Casting that only spends the slot, leaving the dice to the dice tray, was rejected: it saves too little to be worth a button.
