import { ALL_BOOKS } from "../src/constants/books.ts";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import * as storage from "../src/services/storage.ts";
import assert from "node:assert/strict";
import { inMemoryCompendium, loadTestCatalog, makeChar, srdBaselineCompendium } from "./testUtils.ts";
import * as characterImport from "../src/services/characterImport.ts";
import { upgradeLoadedCharacter } from "../src/rules/loadedCharacterUpgrade.ts";
import type { AdditionalSpells, BackgroundData, ClassData, FeatData, RaceData } from "../src/types/dnd5e.ts";
import type { Character, Folder } from "../src/types/character.ts";
import type { Compendium } from "../src/services/compendium.ts";
import { migrateCharacter } from "../src/rules/migrateCharacter.ts";
import { migrateSavedPicks } from "../src/rules/savedPicksMigration.ts";
import * as rules from "../src/constants/rules.ts";
import { POINT_BUY_BUDGET, pointBuySpent } from "../src/rules/pointBuy.ts";
import { featSpellRuleChoices } from "../src/rules/choices/featSpells.ts";
import { pickRuleChoice } from "../src/rules/ruleChoices.ts";
import { grantedSpellClasses, grantedSpellFeats, grantedSpellSpells } from "./grantedSpellsFixture.ts";
import { reconcileForActiveBooks } from "../src/rules/characterReconciler.ts";
import * as folderTreeReal from "../src/rules/folderTree.ts";
import { effectiveFolderId } from "../src/rules/folderTree.ts";
import { applyCharacterUpdate } from "../src/context/characterUpdates.ts";
import { __setKvForTests, loadCharacters, saveCharacters } from "../src/services/storage.ts";
import * as compendiumStorage from "../src/services/compendiumStorage.ts";
import * as catalogUpdateNotice from "../src/services/catalogUpdateNotice.ts";
const { transpileModule, ModuleKind, JsxEmit } = createRequire(import.meta.url)("typescript");

// Execute the real provider without RN/a renderer dependency. State updates are
// deferred until render, as in React batching; effects run only after commit.
async function providerHarness(initial: unknown = [makeChar()], options: {
  settings?: object;
  loadAll?: typeof storage.loadAll;
  waitForInit?: boolean;
  races?: any[];
  classes?: any[];
  compendium?: any;
  /** The Compendium the app reads as current (for the open-character reconcile). Defaults to a stub. */
  catalog?: any;
  /** The beast download the provider calls. Defaults to one that turns the saved Skip Beasts setting off. */
  downloadBeasts?: (...args: unknown[]) => Promise<void>;
  /** Extra stored values, by storage key, present before the first load. */
  storedValues?: Record<string, string>;
  /** When set, the provider's Date.now() reads this object's `now`, so a test sets the time of each change. */
  clock?: { now: number };
} = {}) {
  // Writes still queued from an earlier harness must land in its KV before this one installs a fresh
  // one: loadAll enqueues a read behind them on the storage write queue, so awaiting it drains the queue.
  await storage.loadAll();
  const kv = new Map([["@dnd5e_characters", typeof initial === "string" ? initial : JSON.stringify(initial)]]);
  if (options.settings) kv.set("@dnd5e_app_settings", JSON.stringify(options.settings));
  for (const [key, value] of Object.entries(options.storedValues ?? {})) kv.set(key, value);
  storage.__setKvForTests(kv);
  const slots: any[] = [];
  const setters: any[] = [];
  let cursor = 0;
  let pending: (() => void)[] = [];
  let effects: (() => void)[] = [];
  let value: any;
  // The compendium is stubbed per harness: the real process-wide default would leak into other suites.
  let integrated: any = null;
  const react = {
    createContext: () => ({ Provider: "provider" }),
    createElement: (_: unknown, props: any) => { value = props.value; },
    useContext: () => value,
    useRef: (initial: unknown) => { const i = cursor++; return slots[i] ??= { current: initial }; },
    useState: (initial: unknown) => {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      setters[i] ??= (update: any) => pending.push(() => {
        slots[i] = typeof update === "function" ? update(slots[i]) : update;
      });
      return [slots[i], setters[i]];
    },
    useEffect: (effect: () => void, deps: unknown[]) => {
      const i = cursor++;
      if (!deps || !slots[i] || deps.some((dep, n) => !Object.is(dep, slots[i][n]))) effects.push(effect);
      slots[i] = deps;
    },
    useCallback: (callback: (...args: unknown[]) => unknown) => {
      const i = cursor++;
      slots[i] ??= { callback };
      return slots[i].callback;
    },
  };
  const exports: any = {};
  const source = readFileSync(new URL("../src/context/CharacterContext.tsx", import.meta.url), "utf8");
  const js = transpileModule(source, { compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React, esModuleInterop: true } }).outputText;
  class ClockDate extends Date {
    static now() { return options.clock ? options.clock.now : super.now(); }
  }
  runInNewContext(js, { exports, console, Date: ClockDate, require: (name: string) => {
    if (name === "react") return react;
    if (name.includes("compendiumStorage")) return {
      ...compendiumStorage,
      hasIntegratedCatalog: async () => false,
      loadCompendiumData: async () => options.compendium ?? null,
      clearCompendiumData: async () => {},
    };
    if (name.includes("runner")) return {
      runSavedIntegration: async () => ({
        hasIntegratedCatalog: true,
        catalogFormat: compendiumStorage.REQUIRED_CATALOG_FORMAT,
        integratedAt: new Date().toISOString(),
      }),
    };
    if (name.includes("storage")) return { ...storage, loadAll: options.loadAll ?? storage.loadAll };
    if (name.includes("characterUpdates")) return { applyCharacterUpdate };
    if (name.includes("migrateCharacter")) return { migrateCharacter };
    if (name.includes("savedPicksMigration")) return { migrateSavedPicks };
    if (name.includes("loadedCharacterUpgrade")) return { upgradeLoadedCharacter };
    if (name.includes("characterImport")) return characterImport;
    if (name.includes("characterReconciler")) return { reconcileForActiveBooks };
    if (name.includes("folderTree")) return {
      isSiblingNameTaken: folderTreeReal.isSiblingNameTaken,
      folderParentId: folderTreeReal.folderParentId,
      folderMoveProblem: folderTreeReal.folderMoveProblem,
      moveCharactersOutOf: folderTreeReal.moveCharactersOutOf,
      planFolderDelete: folderTreeReal.planFolderDelete,
      collapseFolderIn: folderTreeReal.collapseFolderIn,
      moveFolderIn: folderTreeReal.moveFolderIn,
      newFolderRecord: folderTreeReal.newFolderRecord,
      renameFolderIn: folderTreeReal.renameFolderIn,
    };
    if (name.endsWith("services/compendium")) return {
      integrate: (bundle: any) => { integrated = bundle; },
      revertToSrd: () => { integrated = null; },
      currentCompendium: () => options.catalog ?? {
        stale: integrated ? compendiumStorage.isCatalogStale(integrated) : false,
        lacksBeasts: integrated ? !integrated.beasts?.length : false,
        for: () => ({ races: () => options.races ?? [], classes: () => options.classes ?? [], backgrounds: () => [] }),
      },
    };
    if (name.includes("constants/rules")) return rules;
    if (name.includes("constants/books")) return { DEFAULT_ACTIVE_BOOK_CODES: [], SRD_SOURCE: "SRD" };
    if (name.includes("builderTransitions")) return { checkActiveBooksIntegrity: () => [] };
    if (name.includes("beastDownload")) return { downloadBeasts: options.downloadBeasts ?? (async () => {
      integrated = { ...integrated, beasts: [{ name: "Invented Beast", source: "TST" }] };
      await storage.updateSettings({ skipBeasts: false });
    }) };
    if (name.includes("browserClient")) return { BrowserToolsClient: class {} };
    if (name.includes("catalogUpdateNotice")) return catalogUpdateNotice;
    if (name.includes("e2eSeedHook")) return { runE2eSeedHook: async () => {} };
    if (name === "react-native") return { Platform: { OS: "ios" } };
    throw new Error(`Unexpected provider import: ${name}`);
  } });
  function commit() {
    const updates = pending; pending = []; updates.forEach(update => update());
    cursor = 0; exports.CharacterProvider({ children: null });
  }
  function flushEffects() {
    const committed = effects; effects = []; committed.forEach(effect => effect());
  }
  function render() { commit(); flushEffects(); }
  commit();
  const mountEffects = [...effects];
  flushEffects();
  if (options.waitForInit !== false) {
    render();
    // The load path awaits the seed hook before queueing its read; render until initialization settles.
    for (let i = 0; i < 100 && value.isLoading; i++) {
      await new Promise(resolve => setImmediate(resolve));
      render();
    }
  }
  return { get value() { return value; }, render, commit, flushEffects, kv,
    replayMountEffects: () => mountEffects.forEach(effect => effect()) };
}

test("provider exposes catalogStale for a stale loaded catalog, and a successful re-sync clears it", async () => {
  try {
    const stale = await providerHarness([], { compendium: { hasIntegratedCatalog: true, races: [], classes: [] } });
    assert.equal(stale.value.isIntegrated, true, "a stale catalog is still loaded");
    assert.equal(stale.value.catalogStale, true);

    const current = await providerHarness([], { compendium: { hasIntegratedCatalog: true, catalogFormat: compendiumStorage.REQUIRED_CATALOG_FORMAT, races: [], classes: [] } });
    assert.equal(current.value.catalogStale, false);

    const srd = await providerHarness([], { compendium: null });
    assert.equal(srd.value.isIntegrated, false);
    assert.equal(srd.value.catalogStale, false, "the SRD Baseline is never stale");

    const resync = await providerHarness([], { compendium: { hasIntegratedCatalog: true, races: [], classes: [] } });
    assert.equal(resync.value.catalogStale, true);
    // The sync's state updates are queued until a render; its settings write is not awaited here.
    resync.value.triggerIntegration();
    await new Promise(resolve => setImmediate(resolve));
    resync.render();
    assert.equal(resync.value.catalogStale, false);
  } finally {
    // Nothing to restore: the compendium is stubbed per harness.
  }
});

test("provider uses latest state, migrates loaded records and persists rapid updates", async () => {
  const h = await providerHarness([makeChar({ knownSpells: [{ name: "Light", source: "PHB", className: "" }] })]);
  assert.equal(h.value.characters[0].knownSpells[0].ownerKey, "unknown__unknown");
  const first = h.value.updateCharacter("char_test", (c: Character) => ({ ...c, tempHp: 5 }));
  const second = h.value.updateCharacter("char_test", (c: Character) => ({ ...c, tempHp: c.tempHp + 3 }));
  h.render();
  await Promise.all([first, second]);
  assert.equal(h.value.characters[0].tempHp, 8);
  assert.equal((await storage.loadCharacters())[0].tempHp, 8);
});

test("provider deleteCharacter/createFolder and old partial updates still work after refactor", async () => {
  const h = await providerHarness();
  const update = h.value.updateCharacter("char_test", { notes: "retained" });
  const folderA = h.value.createFolder(" First ");
  const folderB = h.value.createFolder("Second");
  h.render();
  const [, first] = await Promise.all([update, folderA, folderB]);
  assert.equal(h.value.folders.length, 2);
  assert.equal(first.name, "First");
  assert.equal(h.value.characters[0].notes, "retained");
  const move = h.value.moveCharacterToFolder("char_test", first.id);
  h.render(); await move;
  await renderUntil(h, h.value.deleteFolder(first.id));
  assert.equal(h.value.characters[0].folderId, null);
  assert.equal((await storage.loadCharacters())[0].folderId, null);
  const remove = h.value.deleteCharacter("char_test");
  h.render(); await remove;
  assert.equal(h.value.characters.length, 0);
  assert.equal((await storage.loadCharacters()).length, 0);
  assert.equal((await storage.loadFolders()).length, 1);
  const createA = h.value.createCharacter({ name: " New Hero " });
  const createB = h.value.createCharacter({ name: "Another Hero" });
  h.render();
  const [created] = await Promise.all([createA, createB]);
  assert.equal(created.name, "New Hero");
  assert.equal(created.pactSlotsUsed, 0);
  assert.equal(h.value.characters.length, 2);
  assert.equal((await storage.loadCharacters()).length, 2);
});

test("an update committed after the last save is persisted before its promise resolves", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  // A renders+commits; its persistence effect has not flushed yet.
  const a = h.value.updateCharacter("char_test", { notes: "first" });
  h.commit();
  // Update B is queued in the commit/effect gap, before A's effect runs.
  let bResolved = false;
  const b = h.value.updateCharacter("char_test", { notes: "second" }).then(() => { bResolved = true; });
  h.flushEffects();
  await a;
  // A's save may resolve while B is still queued; B must wait for its own disk write.
  if (bResolved) {
    assert.equal(JSON.parse(h.kv.get("@dnd5e_characters")!)[0].notes, "second",
      "B was acknowledged before its data reached disk");
  }
  assert.equal(bResolved, false, "B must remain pending until its snapshot is saved");
  assert.equal(JSON.parse(h.kv.get("@dnd5e_characters")!)[0].notes, "first");
  h.render();
  await b;
  assert.equal(JSON.parse(h.kv.get("@dnd5e_characters")!)[0].notes, "second");
});

test("a failed folder snapshot does not reject an uncommitted folder mutation", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const set = h.kv.set.bind(h.kv);
  h.kv.set = () => { throw new Error("disk full"); };
  const a = h.value.createFolder("First");
  const rejected = assert.rejects(a, /disk full/);
  h.commit();
  let bSettled = false;
  const b = h.value.createFolder("Second");
  void b.then(() => { bSettled = true; }, () => { bSettled = true; });
  h.flushEffects();
  await rejected;
  assert.equal(bSettled, false, "A's failure must not settle B");
  h.kv.set = set;
  h.render();
  await b;
  assert.deepEqual((await storage.loadFolders()).map(folder => folder.name), ["First", "Second"]);
});

test("createFolder files a trimmed folder under its parent and saves it", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const trips = h.value.createFolder("Trips");
  h.render();
  const trip = await trips;
  const day = h.value.createFolder(" Day 1 ", trip.id);
  h.render();
  const created = await day;
  assert.equal(created.name, "Day 1");
  assert.equal(created.parentId, trip.id);
  assert.deepEqual(
    (await storage.loadFolders()).map(f => [f.name, f.parentId ?? null]),
    [["Trips", null], ["Day 1", trip.id]],
  );
});

test("createFolder rejects an empty name and leaves storage unchanged", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const first = h.value.createFolder("Camp");
  h.render();
  await first;
  const before = h.kv.get("@dnd5e_folders");
  const empty = h.value.createFolder("   ");
  const rejected = assert.rejects(empty, /name/i);
  h.render();
  await rejected;
  assert.equal(h.kv.get("@dnd5e_folders"), before);
  assert.equal((await storage.loadFolders()).length, 1);
});

test("createFolder rejects a name a sibling already has, ignoring case, and leaves storage unchanged", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const camp = h.value.createFolder("Camp");
  h.render();
  await camp;
  const before = h.kv.get("@dnd5e_folders");
  const taken = h.value.createFolder(" camp ");
  const rejected = assert.rejects(taken, /already/);
  h.render();
  await rejected;
  assert.equal(h.kv.get("@dnd5e_folders"), before);
  const underCamp = h.value.createFolder("camp", (await storage.loadFolders())[0].id);
  h.render();
  assert.equal((await underCamp).name, "camp");
});

test("two concurrent creates of one name under one parent accept one and reject the other", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const trips = h.value.createFolder("Trips");
  h.render();
  const trip = await trips;
  const a = h.value.createFolder("Day 1", trip.id);
  const b = h.value.createFolder("day 1", trip.id);
  const results = [a, b].map(p => p.then(() => "accepted", () => "rejected"));
  h.render();
  assert.deepEqual(await Promise.all(results), ["accepted", "rejected"]);
  assert.deepEqual(
    (await storage.loadFolders()).filter(f => f.parentId === trip.id).map(f => f.name),
    ["Day 1"],
  );
});

test("createFolder under a parent deleted before the create runs is refused and the folder is not saved", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const camp = await renderUntil(h, h.value.createFolder("Camp"));
  const removed = h.value.deleteFolder(camp.id);
  const created = h.value.createFolder("Late", camp.id);
  const rejected = assert.rejects(created, { message: "Folder not found." });
  await renderUntil(h, removed);
  await rejected;
  assert.deepEqual(await storage.loadFolders(), []);
});

test("renameFolder trims the name, saves it, and leaves id, parent and contents alone", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const trips = h.value.createFolder("Trips");
  h.render();
  const trip = await trips;
  const day = h.value.createFolder("Day 1", trip.id);
  h.render();
  const day1 = await day;
  const charId = (await storage.loadCharacters())[0].id;
  const moved = h.value.moveCharacterToFolder(charId, trip.id);
  h.render();
  await moved;
  const renamed = h.value.renameFolder(trip.id, "  Journeys ");
  h.render();
  await renamed;
  assert.deepEqual(
    (await storage.loadFolders()).map(f => [f.id, f.name, f.parentId ?? null]),
    [[trip.id, "Journeys", null], [day1.id, "Day 1", trip.id]],
  );
  assert.equal((await storage.loadCharacters())[0].folderId, trip.id);
});

test("renameFolder rejects a name a sibling already has, ignoring case, and leaves storage unchanged", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const camp = h.value.createFolder("Camp");
  h.render();
  await camp;
  const trips = h.value.createFolder("Trips");
  h.render();
  const trip = await trips;
  const before = h.kv.get("@dnd5e_folders");
  const taken = h.value.renameFolder(trip.id, "camp");
  const rejected = assert.rejects(taken, /already/);
  h.render();
  await rejected;
  assert.equal(h.kv.get("@dnd5e_folders"), before);
  assert.deepEqual((await storage.loadFolders()).map(f => f.name), ["Camp", "Trips"]);
});

test("renameFolder rejects an empty name and leaves storage unchanged", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const camp = h.value.createFolder("Camp");
  h.render();
  const folder = await camp;
  const before = h.kv.get("@dnd5e_folders");
  const empty = h.value.renameFolder(folder.id, "   ");
  const rejected = assert.rejects(empty, /required/);
  h.render();
  await rejected;
  assert.equal(h.kv.get("@dnd5e_folders"), before);
});

test("renameFolder accepts a folder's own name in another case", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const camp = h.value.createFolder("Camp");
  h.render();
  const folder = await camp;
  const renamed = h.value.renameFolder(folder.id, "camp");
  h.render();
  await renamed;
  assert.deepEqual((await storage.loadFolders()).map(f => [f.id, f.name]), [[folder.id, "camp"]]);
});

test("two concurrent renames to one sibling name accept one and reject the other", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const camp = h.value.createFolder("Camp");
  h.render();
  const campFolder = await camp;
  const trips = h.value.createFolder("Trips");
  h.render();
  const tripFolder = await trips;
  const a = h.value.renameFolder(campFolder.id, "Lodge");
  const b = h.value.renameFolder(tripFolder.id, "lodge");
  const results = [a, b].map(p => p.then(() => "accepted", () => "rejected"));
  h.render();
  assert.deepEqual(await Promise.all(results), ["accepted", "rejected"]);
  assert.deepEqual((await storage.loadFolders()).map(f => f.name), ["Lodge", "Trips"]);
});

async function seedMovableFolders(h: Awaited<ReturnType<typeof providerHarness>>) {
  const make = async (name: string, parentId: string | null = null) => {
    const created = h.value.createFolder(name, parentId);
    h.render();
    return created;
  };
  const roads = await make("Roads");
  const trips = await make("Trips", roads.id);
  const day = await make("Day 1", trips.id);
  const night = await make("Night", day.id);
  const camp = await make("Camp");
  const misc = await make("Misc");
  const miscTrips = await make("Trips", misc.id);
  return { roads, trips, day, night, camp, misc, miscTrips };
}

test("moveFolder re-parents a folder into a free place and saves only that change", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const { trips, camp } = await seedMovableFolders(h);
  const before = (await storage.loadFolders()).map(f => [f.id, f.name, f.parentId ?? null]);
  const moved = h.value.moveFolder(trips.id, camp.id);
  h.render();
  await moved;
  assert.deepEqual(
    (await storage.loadFolders()).map(f => [f.id, f.name, f.parentId ?? null]),
    before.map(([id, name, parentId]) => [id, name, id === trips.id ? camp.id : parentId]),
  );
});

test("moveFolder rejects a folder into itself or into its subtree at any depth, leaving data unchanged", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const { trips, day, night } = await seedMovableFolders(h);
  const before = h.kv.get("@dnd5e_folders");
  const attempts = [
    [trips.id, trips.id],
    [trips.id, day.id],
    [trips.id, night.id],
  ] as const;
  for (const [id, parentId] of attempts) {
    const rejected = assert.rejects(h.value.moveFolder(id, parentId), { message: "Folder can't go there." });
    h.render();
    await rejected;
  }
  assert.equal(h.kv.get("@dnd5e_folders"), before);
});

test("folder edits stamp updatedAt with the clock, and collapsing a folder does not", { timeout: 3000 }, async () => {
  const clock = { now: 1000 };
  const h = await providerHarness(undefined, { clock });
  const stampOf = (id: string) => h.value.folders.find((f: Folder) => f.id === id)?.updatedAt;

  clock.now = 1000;
  const roads = await renderUntil(h, h.value.createFolder("Roads"));
  assert.equal(stampOf(roads.id), 1000, "createFolder");

  clock.now = 2000;
  const trips = await renderUntil(h, h.value.createFolder("Trips", roads.id));
  clock.now = 2500;
  const day = await renderUntil(h, h.value.createFolder("Day 1", trips.id));
  clock.now = 3000;
  const camp = await renderUntil(h, h.value.createFolder("Camp"));

  clock.now = 4000;
  await renderUntil(h, h.value.renameFolder(camp.id, "Campfire"));
  assert.equal(stampOf(camp.id), 4000, "renameFolder");

  clock.now = 5000;
  await renderUntil(h, h.value.moveFolder(trips.id, camp.id));
  assert.equal(stampOf(trips.id), 5000, "moveFolder");
  assert.equal(stampOf(day.id), 2500, "moveFolder leaves the moved folder's subfolders alone");

  clock.now = 6000;
  await renderUntil(h, h.value.setFolderCollapsed(camp.id, true));
  assert.equal(h.value.folders.find((f: Folder) => f.id === camp.id)?.collapsed, true);
  assert.equal(stampOf(camp.id), 4000, "setFolderCollapsed");

  await renderUntil(h, h.value.moveCharacterToFolder("char_test", trips.id));
  clock.now = 7000;
  await renderUntil(h, h.value.deleteFolder(trips.id));
  assert.equal(stampOf(day.id), 7000, "deleteFolder stamps the subfolder it moves up");
  const moved = h.value.characters.find((c: Character) => c.id === "char_test");
  assert.equal(moved?.folderId, camp.id);
  assert.equal(moved?.updatedAt, 7000, "deleteFolder stamps the character it moves out");
});

test("moveFolder into a clashing place names the clash", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const { trips, misc } = await seedMovableFolders(h);
  const before = h.kv.get("@dnd5e_folders");
  const rejected = assert.rejects(h.value.moveFolder(trips.id, misc.id), { message: "A folder with this name is already here." });
  h.render();
  await rejected;
  assert.equal(h.kv.get("@dnd5e_folders"), before);
});

test("renameFolder on a missing folder rejects with Folder not found. and leaves storage unchanged", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const camp = h.value.createFolder("Camp");
  h.render();
  await camp;
  const before = h.kv.get("@dnd5e_folders");
  const rejected = assert.rejects(h.value.renameFolder("missing", "Other"), { message: "Folder not found." });
  h.render();
  await rejected;
  assert.equal(h.kv.get("@dnd5e_folders"), before);
});

test("a nested folder may take a name held only under another parent, and is refused for a sibling's name", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const { trips, day, night } = await seedMovableFolders(h);
  const dusk = h.value.createFolder("Dusk", trips.id);
  h.render();
  await dusk;

  // "Trips" is held by Roads and by Misc, not by Day 1's children.
  const renamed = h.value.renameFolder(night.id, "Trips");
  h.render();
  await renamed;
  assert.equal((await storage.loadFolders()).find(f => f.id === night.id)?.name, "Trips");

  // "Dusk" is a sibling of Day 1 under Trips: the rename is refused and nothing is saved.
  const before = h.kv.get("@dnd5e_folders");
  const taken = h.value.renameFolder(day.id, "dusk");
  const rejected = assert.rejects(taken, { message: "A folder with this name is already here." });
  h.render();
  await rejected;
  assert.equal(h.kv.get("@dnd5e_folders"), before);
});

test("moveFolder to Uncategorized sets the parent to none", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const { day } = await seedMovableFolders(h);
  const moved = h.value.moveFolder(day.id, null);
  h.render();
  await moved;
  assert.equal((await storage.loadFolders()).find(f => f.id === day.id)?.parentId, null);
});

test("moveFolder on a missing folder rejects and leaves storage unchanged", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  await seedMovableFolders(h);
  const before = h.kv.get("@dnd5e_folders");
  const rejected = assert.rejects(h.value.moveFolder("missing", null), /can't go there/);
  h.render();
  await rejected;
  assert.equal(h.kv.get("@dnd5e_folders"), before);
});

test("two concurrent moves that would give one parent a clash accept one and reject the other", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const { roads, camp, misc } = await seedMovableFolders(h);
  const roadsNight = h.value.createFolder("Night", roads.id);
  h.render();
  const miscNight = h.value.createFolder("Night", misc.id);
  h.render();
  const [roadsNightFolder, miscNightFolder] = await Promise.all([roadsNight, miscNight]);
  const a = h.value.moveFolder(roadsNightFolder.id, camp.id);
  const b = h.value.moveFolder(miscNightFolder.id, camp.id);
  const results = [a, b].map(p => p.then(() => "accepted", () => "rejected"));
  h.render();
  assert.deepEqual(await Promise.all(results), ["accepted", "rejected"]);
  assert.deepEqual(
    (await storage.loadFolders()).filter(f => f.parentId === camp.id).map(f => f.name),
    ["Night"],
  );
});

test("setFolderCollapsed saves the flag on that folder only and leaves characters and updatedAt alone", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const trips = h.value.createFolder("Trips");
  h.render();
  const trip = await trips;
  const camp = h.value.createFolder("Camp");
  h.render();
  const campFolder = await camp;
  const before = (await storage.loadCharacters())[0];
  const collapsed = h.value.setFolderCollapsed(trip.id, true);
  h.render();
  await collapsed;
  const saved = await storage.loadFolders();
  assert.equal(saved.find(f => f.id === trip.id)?.collapsed, true);
  assert.equal(saved.find(f => f.id === campFolder.id)?.collapsed, undefined);
  assert.deepEqual((await storage.loadCharacters())[0], before);
  const expanded = h.value.setFolderCollapsed(trip.id, false);
  h.render();
  await expanded;
  assert.equal((await storage.loadFolders()).find(f => f.id === trip.id)?.collapsed, false);
  assert.deepEqual((await storage.loadCharacters())[0], before);
});

test("setFolderCollapsed on a missing folder rejects like renameFolder and leaves storage unchanged", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const camp = h.value.createFolder("Camp");
  h.render();
  await camp;
  const before = h.kv.get("@dnd5e_folders");
  const missing = h.value.setFolderCollapsed("missing", true);
  const rejected = assert.rejects(missing, /not found/);
  h.render();
  await rejected;
  assert.equal(h.kv.get("@dnd5e_folders"), before);
});

test("no-op collection mutations settle and later edits survive acknowledgement cleanup", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const noop = h.value.updateCharacter("missing", (c: Character) => c);
  const remove = h.value.deleteFolder("missing");
  h.render();
  await Promise.all([noop, remove]);
  h.render(); // Apply acknowledgement cleanup without another write.
  const edit = h.value.updateCharacter("char_test", { notes: "after cleanup" });
  const folder = h.value.createFolder("After cleanup");
  h.render();
  await Promise.all([edit, folder]);
  assert.equal((await storage.loadCharacters())[0].notes, "after cleanup");
  assert.equal((await storage.loadFolders())[0].name, "After cleanup");
});

// Runs the provider's pending renders until the promise settles, as React does between saves.
async function renderUntil(h: Awaited<ReturnType<typeof providerHarness>>, promise: Promise<any>): Promise<any> {
  let done = false;
  promise.then(() => { done = true; }, () => { done = true; });
  for (let i = 0; i < 200 && !done; i++) {
    await new Promise(resolve => setImmediate(resolve));
    h.render();
  }
  return promise;
}

test("deleteFolder moves the contents one level up and renames a clashing subfolder, read back from storage", { timeout: 3000 }, async () => {
  const h = await providerHarness([makeChar({ id: "aria" }), makeChar({ id: "bo" })]);
  const roads = await renderUntil(h, h.value.createFolder("Roads"));
  const trips = await renderUntil(h, h.value.createFolder("Trips", roads.id));
  const tripsDay = await renderUntil(h, h.value.createFolder("Day 1", trips.id));
  await renderUntil(h, h.value.createFolder("Day 1", roads.id));
  await renderUntil(h, h.value.moveCharacterToFolder("aria", trips.id));
  await renderUntil(h, h.value.moveCharacterToFolder("bo", tripsDay.id));

  await renderUntil(h, h.value.deleteFolder(trips.id));

  const folders = await storage.loadFolders();
  assert.deepEqual(
    folders.map(f => [f.name, f.parentId]),
    [["Roads", null], ["Day 1 (2)", roads.id], ["Day 1", roads.id]],
  );
  assert.equal(folders[1].id, tripsDay.id);
  const characters = await storage.loadCharacters();
  assert.deepEqual(characters.map(c => [c.id, c.folderId]), [["aria", roads.id], ["bo", tripsDay.id]]);
  assert.deepEqual(Array.from(h.value.folders as { name: string }[], f => f.name), ["Roads", "Day 1 (2)", "Day 1"]);
});

test("deleting a top-level folder moves its contents to Uncategorized", { timeout: 3000 }, async () => {
  const h = await providerHarness([makeChar({ id: "aria" })]);
  const camp = await renderUntil(h, h.value.createFolder("Camp"));
  const night = await renderUntil(h, h.value.createFolder("Night", camp.id));
  await renderUntil(h, h.value.moveCharacterToFolder("aria", camp.id));

  await renderUntil(h, h.value.deleteFolder(camp.id));

  assert.deepEqual((await storage.loadFolders()).map(f => [f.id, f.parentId]), [[night.id, null]]);
  assert.deepEqual((await storage.loadCharacters()).map(c => c.folderId), [null]);
  assert.deepEqual(h.value.characters.map((c: Character) => c.folderId), [null]);
});

test("a failed folder save rejects deleteFolder and leaves the character and the saved folders where they were", { timeout: 3000 }, async () => {
  const h = await providerHarness([makeChar({ id: "aria" })]);
  const camp = await renderUntil(h, h.value.createFolder("Camp"));
  const night = await renderUntil(h, h.value.createFolder("Night", camp.id));
  await renderUntil(h, h.value.moveCharacterToFolder("aria", camp.id));
  const foldersBefore = h.kv.get("@dnd5e_folders");

  // The in-memory folders are not asserted here: the provider keeps the unsaved change and retries it on the next save.
  const set = h.kv.set.bind(h.kv);
  h.kv.set = (key: string, value: string) => {
    if (key === "@dnd5e_folders") throw new Error("disk full");
    return set(key, value);
  };
  await assert.rejects(renderUntil(h, h.value.deleteFolder(camp.id)), /disk full/);
  h.kv.set = set;

  assert.equal(h.kv.get("@dnd5e_folders"), foldersBefore);
  assert.deepEqual((await storage.loadFolders()).map(f => [f.id, f.parentId ?? null]), [[camp.id, null], [night.id, camp.id]]);
  assert.deepEqual(h.value.characters.map((c: Character) => c.folderId), [camp.id]);
  assert.deepEqual((await storage.loadCharacters()).map(c => c.folderId), [camp.id]);
});

test("a failed character save after the folder save leaves the subfolders re-parented and the character on the deleted id", { timeout: 3000 }, async () => {
  const h = await providerHarness([makeChar({ id: "aria" })]);
  const camp = await renderUntil(h, h.value.createFolder("Camp"));
  const night = await renderUntil(h, h.value.createFolder("Night", camp.id));
  await renderUntil(h, h.value.moveCharacterToFolder("aria", camp.id));

  // Each save writes the characters key before the folders key, so the characters write fails only once a folder
  // save has landed: the folder save is the first write after this point.
  const set = h.kv.set.bind(h.kv);
  let foldersWritten = false;
  h.kv.set = (key: string, value: string) => {
    if (key === "@dnd5e_characters" && foldersWritten) throw new Error("disk full");
    if (key === "@dnd5e_folders") foldersWritten = true;
    return set(key, value);
  };
  await assert.rejects(renderUntil(h, h.value.deleteFolder(camp.id)), /disk full/);
  h.kv.set = set;

  // Known failure window: the folder save has landed, so the subfolder is top-level, while the character still names
  // the deleted id. effectiveFolderId reads that id as Uncategorized.
  const folders = await storage.loadFolders();
  assert.deepEqual(folders.map(f => [f.id, f.parentId ?? null]), [[night.id, null]]);
  const [aria] = await storage.loadCharacters();
  assert.equal(aria.folderId, camp.id);
  assert.equal(effectiveFolderId(folders, aria), null);
});

test("provider mutation rejects failed storage writes and a later edit can retry", async () => {
  const h = await providerHarness();
  const set = h.kv.set.bind(h.kv);
  h.kv.set = () => { throw new Error("disk full"); };
  const update = h.value.updateCharacter("char_test", { notes: "not yet saved" });
  const rejected = assert.rejects(update, /disk full/);
  h.render(); await rejected;
  h.kv.set = set;
  const retry = h.value.updateCharacter("char_test", (c: Character) => c);
  h.render(); await retry;
  assert.equal((await storage.loadCharacters())[0].notes, "not yet saved");
});

test("failed init exposes initError and retryInitialization loads characters, settings and unblocks edits", async () => {
  const h = await providerHarness("not json"); // corrupt kv: first loadAll returns ok:false
  assert.equal(h.value.isLoading, false);
  assert.equal(typeof h.value.initError, "string");
  assert.ok(h.value.initError!.includes("@dnd5e_characters"));
  await assert.rejects(h.value.updateCharacter("x", { notes: "blocked" }), /Load characters successfully/);
  const retry = h.value.retryInitialization();
  h.kv.set("@dnd5e_characters", JSON.stringify([makeChar({ notes: "recovered" })]));
  h.kv.set("@dnd5e_app_settings", JSON.stringify({
    schemaVersion: 2, hasCompletedFirstRun: true, activeResourceBooks: ["XPHB"],
  }));
  h.render(); await retry; h.render();
  assert.equal(h.value.initError, null);
  assert.equal(h.value.characters[0].notes, "recovered");
  assert.deepEqual(h.value.activeBooks, ["XPHB"]);
  assert.equal(h.value.hasCompletedFirstRun, true);
  assert.equal(h.value.isLoading, false);
  const edit = h.value.updateCharacter("char_test", { notes: "edited" });
  h.render(); await edit;
  assert.equal((await storage.loadCharacters())[0].notes, "edited");
});

test("createCharacter called while the first load is pending waits for it and creates the draft", { timeout: 3000 }, async () => {
  const h = await providerHarness([makeChar()], { waitForInit: false });
  assert.equal(h.value.isLoading, true);
  const created = h.value.createCharacter({ name: "", creationProgress: { currentStep: "class" } });
  for (let i = 0; i < 100 && h.value.isLoading; i++) {
    await new Promise(resolve => setImmediate(resolve));
    h.render();
  }
  const draft = await created;
  h.render();
  assert.equal(draft.creationProgress?.currentStep, "class");
  assert.equal(h.value.characters.length, 2);
  assert.equal((await storage.loadCharacters()).length, 2);
});

test("createCharacter called while a failing first load is pending rejects and writes nothing", { timeout: 3000 }, async () => {
  const h = await providerHarness("not json", { waitForInit: false });
  await assert.rejects(h.value.createCharacter({ name: "Blocked" }), /Load characters successfully/);
  h.render();
  assert.equal(h.value.initError?.includes("@dnd5e_characters"), true);
  assert.equal(h.kv.get("@dnd5e_characters"), "not json");
});

test("retry after success preserves a queued edit and ignores external KV changes", { timeout: 3000 }, async () => {
  const h = await providerHarness();
  const edit = h.value.updateCharacter("char_test", { notes: "unsaved edit" });
  await h.value.retryInitialization();
  h.render(); await edit;
  assert.equal(h.value.characters[0].notes, "unsaved edit");
  assert.equal((await storage.loadCharacters())[0].notes, "unsaved edit");
  const charactersBefore = h.value.characters;
  h.kv.set("@dnd5e_characters", JSON.stringify([makeChar({ notes: "external" })]));
  const retry = h.value.retryInitialization();
  h.render();
  assert.equal(h.value.isLoading, false);
  await retry; h.render();
  assert.equal(h.value.characters, charactersBefore);
  assert.equal(h.value.initError, null);
  assert.equal(JSON.parse(h.kv.get("@dnd5e_characters")!)[0].notes, "external");
});

test("failed migration leaves settings and originals unchanged through retries until repair", { timeout: 3000 }, async () => {
  const settings = { schemaVersion: 2, hasCompletedFirstRun: false, activeResourceBooks: ["XPHB"] };
  const rawCharacters = JSON.stringify([{ ...makeChar(), classes: "bad" }]);
  const originals = [["@dnd5e_characters", rawCharacters], ["@dnd5e_app_settings", JSON.stringify(settings)]];
  const h = await providerHarness(rawCharacters, { settings });
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.match(h.value.initError, /Invalid character: classes must be an array/);
    assert.equal(h.value.isLoading, false);
    assert.equal(h.value.characters.length, 0);
    assert.equal(h.value.folders.length, 0);
    assert.equal(h.value.activeBooks.length, 0); // Harness provider default, not loaded XPHB.
    assert.equal(h.value.hasCompletedFirstRun, true);
    await assert.rejects(h.value.updateCharacter("char_test", { notes: "blocked" }), /Load characters successfully/);
    assert.deepEqual([...h.kv], originals);
    if (attempt === 0) {
      const retry = h.value.retryInitialization();
      h.render();
      assert.equal(h.value.isLoading, true);
      assert.equal(h.value.initError, null);
      await retry; h.render();
    }
  }
  h.kv.set("@dnd5e_characters", JSON.stringify([makeChar({ notes: "repaired" })]));
  await h.value.retryInitialization(); h.render();
  assert.equal(h.value.initError, null);
  assert.equal(h.value.isLoading, false);
  assert.deepEqual(h.value.activeBooks, ["XPHB"]);
  assert.equal(h.value.hasCompletedFirstRun, false);
  assert.equal(h.value.characters[0].notes, "repaired");
  const edit = h.value.updateCharacter("char_test", { notes: "after repair" });
  h.render(); await edit;
  assert.equal((await storage.loadCharacters())[0].notes, "after repair");
});

test("mount replay and concurrent retries share initialization before later edits", { timeout: 3000 }, async () => {
  const releases: (() => void)[] = [];
  let reads = 0;
  const h = await providerHarness(undefined, {
    waitForInit: false,
    loadAll: async () => {
      reads++;
      const snapshot = await storage.loadAll();
      await new Promise<void>(resolve => releases.push(resolve));
      return snapshot;
    },
  });
  h.replayMountEffects(); // Strict Mode's repeated mount effect.
  const first = h.value.retryInitialization();
  const second = h.value.retryInitialization();
  h.render();
  assert.equal(h.value.isLoading, true);
  await assert.rejects(h.value.updateCharacter("char_test", { notes: "blocked" }), /Load characters successfully/);
  await storage.loadAll(); // All started reads have captured their snapshots.
  assert.equal(reads, 1, "mount/replay/retries must not start competing reads");
  releases.forEach(release => release());
  await Promise.all([first, second]); h.render();
  assert.equal(h.value.isLoading, false);
  assert.equal(h.value.initError, null);
  const edit = h.value.updateCharacter("char_test", { notes: "after shared init" });
  h.render(); await edit;
  h.replayMountEffects();
  await h.value.retryInitialization(); h.render();
  assert.equal(reads, 1);
  assert.equal(h.value.characters[0].notes, "after shared init");
  assert.equal((await storage.loadCharacters())[0].notes, "after shared init");
});

test("two rapid updates both persist", async () => {
  const charA = makeChar();
  let characters = [charA];
  let resulting = charA;
  const writes: Promise<void>[] = [];
  __setKvForTests(new Map());
  const applyUpdate = (character: Character, updater: (c: Character) => Character) => {
    characters = applyCharacterUpdate(characters, character.id, updater);
    resulting = characters[0];
    writes.push(saveCharacters(characters));
  };
  // renderHook-less: call context internals via a tiny exported reducer in context module
  applyUpdate(charA, c => ({...c, tempHp: 5}));
  applyUpdate(charA, c => ({...c, tempHp: c.tempHp + 3}));
  // flush queue
  await Promise.all(writes);
  assert.equal(resulting.tempHp, 8); // old code: 3 (lost update from captured state)
  assert.equal((await loadCharacters())[0].tempHp, 8);
});

test("updater applied twice in the same tick preserves nested changes and other characters", () => {
  const charA = makeChar();
  const charB = makeChar({ id: "other" });
  const original = [charA, charB];
  const increment = (c: Character) => ({ ...c, pouch: { ...c.pouch, gp: c.pouch.gp + 1 } });
  const first = applyCharacterUpdate(original, charA.id, increment);
  const second = applyCharacterUpdate(first, charA.id, increment);
  assert.equal(second[0].pouch.gp, 2);
  assert.equal(original[0].pouch.gp, 0);
  assert.equal(second[1], charB);
  assert.deepEqual(applyCharacterUpdate(original, "missing", increment), original);
});

test("legacy spells gain the first spellcasting owner without losing legacy or unknown fields", () => {
  const raw = { ...makeChar({
    classes: [{ className: "Fighter", source: "PHB", level: 1 }, { className: "Wizard", source: "PHB", level: 2 }],
    knownSpells: [{ name: "Shield", source: "PHB", className: "Wizard" }],
    preparedSpells: ["Shield__PHB", "Bless__PHB__Cleric__PHB"], usedPactSlots: 2,
  }), customField: { retained: true } };
  const before = structuredClone(raw);
  const migrated = migrateCharacter(raw, undefined, undefined, ALL_BOOKS);
  assert.equal(migrated.knownSpells?.[0].ownerKey, "Wizard__PHB");
  assert.equal(migrated.knownSpells?.[0].className, "Wizard");
  assert.deepEqual(migrated.preparedSpells, ["Shield__PHB__Wizard__PHB", "Bless__PHB__Cleric__PHB"]);
  assert.equal(migrated.pactSlotsUsed, 2);
  assert.equal(migrated.usedPactSlots, 2);
  assert.deepEqual((migrated as typeof raw).customField, raw.customField);
  assert.deepEqual(migrated.standardArrayPicks, {});
  assert.deepEqual(migrated.racialChoiceBonus, []);
  assert.deepEqual(migrated.classChoices, []);
  assert.deepEqual(raw, before);
  assert.deepEqual(migrateCharacter(migrated, undefined, undefined, ALL_BOOKS), migrated);
});

test("a save without rolled Hit Points records migrates with none, and one with them keeps them", () => {
  const fighter3 = { className: "Fighter", source: "PHB", level: 3 } as const;
  const without = migrateCharacter(makeChar({ classes: [{ ...fighter3 }] }), undefined, undefined, ALL_BOOKS);
  assert.equal(without.rolledHitPoints, undefined);
  assert.deepEqual(migrateCharacter(without, undefined, undefined, ALL_BOOKS), without);
  const withRolls = makeChar({ classes: [{ ...fighter3 }], rolledHitPoints: { "Fighter__2": 9 } });
  assert.deepEqual(migrateCharacter(withRolls, undefined, undefined, ALL_BOOKS).rolledHitPoints, { "Fighter__2": 9 });
});

test("spell migration preserves explicit owners and pact usage; no caster uses unknown owner", () => {
  const migrated = migrateCharacter(makeChar({
    knownSpells: [{ name: "Light", source: "PHB", ownerKey: "Cleric__PHB" }, { name: "Shield", source: "PHB", className: "" }],
    preparedSpells: ["Shield__PHB"], pactSlotsUsed: 0, usedPactSlots: 2,
  }), undefined, undefined, ALL_BOOKS);
  assert.equal(migrated.knownSpells?.[0].ownerKey, "Cleric__PHB");
  assert.equal(migrated.knownSpells?.[1].ownerKey, "unknown__unknown");
  assert.deepEqual(migrated.preparedSpells, ["Shield__PHB__unknown__unknown"]);
  assert.equal(migrated.pactSlotsUsed, 0);
  assert.deepEqual(migrateCharacter(makeChar({ knownSpells: undefined, preparedSpells: undefined }), undefined, undefined, ALL_BOOKS).knownSpells, []);
});

test("single-source legacy skill choices gain stable ownership", () => {
  for (const [source, origin, id] of [
    [{ classes: [{ className: "Wizard", source: "PHB", level: 1 }] }, "class", "class__Wizard__PHB__skills"],
    [{ background: { name: "Custom", source: "PHB" } }, "background", "background__Custom__PHB__skills"],
  ] as const) {
    const migrated = migrateCharacter({ ...makeChar(), ...source, chosenSkills: ["Arcana", "History"] }, undefined, undefined, ALL_BOOKS);
    assert.deepEqual(migrated.skillChoices, [{ id, origin, choose: 2, from: ["Arcana", "History"], picked: ["Arcana", "History"] }]);
    assert.deepEqual(migrated.chosenSkills, ["Arcana", "History"]);
    assert.deepEqual(migrateCharacter(migrated, undefined, undefined, ALL_BOOKS), migrated);
  }
});

test("ambiguous legacy skills are preserved and flagged, not assigned an invented owner", () => {
  const classes = [{ className: "Wizard", source: "PHB", level: 1 }, { className: "Rogue", source: "PHB", level: 1 }];
  for (const source of [{ classes }, { classes: classes.slice(0, 1), background: { name: "Sage", source: "PHB" } }, {}]) {
    const migrated = migrateCharacter({ ...makeChar(), ...source, chosenSkills: ["Arcana"], needsReview: ["existing warning"] }, undefined, undefined, ALL_BOOKS);
    assert.deepEqual(migrated.chosenSkills, ["Arcana"]);
    assert.deepEqual(migrated.skillChoices, []);
    assert.ok(migrated.needsReview?.includes("Some skill picks could not be matched to a class or background. Check them in the Builder."));
    assert.ok(migrated.needsReview?.includes("existing warning"));
    assert.deepEqual(migrateCharacter(migrated, undefined, undefined, ALL_BOOKS), migrated);
  }
});

test("explicit v2 choices are preserved instead of re-inferred", () => {
  const skillChoices = [{ id: "existing", origin: "race", choose: 1, from: ["Arcana"], picked: ["Arcana"] }];
  const raw = { ...makeChar(), chosenSkills: ["Arcana"], skillChoices, standardArrayPicks: { str: 15 }, racialChoiceBonus: [{ key: "con", amount: 1 }], classChoices: [{ id: "feat", classId: "Wizard__PHB", classLevel: 4, kind: "asi", asi: { int: 2 } }] };
  const migrated = migrateCharacter(raw, undefined, undefined, ALL_BOOKS);
  for (const key of ["skillChoices", "standardArrayPicks", "racialChoiceBonus", "classChoices"] as const) assert.deepEqual(migrated[key], raw[key]);
  assert.equal(migrated.needsReview, undefined);
});

test("malformed character records are rejected, not silently replaced", () => {
  for (const raw of [null, [], "broken", { ...makeChar(), knownSpells: "bad" }, { ...makeChar(), preparedSpells: [3] }, { ...makeChar(), classes: null }]) {
    assert.throws(() => migrateCharacter(raw, undefined, undefined, ALL_BOOKS), /Invalid character/);
  }
});

// --- Expertise follows the active books for the open character ---

// Invented background from a sourcebook that can be disabled. Its skill is granted by that book alone.
const classes = loadTestCatalog<ClassData[]>("classes");
const SMUGGLER: BackgroundData = {
  name: "Test Smuggler", source: "TST", skillProficiencies: ["Investigation"], toolProficiencies: [],
  grants: [{ id: "TST/Background/Test Smuggler@0#0", kind: "fixed", category: "skills", names: ["Investigation"] }],
  languages: [], startingEquipment: [], feature: null, characteristics: {}, description: "",
};
const booksCatalog = () => inMemoryCompendium({ classes, backgrounds: [SMUGGLER] }, { integrated: true });
const BOOKS_PHB = { schemaVersion: 2, hasCompletedFirstRun: true, activeResourceBooks: ["PHB"] };
const BOOKS_PHB_TST = { schemaVersion: 2, hasCompletedFirstRun: true, activeResourceBooks: ["PHB", "TST"] };

const rogueWithSmugglerMark = (id: string, expertise: string[]) => makeChar({
  id,
  background: { name: SMUGGLER.name, source: "TST" },
  classes: [{ className: "Rogue", level: 1, source: "PHB" }],
  chosenSkills: ["Stealth"],
  chosenExpertise: expertise,
});

// Lets queued state updates and their saves settle, as the app does between renders.
async function settle(h: { render: () => void }) {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    h.render();
  }
}

test("opening a character releases an Expertise mark only a disabled book grants, and saves the change", { timeout: 3000 }, async () => {
  const h = await providerHarness([rogueWithSmugglerMark("char_a", ["Investigation", "Stealth"])], {
    settings: BOOKS_PHB,
    catalog: booksCatalog(),
  });
  assert.deepEqual(h.value.characters[0].chosenExpertise, ["Investigation", "Stealth"], "nothing changes before the character is opened");
  h.value.selectCharacter("char_a");
  h.render();
  await settle(h);
  assert.deepEqual(h.value.characters[0].chosenExpertise, ["Stealth"]);
  assert.ok(h.value.characters[0].needsReview?.includes("Investigation Expertise removed: Investigation is no longer a proficient skill or tool"));
  assert.deepEqual(JSON.parse(h.kv.get("@dnd5e_characters")!)[0].chosenExpertise, ["Stealth"]);
});

test("opening a character that already fits the active books saves nothing", { timeout: 3000 }, async () => {
  const h = await providerHarness([rogueWithSmugglerMark("char_b", ["Stealth"])], {
    settings: BOOKS_PHB,
    catalog: booksCatalog(),
  });
  const before = h.value.characters[0];
  const set = h.kv.set.bind(h.kv);
  let writes = 0;
  h.kv.set = (key: string, value: string) => { writes++; return set(key, value); };
  h.value.selectCharacter("char_b");
  h.render();
  await settle(h);
  assert.equal(writes, 0, "no save for a character the books do not change");
  assert.strictEqual(h.value.characters[0], before);
});

test("a stale Integrated Catalog shows the update notice; dismissing it saves the informed format and it stays hidden after a reload", { timeout: 3000 }, async () => {
  const stale = { hasIntegratedCatalog: true, catalogFormat: compendiumStorage.REQUIRED_CATALOG_FORMAT - 1, races: [], classes: [] };
  const h = await providerHarness([], { settings: BOOKS_PHB, compendium: stale });
  await settle(h);
  assert.equal(h.value.catalogUpdateNoticeDue, true);
  await h.value.dismissCatalogUpdateNotice();
  h.render();
  assert.equal(h.value.catalogUpdateNoticeDue, false);
  assert.equal((await storage.loadSettings()).catalogFormatInformed, compendiumStorage.REQUIRED_CATALOG_FORMAT);
  const reloaded = await providerHarness([], {
    settings: { ...BOOKS_PHB, catalogFormatInformed: compendiumStorage.REQUIRED_CATALOG_FORMAT },
    compendium: stale,
  });
  await settle(reloaded);
  assert.equal(reloaded.value.catalogUpdateNoticeDue, false);
});

test("changing the active books reconciles only the open character; a restored book does not bring the mark back", { timeout: 3000 }, async () => {
  const h = await providerHarness([
    rogueWithSmugglerMark("char_a", ["Investigation", "Stealth"]),
    rogueWithSmugglerMark("char_b", ["Investigation", "Stealth"]),
  ], { settings: BOOKS_PHB_TST, catalog: booksCatalog() });
  h.value.selectCharacter("char_a");
  h.render();
  await settle(h);
  assert.deepEqual(h.value.characters[0].chosenExpertise, ["Investigation", "Stealth"], "TST is still active, so the mark stays");

  void h.value.setActiveBooks(["PHB"]);
  await settle(h);
  assert.deepEqual(h.value.characters[0].chosenExpertise, ["Stealth"], "the open character is reconciled");
  assert.deepEqual(h.value.characters[1].chosenExpertise, ["Investigation", "Stealth"], "the unopened character waits until it is opened");

  h.value.selectCharacter("char_b");
  h.render();
  await settle(h);
  assert.deepEqual(h.value.characters[1].chosenExpertise, ["Stealth"]);

  void h.value.setActiveBooks(["PHB", "TST"]);
  await settle(h);
  assert.deepEqual(h.value.characters[0].chosenExpertise, ["Stealth"], "re-enabling the book does not restore the mark");
  assert.deepEqual(h.value.characters[1].chosenExpertise, ["Stealth"], "re-enabling the book does not restore the mark");
});

// --- The books the app opens with decide the records the load and the open character read (CharacterContext) ---

const SETTINGS_ALT_ONLY = { schemaVersion: 2, hasCompletedFirstRun: true, activeResourceBooks: ["ALT"] };
const SETTINGS_TST_ONLY = { schemaVersion: 2, hasCompletedFirstRun: true, activeResourceBooks: ["TST"] };

const giftedRace = (source: string, additionalSpells?: AdditionalSpells[]): RaceData => ({
  name: "Sample Gifted",
  source,
  size: ["Medium"],
  speed: { walk: 30 },
  abilityScoreIncrease: [],
  darkvision: null,
  traits: [],
  languages: ["Common"],
  subraces: [],
  description: "Placeholder description for the race.",
  ...(additionalSpells ? { additionalSpells } : {}),
});

test("the books the app opens with decide the record a legacy racial cantrip is checked against, on load", { timeout: 3000 }, async () => {
  const cantrip: AdditionalSpells[] = [{ ability: "int", known: { "1": { _: [{ choose: "level=0|class=Sample Mage" }] } } }];
  const saved = makeChar({
    classes: [{ className: "Wizard", source: "PHB", level: 1 }],
    race: { name: "Sample Gifted", source: "OLD" },
    ruleChoices: [
      { id: "PHB__Elf__PHB__High Elf__Cantrip", trait: "Cantrip", origin: "race", choose: 1, from: ["Sample Shot"], picked: ["Sample Shot"] },
    ],
  });
  const h = await providerHarness([saved], {
    settings: SETTINGS_ALT_ONLY,
    races: [giftedRace("TST", cantrip), giftedRace("ALT")],
    classes,
  });
  const loaded: Character = h.value.characters[0];
  assert.equal(loaded.ruleChoices?.some((entry) => entry.picked.includes("Sample Shot")), false, "the active book's record grants no cantrip, so none is kept");
  assert.ok(loaded.needsReview?.some((notice) => notice.startsWith("Sample Shot removed")), "the cantrip is released with a notice");
});

/** The character with Sample Ember picked from Sample Initiate's Mage list, with the books given on. */
function pickEmberFromInitiate(character: Character, compendium: Compendium, books: string[]): Character {
  const offer = (current: Character, option: string): Character => {
    const choice = featSpellRuleChoices(current, compendium, books).find((candidate) => candidate.options.some((o) => o.name === option));
    assert.ok(choice, `${option} is offered by the origin feat`);
    return pickRuleChoice(current, choice, option, compendium, books);
  };
  return offer(offer(character, "Sample Mage Spells"), "Sample Ember");
}

test("opening a character whose switched-off book held a feat's spell pick releases the pick, with a notice, through the provider", { timeout: 3000 }, async () => {
  const initiate: FeatData = { ...(grantedSpellFeats().find((feat) => feat.name === "Sample Initiate") as FeatData), source: "ALT" };
  const compendium = inMemoryCompendium({ classes: grantedSpellClasses(), spells: grantedSpellSpells(), feats: [initiate] }, { integrated: true });
  const saved = pickEmberFromInitiate(
    makeChar({
      classes: [{ className: "Sample Mage", source: "TST", level: 4 }],
      originFeats: [{ level: 1, type: "feat", featName: "Sample Initiate", featSource: "ALT" }],
    }),
    compendium,
    ["TST", "ALT"],
  );
  const h = await providerHarness([saved], { settings: SETTINGS_TST_ONLY, catalog: compendium });
  const stored: Character = h.value.characters[0];
  assert.ok(stored.ruleChoices?.some((entry) => entry.picked.includes("Sample Ember")), "saved with the pick");

  h.value.selectCharacter("char_test");
  h.render();
  await settle(h);
  const opened: Character = h.value.characters[0];
  assert.equal(opened.ruleChoices?.some((entry) => entry.picked.includes("Sample Ember")), false, "the pick is released on opening");
  assert.ok(
    opened.needsReview?.includes("Sample Ember removed from Sample Initiate: book switched off"),
    `the release is noticed: ${JSON.stringify(opened.needsReview)}`,
  );
});

test("a new character's base scores are 8 and its Point Buy has all 27 points left", async () => {
  const h = await providerHarness();
  const create = h.value.createCharacter({ name: "Point Buy Hero" });
  h.render();
  const created: Character = await create;
  assert.deepEqual(created.baseAbilityScores, { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 });
  assert.equal(POINT_BUY_BUDGET - pointBuySpent(created.baseAbilityScores), 27);
});

const SETTINGS_KEY = "@dnd5e_app_settings";

test("provider loads Skip Beasts from the saved settings, off when absent", async () => {
  const saved = await providerHarness([], { settings: { skipBeasts: true } });
  assert.equal(saved.value.skipBeasts, true);
  const absent = await providerHarness([], { settings: {} });
  assert.equal(absent.value.skipBeasts, false);
});

test("setting Skip Beasts updates the provider state and the saved setting", async () => {
  const h = await providerHarness([], { settings: {} });
  const set = h.value.setSkipBeasts(true);
  h.render();
  await set;
  h.render();
  assert.equal(h.value.skipBeasts, true);
  assert.equal(JSON.parse(h.kv.get(SETTINGS_KEY)!).skipBeasts, true);
});

test("a successful beast download turns the provider's Skip Beasts state off", async () => {
  const h = await providerHarness([], { settings: { skipBeasts: true } });
  assert.equal(h.value.skipBeasts, true);
  const download = h.value.downloadBeasts();
  h.render();
  await download;
  h.render();
  assert.equal(h.value.skipBeasts, false);
  assert.equal(JSON.parse(h.kv.get(SETTINGS_KEY)!).skipBeasts, false);
});

test("a failed beast download leaves the provider's Skip Beasts state on and reports the error", async () => {
  const h = await providerHarness([], {
    settings: { skipBeasts: true },
    downloadBeasts: async () => { throw new Error("connection reset"); },
  });
  const download = h.value.downloadBeasts();
  h.render();
  await assert.rejects(download, /connection reset/);
  h.render();
  assert.equal(h.value.skipBeasts, true);
});

test("a beast download that fails after its catalog was saved still bumps the catalog revision and rethrows", async () => {
  const h = await providerHarness([], {
    compendium: { hasIntegratedCatalog: true, races: [], classes: [] },
    downloadBeasts: async () => { throw new Error("settings write failed"); },
  });
  const before = h.value.catalogRevision;
  const download = h.value.downloadBeasts();
  h.render();
  await assert.rejects(download, /settings write failed/);
  h.render();
  assert.ok(h.value.catalogRevision > before, "the screens must re-read the saved beasts");
});

test("the provider passes the progress callback to the beast download", async () => {
  const seen: unknown[][] = [];
  const h = await providerHarness([], {
    settings: { skipBeasts: true },
    downloadBeasts: async (...args: unknown[]) => { seen.push(args.slice(1)); },
  });
  const progress = () => {};
  const download = h.value.downloadBeasts(progress);
  h.render();
  await download;
  assert.equal(seen.length, 1);
  assert.equal(seen[0][0], progress);
});

test("the provider reports that an Integrated Catalog without beasts lacks beasts", async () => {
  const h = await providerHarness([], { compendium: { hasIntegratedCatalog: true, races: [], classes: [] } });
  assert.equal(h.value.lacksBeasts, true);
});

test("the provider reports that an Integrated Catalog with beasts holds them", async () => {
  const h = await providerHarness([], {
    compendium: { hasIntegratedCatalog: true, races: [], classes: [], beasts: [{ name: "Invented Beast", source: "TST" }] },
  });
  assert.equal(h.value.lacksBeasts, false);
});

test("the provider reports that the SRD Baseline does not lack beasts", async () => {
  const h = await providerHarness([], { compendium: null });
  assert.equal(h.value.lacksBeasts, false);
});

test("a successful beast download clears the provider's lacksBeasts and bumps the catalog revision", async () => {
  const h = await providerHarness([], { compendium: { hasIntegratedCatalog: true, races: [], classes: [] } });
  assert.equal(h.value.lacksBeasts, true);
  const before = h.value.catalogRevision;
  const download = h.value.downloadBeasts();
  h.render();
  await download;
  h.render();
  assert.equal(h.value.lacksBeasts, false);
  assert.ok(h.value.catalogRevision > before, "catalogRevision should increase after a download");
});

test("reverting to the SRD Baseline clears the provider's lacksBeasts", async () => {
  const h = await providerHarness([], { compendium: { hasIntegratedCatalog: true, races: [], classes: [] } });
  assert.equal(h.value.lacksBeasts, true);
  // The revert's character write is queued after its settings write, so renders keep the queue moving.
  const revert = h.value.revertToSrd();
  for (let i = 0; i < 20; i++) {
    await new Promise(resolve => setImmediate(resolve));
    h.render();
  }
  await revert;
  assert.equal(h.value.lacksBeasts, false);
});

const IMPORT_BACKUP_KEY = "@dnd5e_import_backup";
const importFile = (characters: unknown[], folders: unknown[] = []) =>
  JSON.stringify({ format: 1, exportedAt: "2026-12-15T00:00:00.000Z", characters, folders });
const FIGHTER_SKILLS_PICKED = ["Athletics", "Perception"];
const legacyFighterRecord = () => JSON.parse(JSON.stringify(makeChar({
  classes: [{ className: "Fighter", source: "SRD", level: 1 }],
  chosenSkills: FIGHTER_SKILLS_PICKED,
  skillChoices: [{ id: "Class: Fighter", origin: "class", choose: 2, from: ["Athletics", "Perception", "History"], picked: FIGHTER_SKILLS_PICKED }],
})));

test("importCharacters replaces the library, keeps the replaced one as a backup, and dates the backup", { timeout: 3000 }, async () => {
  const h = await providerHarness([makeChar({ id: "char_mine", name: "Mine" })], { catalog: srdBaselineCompendium() });
  assert.equal(h.value.importBackupDate, null);
  const result = await renderUntil(h, h.value.importCharacters(importFile([makeChar({ id: "char_file", name: "From file" })]), "replace"));
  assert.equal(result.ok, true);
  assert.deepEqual(h.value.characters.map((c: Character) => c.id), ["char_file"]);
  assert.deepEqual(JSON.parse(h.kv.get("@dnd5e_characters")!).map((c: Character) => c.id), ["char_file"]);
  const backup = JSON.parse(h.kv.get(IMPORT_BACKUP_KEY)!);
  assert.deepEqual(backup.characters.map((c: Character) => c.id), ["char_mine"]);
  assert.equal(typeof h.value.importBackupDate, "number");
  assert.equal(backup.importedAt, h.value.importBackupDate);
});

test("an imported legacy-shaped character equals the one a load gives the same record", { timeout: 3000 }, async () => {
  const record = legacyFighterRecord();
  const loaded = await providerHarness([record], { catalog: srdBaselineCompendium() });
  const fromLoad = JSON.parse(JSON.stringify(loaded.value.characters));
  assert.deepEqual(fromLoad[0].proficiencyPicks?.["PHB/Fighter/Starting Proficiencies@1#skills:choice:from"], FIGHTER_SKILLS_PICKED);
  const result = await renderUntil(loaded, loaded.value.importCharacters(importFile([record]), "replace"));
  assert.equal(result.ok, true);
  // Both sides as storage keeps them: an undefined-valued key does not survive the save.
  assert.deepEqual(JSON.parse(JSON.stringify(loaded.value.characters)), fromLoad);
});

test("a refused import changes no stored value and leaves the backup date unset", { timeout: 3000 }, async () => {
  const h = await providerHarness([makeChar({ id: "char_mine" })], { catalog: srdBaselineCompendium() });
  const before = new Map(h.kv);
  const result = await h.value.importCharacters("{not json", "add");
  assert.equal(result.ok, false);
  assert.deepEqual(h.kv, before);
  assert.equal(h.value.importBackupDate, null);
});

test("undoImport restores the replaced library, clears the backup and its date, and reports whether it restored", { timeout: 3000 }, async () => {
  const h = await providerHarness([makeChar({ id: "char_mine", name: "Mine" })], { catalog: srdBaselineCompendium() });
  await renderUntil(h, h.value.importCharacters(importFile([makeChar({ id: "char_file" })]), "replace"));
  assert.equal(await renderUntil(h, h.value.undoImport()), true);
  assert.deepEqual(h.value.characters.map((c: Character) => c.id), ["char_mine"]);
  assert.deepEqual(JSON.parse(h.kv.get("@dnd5e_characters")!).map((c: Character) => c.id), ["char_mine"]);
  assert.equal(h.value.importBackupDate, null);
  assert.equal(h.kv.has(IMPORT_BACKUP_KEY), false);
  assert.equal(await renderUntil(h, h.value.undoImport()), false);
});

test("a stored import backup sets importBackupDate at load", { timeout: 3000 }, async () => {
  const backup = { characters: [], folders: [], importedAt: 4242 };
  const h = await providerHarness([makeChar()], {
    catalog: srdBaselineCompendium(),
    storedValues: { [IMPORT_BACKUP_KEY]: JSON.stringify(backup) },
  });
  assert.equal(h.value.importBackupDate, 4242);
});
