import test from "node:test";
import assert from "node:assert/strict";
import { REQUIRED_CATALOG_FORMAT, type CompendiumCollections } from "../src/services/compendiumStorage.ts";
import type { RaceData, SpellData, ItemData, ConditionData, FeatData, OptionFeatureData, BeastData } from "../src/types/dnd5e.ts";
import { createCompendium, currentCompendium, integrate, revertToSrd } from "../src/services/compendium.ts";
import { ALL_BOOKS } from "../src/constants/books.ts";
import { fightingStyleRuleChoices } from "../src/rules/choices/fightingStyles.ts";
import { battleMasterManeuverChoices } from "../src/rules/choices/maneuvers.ts";
import { warlockPactBoonChoices } from "../src/rules/choices/warlockChoices.ts";
import { makeChar, srdBaselineCompendium } from "./testUtils.ts";

// In-memory collections only: the Compendium is a plain value, so these tests never touch the process default.
function bundle(overrides: Partial<CompendiumCollections> = {}): CompendiumCollections {
  return {
    hasIntegratedCatalog: true,
    races: [],
    classes: [],
    feats: [],
    backgrounds: [],
    items: [],
    spells: [],
    beasts: [],
    conditions: [],
    optionsAndFeatures: [],
    books: [],
    ...overrides,
  };
}

const spell = (name: string, source: string) => ({ name, source, level: 1 }) as unknown as SpellData;
const item = (name: string, source: string) => ({ name, source }) as unknown as ItemData;
const condition = (name: string, source: string) => ({ name, source }) as unknown as ConditionData;
const sub = (name: string, source: string) => ({ name, source });
const race = (name: string, source: string, subraces: { name: string; source: string }[]) =>
  ({ name, source, subraces }) as unknown as RaceData;
const names = (list: { name: string }[]) => list.map((entry) => entry.name);

test("scoped listings follow active books while name lookups resolve every book", () => {
  const integrated = bundle({
    spells: [spell("Fire Bolt", "PHB"), spell("Toll the Dead", "XGE")],
    races: [race("Elf", "PHB", [sub("High Elf", "PHB"), sub("Sea Elf", "XGE")])],
  });
  const compendium = createCompendium(integrated, bundle({ spells: [spell("Magic Missile", "SRD")] }));

  assert.deepEqual(names(compendium.for(["PHB"]).spells()), ["Fire Bolt"]);
  assert.deepEqual(names(compendium.for().spells()), ["Fire Bolt", "Toll the Dead"]);
  assert.deepEqual(names(compendium.for(["PHB"]).races()[0].subraces), ["High Elf"]);
  assert.equal(compendium.findSpell("Toll the Dead")?.source, "XGE", "lookups are not scoped by active books");
  assert.equal(compendium.findSpell("Toll the Dead", "PHB"), undefined, "source filter still applies to lookups");
  assert.equal(integrated.races[0].subraces.length, 2, "scoping must not mutate the bundle");
});

test("the SRD Baseline is not scoped by active books", () => {
  const srd = createCompendium(bundle({ hasIntegratedCatalog: false, spells: [spell("Magic Missile", "SRD")] }));

  assert.equal(srd.integrated, false);
  assert.deepEqual(names(srd.for(["XGE"]).spells()), ["Magic Missile"]);
});

test("dataset swap: an integrated Compendium returns no SRD records", () => {
  const compendium = createCompendium(
    bundle({
      spells: [spell("Magic Missile", "SRD"), spell("Toll the Dead", "XGE")],
      races: [race("Elf", "SRD", []), race("Tabaxi", "VGM", [])],
    }),
    bundle({ hasIntegratedCatalog: false, spells: [spell("Magic Missile", "SRD")], races: [race("Elf", "SRD", [])] }),
  );

  assert.deepEqual(names(compendium.for().spells()), ["Toll the Dead"], "SRD spell must not be listed");
  assert.equal(compendium.findSpell("Magic Missile"), undefined, "SRD spell must not be found by name");
  assert.deepEqual(names(compendium.for().races()), ["Tabaxi"], "SRD race must not be listed");
});

test("per-collection SRD fallback fills collections missing from an integrated catalog", () => {
  const partial: Partial<CompendiumCollections> = bundle({
    spells: [spell("Toll the Dead", "XGE")],
    conditions: [],
  });
  delete partial.items;
  const baseline = bundle({
    hasIntegratedCatalog: false,
    conditions: [condition("Blinded", "SRD")],
    items: [item("Dagger", "SRD")],
    spells: [spell("Magic Missile", "SRD")],
  });
  const compendium = createCompendium(partial as CompendiumCollections, baseline);

  assert.deepEqual(names(compendium.for().conditions()), ["Blinded"], "empty collection falls back");
  assert.equal(compendium.findItem("Dagger")?.source, "SRD", "missing collection falls back");
  assert.deepEqual(names(compendium.for(["XGE"]).items()), ["Dagger"], "fallback SRD records stay visible under book scope");
  assert.deepEqual(names(compendium.for(["XGE"]).spells()), ["Toll the Dead"], "present collection is not replaced");
});

test("the condition listing shows each name once as its 2014 record and drops 2024-only records", () => {
  const compendium = createCompendium(
    bundle({
      conditions: [
        condition("Tangled", "XPHB"),
        condition("Tangled", "PHB"),
        condition("Brittle", "XDMG"),
        condition("Dazed", "PHB"),
        condition("Dazed", "XMM"),
      ],
    }),
  );

  const listed = compendium.for().conditions();
  assert.deepEqual(names(listed), ["Tangled", "Dazed"], "each name once, and the 2024-only Brittle is dropped");
  assert.equal(listed[0].source, "PHB", "a name printed in both editions keeps its 2014 record");
  assert.deepEqual(names(compendium.for(["XGE"]).conditions()), ["Tangled", "Dazed"], "conditions are never scoped by books");
});

test("integrate and revertToSrd move the process default that currentCompendium reads", () => {
  try {
    integrate(bundle({ spells: [spell("Toll the Dead", "XGE")] }));

    assert.equal(currentCompendium().integrated, true);
    assert.equal(currentCompendium().integrated, true);
    assert.deepEqual(names(currentCompendium().for(["XGE"]).spells()), ["Toll the Dead"]);
    assert.equal(currentCompendium().findSpell("Toll the Dead")?.source, "XGE");
  } finally {
    revertToSrd();
  }

  assert.equal(currentCompendium().integrated, false);
  assert.ok(currentCompendium().for().spells().length > 1, "SRD Baseline spells are back after revertToSrd");
  assert.ok(currentCompendium().for().spells().every((s) => s.source === "SRD"), "only SRD records after revertToSrd");
  assert.equal(currentCompendium().findSpell("Toll the Dead"), undefined);
});

test("the Compendium answers lacksBeasts only for an Integrated Catalog saved with no beasts", () => {
  const beast = (name: string, source: string) => ({ name, source }) as unknown as BeastData;
  const withoutBeasts = createCompendium(bundle({ beasts: [] }));
  assert.equal(withoutBeasts.lacksBeasts, true, "an integrated catalog with an empty beasts collection lacks beasts");
  assert.equal(withoutBeasts.for().beasts().length, 92, "the SRD Baseline's 92 beasts are listed in its place");
  assert.ok(withoutBeasts.for().beasts().every((b) => b.source === "SRD"), "every listed beast is an SRD beast");

  const absent = bundle();
  delete (absent as Partial<CompendiumCollections>).beasts;
  const withAbsentBeasts = createCompendium(absent);
  assert.equal(withAbsentBeasts.lacksBeasts, true, "an integrated catalog with no beasts collection lacks beasts");
  assert.equal(withAbsentBeasts.for().beasts().length, 92, "the SRD Baseline's 92 beasts are listed for an absent collection");

  const withBeasts = createCompendium(bundle({ beasts: [beast("Invented Beast", "MM")] }));
  assert.equal(withBeasts.lacksBeasts, false, "an integrated catalog with beasts does not lack them");

  const srd = createCompendium(bundle({ hasIntegratedCatalog: false, beasts: [] }));
  assert.equal(srd.lacksBeasts, false, "the SRD Baseline never lacks beasts: no download is offered there");
});

const beastOf = (name: string, source: string) => ({ name, source }) as unknown as BeastData;

test("holdsBeast: an SRD-sourced name resolves through an integrated catalog that prints the beast under another book", () => {
  const integrated = createCompendium(bundle({ beasts: [beastOf("Invented Beast", "MM")] }));
  assert.equal(integrated.holdsBeast("Invented Beast", "SRD"), true);
});

test("holdsBeast: a name resolves on the SRD Baseline, and an unknown name never does", () => {
  const srd = srdBaselineCompendium();
  assert.equal(srd.holdsBeast("Brown Bear", "SRD"), true);
  assert.equal(srd.holdsBeast("Nonexistent Beast", "SRD"), false);
  const integrated = createCompendium(bundle({ beasts: [beastOf("Invented Beast", "MM")] }));
  assert.equal(integrated.holdsBeast("Nonexistent Beast", "SRD"), false);
  assert.equal(integrated.holdsBeast("Nonexistent Beast", "MM"), false);
});

test("holdsBeast: a name saved under a book is held only with that book, never by name alone", () => {
  const integrated = createCompendium(bundle({ beasts: [beastOf("Invented Beast", "MM")] }));
  assert.equal(integrated.holdsBeast("Invented Beast", "MM"), true);
  assert.equal(integrated.holdsBeast("Invented Beast", "XGE"), false);
  assert.equal(srdBaselineCompendium().holdsBeast("Brown Bear", "MM"), false);
});

test("holdsBeast: an inactive book does not end a beast, since the answer never reads Active Books", () => {
  const integrated = createCompendium(bundle({ beasts: [beastOf("Invented Beast", "MM")] }));
  assert.equal(integrated.for(["PHB"]).beasts().length, 0);
  assert.equal(integrated.holdsBeast("Invented Beast", "MM"), true);
});

test("the Compendium reports stale only for an integrated catalog below the required format", () => {
  assert.equal(createCompendium(bundle({ catalogFormat: REQUIRED_CATALOG_FORMAT - 1 })).stale, true, "older format is stale");
  assert.equal(createCompendium(bundle()).stale, true, "a catalog with no format is stale");
  assert.equal(createCompendium(bundle({ catalogFormat: REQUIRED_CATALOG_FORMAT })).stale, false, "required format is current");
  assert.equal(createCompendium(bundle({ hasIntegratedCatalog: false })).stale, false, "the SRD Baseline is never stale");
});

test("the release bumps the catalog format by one: a catalog saved at format 17 is stale, one at 18 is current", () => {
  assert.equal(REQUIRED_CATALOG_FORMAT, 18, "the required format is 18 for this release");
  assert.equal(createCompendium(bundle({ catalogFormat: 17 })).stale, true, "the previous release's catalog must re-sync");
  assert.equal(createCompendium(bundle({ catalogFormat: 18 })).stale, false, "a catalog at the new format is current");
});

test("the Compendium lists origin rules scoped to the active books, and a catalog without them lists none", () => {
  const swaps = [{ from: "skill" as const, to: ["tool" as const] }];
  const withRules = createCompendium(bundle({ originRules: [{ name: "Invented Origin Rule", source: "TCE", proficiencySwaps: swaps }] }));
  assert.equal(withRules.for(["TCE"]).originRules().length, 1, "an active book's origin rule is listed");
  assert.equal(withRules.for(["PHB"]).originRules().length, 0, "an inactive book's origin rule is not listed");
  assert.equal(createCompendium(bundle()).for(["TCE"]).originRules().length, 0, "a catalog saved without the collection lists none");
});

test("scoped listings are computed once per book list, frozen, and owned by their Compendium", () => {
  const data = bundle({
    spells: [spell("Fire Bolt", "PHB"), spell("Toll the Dead", "XGE")],
    items: [item("Lantern", "PHB")],
    races: [race("Elf", "PHB", [sub("High Elf", "PHB")])],
  });
  const compendium = createCompendium(data);

  const first = compendium.for(["PHB", "XGE"]);
  const again = compendium.for(["PHB", "XGE"]);
  assert.equal(first.items(), again.items(), "equal book lists share one items array");
  assert.equal(first.races(), again.races(), "equal book lists share one races array");
  assert.ok(Object.isFrozen(first.items()), "the shared list is frozen");
  assert.ok(Object.isFrozen(first.races()), "the shared races list is frozen");
  assert.notEqual(compendium.for(["PHB"]).items(), first.items(), "a different book list gets its own array");
  assert.notEqual(
    createCompendium(data).for(["PHB", "XGE"]).items(),
    first.items(),
    "a new Compendium over the same bundle starts with an empty cache",
  );
  assert.equal(first.races()[0].subraces.length, 1, "scoping still filters subraces");
});

const feat = (name: string, source: string) => ({ name, source }) as unknown as FeatData;
const option = (name: string, source: string, featureType: string[]) =>
  ({ name, source, category: "", featureType, prerequisite: null, description: `${name} text` }) as unknown as OptionFeatureData;

test("admits: a book is admitted by its code in any case", () => {
  const compendium = createCompendium(bundle());

  assert.equal(compendium.for(["phb"]).admits("PHB"), true);
  assert.equal(compendium.for(["SATO"]).admits("SatO"), true);
  assert.equal(compendium.for(["PHB"]).admits("XGE"), false, "an inactive book is not admitted");
});

test("admits: SRD and sourceless records are admitted under any book list, including an empty one", () => {
  const compendium = createCompendium(bundle());

  assert.equal(compendium.for(["PHB"]).admits("SRD"), true);
  assert.equal(compendium.for([]).admits("SRD"), true);
  assert.equal(compendium.for([]).admits(undefined), true);
  assert.equal(compendium.for([]).admits(""), true);
  assert.equal(compendium.for(["PHB"]).admits(undefined), true);
  assert.equal(compendium.for([]).admits("PHB"), false, "an empty book list admits no book");
});

test("admits: ALL_BOOKS and the SRD Baseline's listings admit every source", () => {
  const compendium = createCompendium(bundle());

  assert.equal(compendium.for(ALL_BOOKS).admits("XGE"), true);
  assert.equal(srdBaselineCompendium().for(["PHB"]).admits("XGE"), true);
  assert.equal(srdBaselineCompendium().for([]).admits("XGE"), true);
});

test("scoping admits a mixed-case book's feat when the book is active in any case", () => {
  const compendium = createCompendium(bundle({ feats: [feat("Invented Feat", "SatO")] }));

  assert.deepEqual(names(compendium.for(["SATO"]).feats()), ["Invented Feat"]);
  assert.deepEqual(names(compendium.for(["satO"]).feats()), ["Invented Feat"]);
  assert.deepEqual(names(compendium.for(["PHB"]).feats()), []);
});

test("an empty book list lists no book records but keeps the SRD fallback", () => {
  const compendium = createCompendium(
    bundle({ spells: [spell("Toll the Dead", "XGE")] }),
    bundle({ hasIntegratedCatalog: false, feats: [feat("Alert", "SRD")] }),
  );

  assert.deepEqual(names(compendium.for([]).spells()), [], "the integrated book record is not listed");
  assert.deepEqual(names(compendium.for([]).feats()), ["Alert"], "the baseline-fallback SRD feat is listed");
});

test("differently cased book lists share one scoped listing", () => {
  const compendium = createCompendium(bundle({ spells: [spell("Toll the Dead", "SatO")] }));

  assert.equal(compendium.for(["sato"]), compendium.for(["SatO"]), "the same listing object");
  assert.equal(compendium.for(["SATO"]).spells(), compendium.for(["sato"]).spells(), "the same array");
  assert.deepEqual(names(compendium.for(["sato"]).spells()), ["Toll the Dead"]);
});

test("Fighting Style, maneuver and Pact Boon offers list a mixed-case book's options when the book is active in any case", () => {
  const compendium = createCompendium(
    bundle({
      optionsAndFeatures: [
        option("Invented Style", "SatO", ["FS:F"]),
        option("Invented Maneuver", "SatO", ["MV:B"]),
        option("Invented Boon", "SatO", ["PB"]),
      ],
    }),
  );
  const fighter = makeChar({ classes: [{ className: "Fighter", source: "PHB", level: 3, subclassName: "Battle Master" }] });
  const warlock = makeChar({ classes: [{ className: "Warlock", source: "PHB", level: 3 }] });
  const offered = (choices: { options: { name: string }[] }[]) => choices.flatMap((choice) => names(choice.options));

  for (const books of [["SatO"], ["SATO"], ["sato"]]) {
    assert.ok(offered(fightingStyleRuleChoices(fighter, books, compendium)).includes("Invented Style"), `Fighting Style with ${books}`);
    assert.ok(offered(battleMasterManeuverChoices(fighter, books, compendium)).includes("Invented Maneuver"), `maneuver with ${books}`);
    assert.ok(offered(warlockPactBoonChoices(warlock, books, compendium)).includes("Invented Boon"), `Pact Boon with ${books}`);
  }
  assert.deepEqual(offered(fightingStyleRuleChoices(fighter, ["PHB"], compendium)), [], "an inactive book offers nothing");
});
