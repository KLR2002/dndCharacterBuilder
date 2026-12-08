# 01: The plain race finishes the Subrace step

**Status:** done
**Landed:** 188e39ab; check:all and check:live green; 3 plain-form tests red before the fix; live-catalog probe of all 96 Subrace step options: 3 stuck before, 0 after.
**Blocked by:** None

## Bug

With the integrated catalog, the Subrace step of the Creation Flow offers a row for the race with no subrace (`offersPlainRaceForm`, `src/components/builder/AncestrySection.tsx:208`; the race picker card offers the same row at line 652). Picking it saves the race with no `subraceName`. The step's validity (`isCreationStepValid`, case `"subrace"`, `src/rules/creationFlow.ts:197-200`) requires `findHeldRace(...).subrace != null`, so the step stays invalid and the user cannot go past it until they pick a named subrace. Review is invalid for the same reason.

A probe over every option the Subrace step offers in the live catalog (96 options, all books and default books) found exactly three stuck: the plain form of Dragonborn [PHB], Half-Elf [PHB] and Tiefling [PHB]. Every named and unnamed subrace record passes.

## What to build

The Subrace step is valid when the held race is the plain form the step offers: the character holds no `subraceName` and `offersPlainRaceForm(heldRace, srdBaselineRaces())` is true for the resolved race record. Everything else stays as it is: a race whose step offers no plain form still needs a subrace record.

`creationFlow.ts` already imports from `./ancestryEngine.ts` and `../services/compendium.ts`; take `offersPlainRaceForm` and `srdBaselineRaces` from there, the same inputs the picker uses.

## Acceptance Criteria

- [x] A draft holding Half-Elf [PHB], Dragonborn [PHB] or Tiefling [PHB] with no subrace, on the integrated test catalog, has a valid Subrace step, and `finishCreationStep` on that step advances to Background.
- [x] A draft holding Elf [PHB] with no subrace still has an invalid Subrace step (no plain form offered).
- [x] A draft holding Half-Elf with a named subrace stays valid.

## Verification

| Criterion | Seam | Evidence required |
| --- | --- | --- |
| all | `isCreationStepValid` / `finishCreationStep` in `src/rules/creationFlow.ts` | unit tests in `checks/creationFlow.test.ts` (or `creationFlowChanges.test.ts`), using the fixture catalog the existing `offersPlainRaceForm` test uses (`checks/ancestryEngine.test.ts:189`); red output pasted before the fix |
