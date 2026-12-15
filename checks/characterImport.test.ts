import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_ACTIVE_BOOK_CODES } from "../src/constants/books.ts";
import type { CharacterClass, Folder } from "../src/types/character.ts";
import { runImport, type RunImportInput } from "../src/services/characterImport.ts";
import type { ImportBackup } from "../src/services/storage.ts";
import type { Compendium } from "../src/services/compendium.ts";
import { migrateCharacter } from "../src/rules/migrateCharacter.ts";
import { migrateSavedPicks } from "../src/rules/savedPicksMigration.ts";
import { integratedTestCompendium, makeChar, srdBaselineCompendium } from "./testUtils.ts";

const fighterId = "PHB/Fighter/Starting Proficiencies@1#skills:choice:from";
const fighter: CharacterClass = { className: "Fighter", source: "SRD", level: 1 };
const FIGHTER_SKILLS_PICKED = ["Athletics", "Perception"];

// An export file as the Export action writes it, holding the given characters and folders.
const fileText = (characters: unknown[], folders: unknown[] = []) =>
  JSON.stringify({ format: 1, exportedAt: "2026-12-15T00:00:00.000Z", characters, folders });

const folder = (id: string, name: string): Folder => ({ id, name, createdAt: 1, parentId: null });

const noopBackup = async () => {};

function input(overrides: Partial<RunImportInput>): RunImportInput {
  return {
    text: fileText([]),
    mode: "replace",
    current: { characters: [], folders: [] },
    activeBooks: DEFAULT_ACTIVE_BOOK_CODES,
    compendium: srdBaselineCompendium(),
    now: 1000,
    deps: { saveBackup: noopBackup },
    ...overrides,
  };
}

// A character saved before migrateSavedPicks: its skill picks sit in the legacy fields.
const legacyFighter = () => makeChar({
  classes: [fighter],
  chosenSkills: FIGHTER_SKILLS_PICKED,
  skillChoices: [{ id: "Class: Fighter", origin: "class", choose: 2, from: ["Athletics", "Perception", "History"], picked: FIGHTER_SKILLS_PICKED }],
});

test("an imported legacy-shaped character gets the load-time upgrade, migrateCharacter then migrateSavedPicks", async () => {
  const compendium = srdBaselineCompendium();
  const raw = JSON.parse(JSON.stringify(legacyFighter()));
  const expected = migrateSavedPicks(
    migrateCharacter(raw, compendium.for().races(), compendium.for().classes(), DEFAULT_ACTIVE_BOOK_CODES),
    compendium,
    DEFAULT_ACTIVE_BOOK_CODES,
  );
  assert.deepEqual(expected.proficiencyPicks?.[fighterId], FIGHTER_SKILLS_PICKED, "the fixture exercises the saved-picks move");

  const result = await runImport(input({ text: fileText([raw]), compendium }));
  assert.ok(result.ok);
  assert.deepEqual(result.characters, [expected]);
});

test("a file that fails to parse is refused with its reason, and neither the backup nor any state is produced", async () => {
  let saves = 0;
  const deps = { saveBackup: async () => { saves += 1; } };
  const notJson = await runImport(input({ text: "{not json", deps }));
  assert.equal(notJson.ok, false);
  assert.equal(saves, 0);

  const tooNew = await runImport(input({ text: JSON.stringify({ format: 99, exportedAt: "x", characters: [], folders: [] }), deps }));
  assert.deepEqual(tooNew, { ok: false, reason: "Update the app to import this file" });
  assert.equal(saves, 0);
});

test("a character that fails to upgrade refuses the import with a fixed reason, and no backup is saved", async () => {
  let saves = 0;
  const brokenCompendium = {
    for: () => { throw new Error("internal catalog detail"); },
  } as unknown as Compendium;
  const result = await runImport(input({
    text: fileText([makeChar({ id: "char_file" })]),
    compendium: brokenCompendium,
    deps: { saveBackup: async () => { saves += 1; } },
  }));
  assert.deepEqual(result, { ok: false, reason: "Import failed. Nothing was changed." });
  assert.equal(saves, 0);
});

test("the backup holds the library as it was and is saved before the result is returned", async () => {
  const events: string[] = [];
  let saved: ImportBackup | undefined;
  const current = { characters: [makeChar({ id: "char_mine", name: "Mine" })], folders: [folder("folder_mine", "Mine")] };
  const result = await runImport(input({
    text: fileText([makeChar({ id: "char_file", name: "From file" })]),
    mode: "add",
    current,
    deps: {
      saveBackup: async (backup) => {
        await new Promise(resolve => setImmediate(resolve));
        events.push("backup saved");
        saved = backup;
      },
    },
  }));
  events.push("result returned");
  assert.ok(result.ok);
  assert.deepEqual(events, ["backup saved", "result returned"]);
  assert.deepEqual(saved, { characters: current.characters, folders: current.folders, importedAt: 1000 });
});

test("a backup that fails to save rejects the import and returns no characters", async () => {
  await assert.rejects(runImport(input({
    text: fileText([makeChar({ id: "char_file" })]),
    deps: { saveBackup: async () => { throw new Error("disk full"); } },
  })), /disk full/);
});

test("the imported characters' missing books come back with the result", async () => {
  const foreign = makeChar({
    id: "char_foreign",
    originFeats: [{ level: 1, type: "feat", featName: "Sample Feat", featSource: "TST" }],
  });
  const result = await runImport(input({
    text: fileText([foreign]),
    mode: "add",
    activeBooks: ["PHB"],
    compendium: integratedTestCompendium(),
  }));
  assert.ok(result.ok);
  assert.deepEqual(result.missingBooks, ["TST"]);
});
