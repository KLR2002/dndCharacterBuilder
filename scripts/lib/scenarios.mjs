// The scenario list and the seed builder the screenshot runners share: scripts/layout-check.mjs (web)
// imports them from here. This module imports no runner and never reads process.argv: both exports take the
// catalog mode (`integrated`), and the seed also the app `root`, as arguments. buildSeed returns
// { characters, folders, settings, integrated }, where `integrated` is the seeded catalog (null in SRD
// Baseline mode). See docs/agents/driving-the-app.md.
import { join } from "node:path";
import { makeChar, defaultSettings } from "../../checks/testUtils.ts";
import { BREAKPOINTS } from "../../src/hooks/responsiveLayout.ts";
import { integratedCollections, makeCatalogReader } from "./app-driver.mjs";

// The inputs of the buildScreens/buildSeed call in progress. The character builders and the scenario entries
// below read them as free variables, so each export sets them before running.
let INTEGRATED = false;
let ROOT = null;
let catalogSource = null;

// The character the builder shows: Half-Orc, Acolyte background, level 1 Paladin, equipment claimed.
export const CHARACTER_ID = "char_rendar";
// A level 4 Druid in a Black Bear (SRD: AC 11, 19 HP), with the bear at 12 of 19 HP and 4 temp HP.
export const DRUID_ID = "char_druid";
// A level 3 Wizard with known and prepared spells and inventory items, so the Spells and Inventory tabs have content.
export const WIZARD_ID = "char_wizard";
const WIZARD_SPELLS = ["Fire Bolt", "Light", "Mage Hand", "Magic Missile", "Shield", "Mage Armor", "Detect Magic", "Misty Step"];
const WIZARD_PREPARED = ["Magic Missile", "Shield", "Mage Armor", "Detect Magic", "Misty Step"];
// `equipped` items are worn or held; the rest are carried. The custom item has a long name, so it exercises wrapping.
// The cloak and the ring carry attunement, one attuned and one not, so both attune button states show.
const WIZARD_ITEMS = [
  { name: "Quarterstaff", equipped: true },
  { name: "Cloak of Protection", equipped: true, attunement: true, isAttuned: true },
  { name: "Shield", equipped: true },
  { name: "Ring of Protection", attunement: true },
  { name: "Spellbook" },
  { name: "Component Pouch" },
  { name: "Dagger" },
  { name: "Arrows (20)", quantity: 20 },
  { name: "Potion of Healing", quantity: 2 },
];

function wizardCharacter() {
  const classSource = catalogSource("classes", "Wizard");
  const ownerKey = `Wizard__${classSource}`;
  const spellSource = (name) => catalogSource("spells", name);
  const items = WIZARD_ITEMS.map((item, i) => ({
    id: `item_${i}`,
    name: item.name,
    source: catalogSource("items", item.name),
    quantity: item.quantity ?? 1,
    isEquipped: item.equipped === true,
    ...(item.attunement !== undefined ? { attunement: item.attunement, isAttuned: item.isAttuned ?? false } : {}),
  }));
  items.push({
    id: "item_custom",
    name: "Dusty tome of forgotten diagrams copied from the Hollow Library of Vennmoor",
    source: "Custom",
    quantity: 1,
    isEquipped: false,
    isCustom: true,
  });
  return makeChar({
    id: WIZARD_ID,
    name: "Elowen",
    createdAt: 3,
    updatedAt: 3,
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    startingOption: "equipment",
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
    classes: [{ className: "Wizard", source: classSource, level: 3 }],
    currentHp: 15,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    knownSpells: WIZARD_SPELLS.map((name) => ({ name, source: spellSource(name), ownerKey })),
    preparedSpells: WIZARD_PREPARED.map((name) => `${name}__${spellSource(name)}__${ownerKey}`),
    usedSpellSlots: { 1: 1 },
    // A limited-use feature with a use left, so a roll that spent anything would show in the stored character.
    resourceCounters: {
      arcane_recovery: { id: "arcane_recovery", name: "Arcane Recovery", current: 1, max: 1, resetOn: "short" },
    },
    items,
  });
}

// A level 6 Half-Elf Fighter with an ability score improvement at level 4 and a feat (Grappler, with its
// Info button) at level 6. The Race tab shows her granted languages and her language choice. In integrated mode
// the race has a subrace, which the same card lists.
const HALF_ELF_ID = "char_halfelf";
function halfElfCharacter() {
  const subrace = INTEGRATED ? { subraceName: "Moon Elf or Sun Elf Descent", subraceSource: "SCAG" } : {};
  return makeChar({
    id: HALF_ELF_ID,
    name: "Dianain",
    createdAt: 4,
    updatedAt: 4,
    startingOption: "equipment",
    baseAbilityScores: { str: 13, dex: 14, con: 12, int: 10, wis: 12, cha: 14 },
    race: { name: "Half-Elf", source: catalogSource("races", "Half-Elf"), ...subrace },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 6 }],
    currentHp: 30,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    asiSelections: [
      { level: 4, className: "Fighter", classLevel: 4, type: "asi", asi: { cha: 1, con: 1 } },
      { level: 6, className: "Fighter", classLevel: 6, type: "feat", featName: "Grappler", featSource: catalogSource("feats", "Grappler") },
    ],
  });
}

// A level 1 Fighter who is a Devil's Tongue Tiefling (SCAG), integrated mode only. Her variant replaces the Tiefling's
// increases and offers one Increase Choice of +2 to DEX or CHA, so the Race tab shows one picker row.
const TIEFLING_ID = "char_tiefling";
function tieflingCharacter() {
  return makeChar({
    id: TIEFLING_ID,
    name: "Vexa",
    createdAt: 15,
    updatedAt: 15,
    startingOption: "equipment",
    race: {
      name: "Tiefling",
      source: catalogSource("races", "Tiefling"),
      subraceName: "Devil's Tongue",
      subraceSource: "SCAG",
    },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    currentHp: 12,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 3 Ranger with no picks yet. Its Deft Explorer and Favored Enemy language choices are Proficiency
// Choices in the Class & Subclass Choices card, shown as "Picked 0 / N" in both SRD and integrated modes.
export const RANGER_ID = "char_ranger";
function rangerCharacter() {
  return makeChar({
    id: RANGER_ID,
    name: "Tamsin",
    createdAt: 5,
    updatedAt: 5,
    startingOption: "equipment",
    baseAbilityScores: { str: 12, dex: 16, con: 13, int: 10, wis: 14, cha: 8 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Ranger", source: catalogSource("classes", "Ranger"), level: 3 }],
    currentHp: 26,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 3 Hunter with no picks yet. Its Hunter's Prey pick is the one Class Choices step card the SRD Hunter offers.
const RANGER_HUNTER_ID = "char_ranger_hunter";
function rangerHunterCharacter() {
  return makeChar({
    id: RANGER_HUNTER_ID,
    name: "Corin",
    createdAt: 6,
    updatedAt: 6,
    startingOption: "equipment",
    baseAbilityScores: { str: 12, dex: 16, con: 13, int: 10, wis: 14, cha: 8 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Ranger", source: catalogSource("classes", "Ranger"), level: 3, subclassName: "Hunter" }],
    currentHp: 26,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 2 Fighter with an invented name long enough that the header has to shorten it with an ellipsis.
const LONG_NAME_ID = "char_longname";
const LONG_NAME = "Ysolde Marrowbrook-Vantesk the Unbroken Wanderer";
function longNameCharacter() {
  return makeChar({
    id: LONG_NAME_ID,
    name: LONG_NAME,
    createdAt: 7,
    updatedAt: 7,
    startingOption: "equipment",
    baseAbilityScores: { str: 15, dex: 12, con: 14, int: 8, wis: 10, cha: 11 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 2 }],
    currentHp: 18,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 3 Rogue with four review notices, long enough to wrap, so the notice row starts collapsed and expands to a list.
const NOTICES_ID = "char_notices";
const REVIEW_NOTICES = [
  "Marrowthread Ward removed from Brindlewood Circle: the spell list it belonged to is not offered in your active books",
  "Glimmerveil Chime removed from Hollow Library of Vennmoor: its source book was switched off",
  "Sigil of the Quiet Tide released from Stormcarved Initiate: the feat is no longer held by this character",
  "Skyfall Lattice counter released from Pact of the Veil: the Warlock level no longer meets its prerequisite",
];
function noticesCharacter() {
  return makeChar({
    id: NOTICES_ID,
    name: "Quill",
    createdAt: 9,
    updatedAt: 9,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Rogue", source: catalogSource("classes", "Rogue"), level: 3 }],
    currentHp: 20,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    needsReview: REVIEW_NOTICES,
  });
}

// The same Rogue with ten long notices, so the expanded list is taller than the window at a phone width.
const NOTICES_MANY_ID = "char_notices_many";
const NOTICES_MANY = [
  "Thornwick Veil removed from Ashgrove Coven: the spell list it belonged to is not offered in your active books",
  "Lanternmoss Charm removed from Quiet Archive of Halmere: its source book was switched off",
  "Cinder Hook released from Duskmantle Initiate: the feat is no longer held by this character",
  "Gloamfern Tithe released from Pact of the Hollow Crown: the Warlock level no longer meets its prerequisite",
  "Mirrorfall Rune removed from Stonebell Cantrips: the class that granted it is no longer on the sheet",
  "Ivorywind Sigil released from Vesper Lodge Initiate: the feat is no longer held by this character",
  "Hushwater Glyph removed from Emberlark Circle: the spell list it belonged to is not offered in your active books",
  "Saltglass Lantern released from Tidewhisper Pact: the Warlock level no longer meets its prerequisite",
  "Quillbrook Spark removed from Northreach Tome: its source book was switched off",
  "Ravenhollow Knot released from Greywind Initiate: the feat is no longer held by this character",
];
function noticesManyCharacter() {
  return { ...noticesCharacter(), id: NOTICES_MANY_ID, name: "Thistle", createdAt: 13, updatedAt: 13, needsReview: NOTICES_MANY };
}

// Two short notices, each on one line, so the Dismiss rows sit as close together as they can.
const NOTICES_FEW_ID = "char_notices_few";
const NOTICES_FEW = ["Ember Ward: feat lost", "Pulse Sigil: list changed"];
function noticesFewCharacter() {
  return { ...noticesCharacter(), id: NOTICES_FEW_ID, name: "Wren", createdAt: 14, updatedAt: 14, needsReview: NOTICES_FEW };
}

// A level 3 Way of the Kensei monk, integrated mode only (the Kensei is not in the SRD). Its Path of the Kensei
// choices are Proficiency Choices: the brush and the ranged kensei weapon are unmade ("Picked 0 / 1"), and the
// melee kensei weapon is picked (Rapier), which the Stats tab shows under Weapon Proficiencies.
const KENSEI_ID = "char_kensei";
const KENSEI_PATH = "XGE/Monk/Way of the Kensei/Path of the Kensei@3";
function kenseiCharacter() {
  return makeChar({
    id: KENSEI_ID,
    name: "Hikaru",
    createdAt: 6,
    updatedAt: 6,
    startingOption: "equipment",
    baseAbilityScores: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 8 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [
      {
        className: "Monk",
        source: catalogSource("classes", "Monk"),
        level: 3,
        subclassName: "Way of the Kensei",
        subclassSource: "XGE",
      },
    ],
    currentHp: 22,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    proficiencyPicks: { [`${KENSEI_PATH}#weapons:choice:rule`]: ["Rapier"] },
  });
}

// A level 3 Rogue Swashbuckler who is also a level 2 War Magic Wizard, integrated mode only (neither subclass is in the
// SRD). Their Initiative Bonuses are Rakish Audacity (Charisma) and Tactical Wit (Intelligence), so the Initiative
// breakdown has three parts: Dexterity +2, Rakish Audacity +3, Tactical Wit +3, total +8. Both books are default-active.
const INITIATIVE_ID = "char_initiative";
function initiativeCharacter() {
  return makeChar({
    id: INITIATIVE_ID,
    name: "Sylvane",
    createdAt: 8,
    updatedAt: 8,
    startingOption: "equipment",
    baseAbilityScores: { str: 10, dex: 14, con: 10, int: 16, wis: 10, cha: 16 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [
      { className: "Rogue", source: catalogSource("classes", "Rogue"), level: 3, subclassName: "Swashbuckler", subclassSource: "XGE" },
      { className: "Wizard", source: catalogSource("classes", "Wizard"), level: 2, subclassName: "War Magic", subclassSource: "XGE" },
    ],
    currentHp: 22,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 3 College of Lore Bard with no picks yet. Its Bonus Proficiencies are a skill Proficiency Choice
// in the Class & Subclass Choices card ("Picked 0 / 3"), offering the skills the Bard does not hold yet.
const BARD_ID = "char_bard";
function bardCharacter() {
  return makeChar({
    id: BARD_ID,
    name: "Lirael",
    createdAt: 6,
    updatedAt: 6,
    startingOption: "equipment",
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 12, wis: 13, cha: 16 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Bard", source: catalogSource("classes", "Bard"), level: 3, subclassName: "College of Lore", subclassSource: "PHB" }],
    currentHp: 20,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A new character with no race and no background: the race picker starts here.
const NO_RACE_ID = "char_norace";
function noRaceCharacter() {
  return makeChar({
    id: NO_RACE_ID,
    name: "Sable",
    createdAt: 8,
    updatedAt: 8,
    startingOption: "equipment",
    baseAbilityScores: { str: 10, dex: 12, con: 10, int: 14, wis: 10, cha: 12 },
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 1 Human Fighter with no background: the background picker and the Custom Background creator start here.
const NO_BG_ID = "char_nobg";
function noBackgroundCharacter() {
  return makeChar({
    id: NO_BG_ID,
    name: "Pim",
    createdAt: 9,
    updatedAt: 9,
    startingOption: "equipment",
    baseAbilityScores: { str: 15, dex: 13, con: 14, int: 8, wis: 10, cha: 12 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    currentHp: 12,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 4 Battle Master with Superior Technique and the Martial Adept feat, so the Stats badge, the Features counters
// and the Actions maneuver cards show both superiority pools: the Battle Master's d8 dice and the bonus d6 dice.
const BATTLE_MASTER_ID = "char_battlemaster";
function battleMasterCharacter() {
  return makeChar({
    id: BATTLE_MASTER_ID,
    name: "Orrin",
    createdAt: 9,
    updatedAt: 9,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [
      {
        className: "Fighter",
        source: catalogSource("classes", "Fighter"),
        level: 4,
        subclassName: "Battle Master",
        subclassSource: "PHB",
      },
    ],
    currentHp: 28,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    ruleChoices: [
      {
        id: "PHB__Fighter__Fighting Style",
        trait: "Fighting Style",
        origin: "class",
        choose: 1,
        from: ["Superior Technique"],
        picked: ["Superior Technique"],
      },
      {
        id: "PHB__Fighter__Battle Master__Maneuvers 3",
        trait: "Combat Superiority (3rd Level)",
        origin: "subclass",
        choose: 3,
        from: ["Riposte", "Rally", "Trip Attack"],
        picked: ["Riposte", "Rally", "Trip Attack"],
      },
    ],
    asiSelections: [{ className: "Fighter", classLevel: 4, level: 4, type: "feat", featName: "Martial Adept" }],
  });
}

// A level 6 Battle Master. Its plan for level 7 brings the Additional Maneuvers choice, so the Level-Up Flow's Class
// Choices step shows the Battle Master Maneuvers card (a level 3 or 4 Battle Master brings no class choice at its next level).
const LEVEL_UP_BATTLE_MASTER_ID = "char_levelup_battlemaster";
function levelUpBattleMasterCharacter() {
  return makeChar({
    id: LEVEL_UP_BATTLE_MASTER_ID,
    name: "Osric",
    createdAt: 19,
    updatedAt: 19,
    startingOption: "equipment",
    baseAbilityScores: { str: 15, dex: 14, con: 13, int: 10, wis: 12, cha: 8 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [
      {
        className: "Fighter",
        source: catalogSource("classes", "Fighter"),
        level: 6,
        subclassName: "Battle Master",
        subclassSource: "PHB",
      },
    ],
    currentHp: 52,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    ruleChoices: [
      {
        id: "PHB__Fighter__Fighting Style",
        trait: "Fighting Style",
        origin: "class",
        choose: 1,
        from: ["Defense"],
        picked: ["Defense"],
      },
      {
        id: "PHB__Fighter__Battle Master__Maneuvers 3",
        trait: "Combat Superiority (3rd Level)",
        origin: "subclass",
        choose: 3,
        from: ["Riposte", "Rally", "Trip Attack"],
        picked: ["Riposte", "Rally", "Trip Attack"],
      },
    ],
    asiSelections: [
      { className: "Fighter", classLevel: 4, level: 4, type: "asi", asi: { str: 2 } },
      { className: "Fighter", classLevel: 6, level: 6, type: "asi", asi: { dex: 2 } },
    ],
  });
}

// A level 2 Human Fighter with no subclass, so its level 3 plan's Subclass step lists Battle Master. Integrated only:
// Battle Master is in the integrated catalog.
const LEVEL_UP_FIGHTER_TWO_ID = "char_levelup_fighter_two";
function levelUpFighterTwoCharacter() {
  return makeChar({
    id: LEVEL_UP_FIGHTER_TWO_ID,
    name: "Wyn",
    createdAt: 20,
    updatedAt: 20,
    startingOption: "equipment",
    baseAbilityScores: { str: 15, dex: 14, con: 14, int: 16, wis: 10, cha: 8 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 2 }],
    currentHp: 18,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    ruleChoices: [
      {
        id: "PHB__Fighter__Fighting Style",
        trait: "Fighting Style",
        origin: "class",
        choose: 1,
        from: ["Defense"],
        picked: ["Defense"],
      },
    ],
  });
}

// A level 5 Rogue of the Thief subclass holding the two Expertise picks of level 1, so its level 6 plan opens the second
// Expertise milestone with the two skills those picks do not claim. Integrated only: Thief is in the integrated catalog.
const LEVEL_UP_ROGUE_ID = "char_levelup_rogue";
function levelUpRogueCharacter() {
  return makeChar({
    id: LEVEL_UP_ROGUE_ID,
    name: "Lark",
    createdAt: 21,
    updatedAt: 21,
    startingOption: "equipment",
    baseAbilityScores: { str: 10, dex: 16, con: 13, int: 12, wis: 10, cha: 14 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [
      {
        className: "Rogue",
        source: catalogSource("classes", "Rogue"),
        level: 5,
        subclassName: "Thief",
        subclassSource: "PHB",
      },
    ],
    proficiencyPicks: {
      ["PHB/Rogue/Starting Proficiencies@1#skills:choice:from"]: ["Stealth", "Acrobatics", "Perception", "Deception"],
    },
    chosenExpertise: ["Stealth", "Acrobatics"],
    currentHp: 33,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 4 Human Fighter with no Ability Score Improvement taken yet, so the builder's ASI/Feat card has its level 4 slot
// pending. Integrated mode only: Fighting Initiate, which the card's feat-choice check uses, is in the integrated catalog.
export const ASI_FIGHTER_ID = "char_asi_fighter";
function asiFighterCharacter() {
  return makeChar({
    id: ASI_FIGHTER_ID,
    name: "Garrick",
    createdAt: 12,
    updatedAt: 12,
    startingOption: "equipment",
    baseAbilityScores: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 4 }],
    currentHp: 36,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// The Subclass step's list: a level 3 Human Fighter draft on that step with no subclass picked, and a finished copy
// holding Champion for Edit Build. Integrated mode only: the integrated catalog lists the Fighter's subclasses.
export const SUBCLASS_DRAFT_ID = "char_subclass_draft";
export const SUBCLASS_EDIT_ID = "char_subclass_edit";
function subclassCharacter({ id, name, createdAt, draft, subclassName }) {
  return makeChar({
    id,
    name,
    createdAt,
    updatedAt: createdAt,
    startingOption: "equipment",
    baseAbilityScores: { str: 15, dex: 14, con: 14, int: 10, wis: 12, cha: 8 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [
      {
        className: "Fighter",
        source: catalogSource("classes", "Fighter"),
        level: 3,
        ...(subclassName ? { subclassName, subclassSource: "PHB" } : {}),
      },
    ],
    currentHp: 28,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    ruleChoices: [
      {
        id: "PHB__Fighter__Fighting Style",
        trait: "Fighting Style",
        origin: "class",
        choose: 1,
        from: ["Defense"],
        picked: ["Defense"],
      },
    ],
    ...(draft ? { creationProgress: { currentStep: "subclass" } } : {}),
  });
}
function subclassDraftCharacter() {
  return subclassCharacter({ id: SUBCLASS_DRAFT_ID, name: "Orla", createdAt: 22, draft: true });
}
function subclassEditCharacter() {
  return subclassCharacter({ id: SUBCLASS_EDIT_ID, name: "Corran", createdAt: 23, subclassName: "Champion" });
}

// A level 1 High Elf Wizard with no cantrip picked yet. The race card shows the wizard cantrip pick the High Elf's
// subrace grants, with the Intelligence casting ability.
const HIGH_ELF_ID = "char_highelf";
const HIGH_ELF_ROUTE = `/character/${HIGH_ELF_ID}`;
function highElfCharacter() {
  const elfSource = catalogSource("races", "Elf");
  return makeChar({
    id: HIGH_ELF_ID,
    name: "Aelindra",
    createdAt: 11,
    updatedAt: 11,
    startingOption: "equipment",
    race: { name: "Elf", source: elfSource, subraceName: "High", subraceSource: elfSource },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Wizard", source: catalogSource("classes", "Wizard"), level: 1 }],
    currentHp: 8,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 4 Wizard who took Magic Initiate and chose its Wizard list, so the feat's own pick controls show the list's
// cantrip and spell choices. Integrated mode only (Magic Initiate is not in the SRD Baseline).
const MAGIC_INITIATE_ID = "char_magicinitiate";
function magicInitiateCharacter() {
  const featSource = catalogSource("feats", "Magic Initiate");
  return makeChar({
    id: MAGIC_INITIATE_ID,
    name: "Ilse",
    createdAt: 10,
    updatedAt: 10,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Wizard", source: catalogSource("classes", "Wizard"), level: 4 }],
    currentHp: 20,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    asiSelections: [{ level: 4, className: "Wizard", classLevel: 4, type: "feat", featName: "Magic Initiate", featSource }],
    ruleChoices: [
      {
        id: `${featSource}__Feat Spells__Magic Initiate__Spell List`,
        trait: "Magic Initiate Spell List",
        origin: "feat",
        choose: 1,
        from: ["Bard Spells", "Cleric Spells", "Druid Spells", "Sorcerer Spells", "Warlock Spells", "Wizard Spells"],
        picked: ["Wizard Spells"],
      },
    ],
  });
}

// A level 4 Wizard whose background grants Magic Initiate: the feat is claimed in the background section and its list is
// picked there. Integrated mode only (the background and the feat are not in the SRD Baseline).
const BACKGROUND_FEAT_ID = "char_backgroundfeat";
function backgroundFeatCharacter() {
  const featSource = catalogSource("feats", "Magic Initiate");
  return makeChar({
    id: BACKGROUND_FEAT_ID,
    name: "Tamsin",
    createdAt: 11,
    updatedAt: 11,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Astral Drifter", source: catalogSource("backgrounds", "Astral Drifter") },
    classes: [{ className: "Wizard", source: catalogSource("classes", "Wizard"), level: 4 }],
    currentHp: 20,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    originFeats: [{ level: 1, type: "feat", featName: "Magic Initiate", featSource: "Background" }],
    ruleChoices: [
      {
        id: `${featSource}__Feat Spells__Magic Initiate__Spell List`,
        trait: "Magic Initiate Spell List",
        origin: "feat",
        choose: 1,
        from: ["Bard Spells", "Cleric Spells", "Druid Spells", "Sorcerer Spells", "Warlock Spells", "Wizard Spells"],
        picked: ["Wizard Spells"],
      },
    ],
  });
}

// A level 1 Variant Human with no origin feat yet: the race's origin feat modal takes Fighting Initiate, and the race card
// then shows its style choice. Integrated mode only (Fighting Initiate is in the integrated catalog).
const VARIANT_ORIGIN_ID = "char_variantorigin";
function variantOriginCharacter() {
  return makeChar({
    id: VARIANT_ORIGIN_ID,
    name: "Ilse",
    createdAt: 13,
    updatedAt: 13,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human"), subraceName: "Variant", subraceSource: "PHB" },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    currentHp: 12,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// Skilled taken as a feat: a level 1 Variant Human whose origin feat is Skilled, and a level 4 Fighter whose ASI is Skilled.
// Each saved card shows the three-skill pick the feat opens. Integrated mode only.
const VARIANT_SKILLED_ID = "char_variant_skilled";
function variantSkilledCharacter() {
  return makeChar({
    id: VARIANT_SKILLED_ID,
    name: "Ilse",
    createdAt: 14,
    updatedAt: 14,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human"), subraceName: "Variant", subraceSource: "PHB" },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    originFeats: [{ level: 1, type: "feat", featName: "Skilled", featSource: catalogSource("feats", "Skilled") }],
    currentHp: 12,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

const ASI_SKILLED_ID = "char_asi_skilled";
function asiSkilledCharacter() {
  return makeChar({
    id: ASI_SKILLED_ID,
    name: "Dorin",
    createdAt: 15,
    updatedAt: 15,
    startingOption: "equipment",
    baseAbilityScores: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 },
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 4 }],
    asiSelections: [
      {
        level: 4,
        className: "Fighter",
        classLevel: 4,
        type: "feat",
        featName: "Skilled",
        featSource: catalogSource("feats", "Skilled"),
      },
    ],
    currentHp: 36,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 8 Wizard whose sources grant spells, so the Spells tab shows one card per source. The SRD Baseline has the race
// only (a Tiefling, cast with Charisma). The integrated catalog adds: a Githyanki with its casting ability picked (Intelligence);
// Magic Initiate from an origin feat, with its Wizard list picked; a Strixhaven Initiate (Silverquill) with long spell names
// and Wisdom picked; and Fey Touched with no ability increase recorded, which shows the needs-review notices.
const GRANTED_ID = "char_granted";
const GRANTED_ROUTE = `/character/${GRANTED_ID}`;
function grantedSpellsCharacter() {
  const base = {
    id: GRANTED_ID,
    name: "Vesper",
    createdAt: 12,
    updatedAt: 12,
    startingOption: "equipment",
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Wizard", source: catalogSource("classes", "Wizard"), level: 8 }],
    currentHp: 40,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  };
  if (!INTEGRATED) {
    return makeChar({ ...base, race: { name: "Tiefling", source: catalogSource("races", "Tiefling") } });
  }
  const magicInitiate = catalogSource("feats", "Magic Initiate");
  const strixhaven = catalogSource("feats", "Strixhaven Initiate");
  const feyTouched = catalogSource("feats", "Fey Touched");
  const githyanki = catalogSource("races", "Githyanki");
  return makeChar({
    ...base,
    race: { name: "Githyanki", source: githyanki },
    originFeats: [{ level: 1, type: "feat", featName: "Magic Initiate", featSource: magicInitiate }],
    asiSelections: [
      { level: 4, className: "Wizard", classLevel: 4, type: "feat", featName: "Strixhaven Initiate", featSource: strixhaven },
      { level: 8, className: "Wizard", classLevel: 8, type: "feat", featName: "Fey Touched", featSource: feyTouched },
    ],
    ruleChoices: [
      {
        id: `${githyanki}__Race Spells__Githyanki__Casting Ability`,
        trait: "Githyanki Casting Ability",
        origin: "race",
        choose: 1,
        from: ["int", "wis", "cha"],
        picked: ["int"],
      },
      {
        id: `${magicInitiate}__Feat Spells__Magic Initiate__Spell List`,
        trait: "Magic Initiate Spell List",
        origin: "feat",
        choose: 1,
        from: ["Bard Spells", "Cleric Spells", "Druid Spells", "Sorcerer Spells", "Warlock Spells", "Wizard Spells"],
        picked: ["Wizard Spells"],
      },
      {
        id: `${magicInitiate}__Feat Spells__Magic Initiate__Wizard Spells__0`,
        trait: "Magic Initiate Cantrip",
        origin: "feat",
        choose: 2,
        from: ["Fire Bolt", "Light", "Mage Hand", "Minor Illusion", "Prestidigitation", "Ray of Frost"],
        picked: ["Fire Bolt", "Mage Hand"],
      },
      {
        id: `${magicInitiate}__Feat Spells__Magic Initiate__Wizard Spells__1`,
        trait: "Magic Initiate Spell",
        origin: "feat",
        choose: 1,
        from: ["Find Familiar", "Magic Missile", "Tenser's Floating Disk"],
        picked: ["Tenser's Floating Disk"],
      },
      {
        id: `${strixhaven}__Feat Spells__Strixhaven Initiate__Spell List`,
        trait: "Strixhaven Initiate Spell List",
        origin: "feat",
        choose: 1,
        from: ["Silverquill 2"],
        picked: ["Silverquill 2"],
      },
      {
        id: `${strixhaven}__Feat Spells__Strixhaven Initiate__Casting Ability`,
        trait: "Strixhaven Initiate Casting Ability",
        origin: "feat",
        choose: 1,
        from: ["int", "wis", "cha"],
        picked: ["wis"],
      },
      {
        id: `${strixhaven}__Feat Spells__Strixhaven Initiate__Silverquill 2__0`,
        trait: "Strixhaven Initiate Spell",
        origin: "feat",
        choose: 1,
        from: ["Protection from Evil and Good", "Guiding Bolt", "Sanctuary"],
        picked: ["Protection from Evil and Good"],
      },
    ],
  });
}

// A level 8 Wizard holding two invented feats with prepared groups, in integrated mode only: withPreparedGrantFeat adds them to the
// seeded catalog. The first group is plain: its spells are in the class list with the lock and the feat's badge. The second names
// a casting ability and gives daily casts, so it is Innate Magic with its own card.
const PREPARED_ID = "char_prepared";
const PREPARED_ROUTE = `/character/${PREPARED_ID}`;
const PREPARED_FEAT = "Wardwright Mark of Lasting Layout";
const PREPARED_CARD_FEAT = "Wardwright Mark of Ember";
const PREPARED_PLAIN_CARD_FEAT = "Wardwright Charter";
function preparedGrantCharacter() {
  return makeChar({
    id: PREPARED_ID,
    name: "Oriel",
    createdAt: 13,
    updatedAt: 13,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Wizard", source: catalogSource("classes", "Wizard"), level: 8 }],
    currentHp: 40,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    asiSelections: [
      { level: 4, className: "Wizard", classLevel: 4, type: "feat", featName: PREPARED_FEAT, featSource: "PHB" },
      { level: 8, className: "Wizard", classLevel: 8, type: "feat", featName: PREPARED_CARD_FEAT, featSource: "PHB" },
    ],
    originFeats: [{ level: 4, type: "feat", featName: PREPARED_PLAIN_CARD_FEAT, featSource: "PHB" }],
    ruleChoices: [
      {
        id: `PHB__Feat Spells__${PREPARED_CARD_FEAT}__Casting Ability`,
        trait: `${PREPARED_CARD_FEAT} Casting Ability`,
        origin: "feat",
        choose: 1,
        from: ["int", "wis", "cha"],
        picked: ["int"],
      },
    ],
  });
}

// A level 4 Fighter, who has no spellcasting class, holding the plain-group feat. The Spells tab shows its spells on one locked
// card: the lock icon on each spell, no ability, save DC or attack row.
const PREPARED_FIGHTER_ID = "char_prepared_fighter";
const PREPARED_FIGHTER_ROUTE = `/character/${PREPARED_FIGHTER_ID}`;
function preparedFighterCharacter() {
  return makeChar({
    id: PREPARED_FIGHTER_ID,
    name: "Tobin",
    createdAt: 14,
    updatedAt: 14,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 4 }],
    currentHp: 30,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    asiSelections: [{ level: 4, className: "Fighter", classLevel: 4, type: "feat", featName: PREPARED_FEAT, featSource: "PHB" }],
  });
}

// The integrated catalog with the invented prepared-group feats added. Their books are the default-active PHB, so they need no
// book switched on. The spells they name are in the tracked snapshot.
function withPreparedGrantFeat(collections) {
  const plain = {
    name: PREPARED_FEAT,
    source: "PHB",
    prerequisite: null,
    abilityScoreIncrease: null,
    description: "Placeholder description for the feat.",
    additionalSpells: [{ prepared: { _: ["Shield", "Detect Magic"], 3: ["Misty Step"] } }],
  };
  const withCard = {
    name: PREPARED_CARD_FEAT,
    source: "PHB",
    prerequisite: null,
    abilityScoreIncrease: null,
    description: "Placeholder description for the feat.",
    additionalSpells: [
      {
        ability: { choose: ["int", "wis", "cha"] },
        prepared: { _: { will: ["Thunderwave"], daily: { "1": ["Tenser's Floating Disk"] } } },
        notes: { "tenser's floating disk": "self only" },
      },
    ],
  };
  // A feat that names spells and no ability: its cantrip is at will and its daily spell is on a counter, with no DC row.
  const plainCard = {
    name: PREPARED_PLAIN_CARD_FEAT,
    source: "PHB",
    prerequisite: null,
    abilityScoreIncrease: null,
    description: "Placeholder description for the feat.",
    additionalSpells: [{ known: { _: ["Mage Hand"] }, innate: { _: { daily: { "1e": ["Fog Cloud"] } } } }],
  };
  return { ...collections, feats: [...collections.feats, plain, withCard, plainCard] };
}

// Level 1 Fighters for the equipment card. The unpicked one has no picks, so Claim Starting Equipment is disabled. The
// picked one has a pick in every slot (chain mail, a martial weapon and a shield, a light crossbow, a dungeoneer's pack),
// so Claim is enabled, and its martial weapon picker is the one a screen opens.
const FIGHTER_ID = "char_fighter";
const FIGHTER_PICKED_ID = "char_fighterpicked";
function fighterCharacter({ id, name, picked }) {
  const classSource = catalogSource("classes", "Fighter");
  return makeChar({
    id,
    name,
    createdAt: 4,
    updatedAt: 4,
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    startingOption: "equipment",
    classes: [{ className: "Fighter", source: classSource, level: 1 }],
    currentHp: 12,
    backgroundGrantsApplied: true,
    ...(picked
      ? {
          startingEquipmentPicks: {
            className: "Fighter",
            source: classSource,
            options: { 0: "a", 1: "a", 2: "a", 3: "a" },
            items: { "1.a.0": ["Longsword"] },
          },
        }
      : {}),
  });
}

// Level 1 Clerics. Without a domain the warhammer and chain mail need proficiencies this Cleric does not have, so
// neither is offered. A Life Domain gives heavy armor, so chain mail is offered (the warhammer still is not).
const CLERIC_ID = "char_cleric";
const CLERIC_DOMAIN_ID = "char_clericdomain";
function clericCharacter({ id, name, domain }) {
  const domainSource = INTEGRATED ? "PHB" : "SRD";
  return makeChar({
    id,
    name,
    createdAt: 5,
    updatedAt: 5,
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    startingOption: "equipment",
    classes: [
      {
        className: "Cleric",
        source: catalogSource("classes", "Cleric"),
        level: 1,
        ...(domain ? { subclassName: "Life Domain", subclassSource: domainSource } : {}),
      },
    ],
    currentHp: 9,
    backgroundGrantsApplied: true,
  });
}

// A level 5 Artificer (TCE, so integrated mode only). Its own table gives four first-level and two second-level slots.
const ARTIFICER_ID = "char_artificer";
function artificerCharacter() {
  return makeChar({
    id: ARTIFICER_ID,
    name: "Tinnet",
    createdAt: 6,
    updatedAt: 6,
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    startingOption: "equipment",
    baseAbilityScores: { str: 8, dex: 12, con: 12, int: 16, wis: 12, cha: 10 },
    classes: [{ className: "Artificer", source: catalogSource("classes", "Artificer"), level: 5 }],
    currentHp: 30,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// The Skills card. Integrated: a Variant Human Acolyte Cleric 1 with the Knowledge Domain, who picked Arcana and History
// for Blessings of Knowledge, and a Rogue 1, so the card holds the starting picker, the Rogue's multiclass pick and the
// Blessings picks, with Expertise on the two Blessings picks. The Variant Human's skill pick is a Race pick, so it is
// on the Race tab and not on this card. SRD Baseline (no Knowledge Domain): a Fighter 1 and a Rogue 1, so the card
// holds the Fighter's starting picker and the Rogue's multiclass pick.
const KNOWLEDGE_ID = "char_knowledge";
const MULTICLASS_SKILLS_ID = "char_multiclass_skills";
function knowledgeClericCharacter() {
  return makeChar({
    id: KNOWLEDGE_ID,
    name: "Corwin",
    createdAt: 7,
    updatedAt: 7,
    race: { name: "Human", source: catalogSource("races", "Human"), subraceName: "Variant", subraceSource: "PHB" },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    startingOption: "equipment",
    classes: [
      {
        className: "Cleric",
        source: catalogSource("classes", "Cleric"),
        level: 1,
        subclassName: "Knowledge Domain",
        subclassSource: "PHB",
      },
      { className: "Rogue", source: catalogSource("classes", "Rogue"), level: 1 },
    ],
    proficiencyPicks: { "PHB/Cleric/Knowledge Domain/Blessings of Knowledge@1#skills:choice:from": ["Arcana", "History"] },
    currentHp: 9,
    backgroundGrantsApplied: true,
  });
}
function multiclassSkillCharacter() {
  return makeChar({
    id: MULTICLASS_SKILLS_ID,
    name: "Tamsin",
    createdAt: 8,
    updatedAt: 8,
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    startingOption: "equipment",
    classes: [
      { className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 },
      { className: "Rogue", source: catalogSource("classes", "Rogue"), level: 1 },
    ],
    currentHp: 12,
    backgroundGrantsApplied: true,
  });
}

// A level 3 Sorcerer who is also a level 2 Warlock, with one Metamagic chosen, so the Sorcery Points card shows its
// buttons and the chosen-option chip. The phone widths must fit the title block beside the three buttons.
const SORCERER_ID = "char_sorcerer";
const SORCERER_ROUTE = `/character/${SORCERER_ID}`;
function sorcererWarlockCharacter() {
  return makeChar({
    id: SORCERER_ID,
    name: "Seren",
    createdAt: 15,
    updatedAt: 15,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [
      { className: "Sorcerer", source: catalogSource("classes", "Sorcerer"), level: 3 },
      { className: "Warlock", source: catalogSource("classes", "Warlock"), level: 2 },
    ],
    currentHp: 18,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    chosenMetamagic: ["Careful Spell"],
  });
}

// A level 1 Aberrant Mind Sorcerer (SCC, integrated mode only): its psionic spells are subclass grants,
// so the Spells tab shows the Swap control on them, which the after-level-up Spells scenario plays.
export const SORCERER_SWAP_ID = "char_sorcerer_swap";
function aberrantSorcererCharacter() {
  return makeChar({
    id: SORCERER_SWAP_ID,
    name: "Nyx",
    createdAt: 22,
    updatedAt: 22,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 10, wis: 10, cha: 16 },
    classes: [
      {
        className: "Sorcerer",
        source: catalogSource("classes", "Sorcerer"),
        level: 1,
        subclassName: "Aberrant Mind",
        subclassSource: "SCC",
      },
    ],
    currentHp: 9,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 11 Warlock with no Mystic Arcanum spell picked: the empty arcanum tier row shows no
// "No spell selected" line.
const ARCANUM_ID = "char_arcanum";
function arcanumCharacter() {
  return makeChar({
    id: ARCANUM_ID,
    name: "Ves",
    createdAt: 21,
    updatedAt: 21,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Warlock", source: catalogSource("classes", "Warlock"), level: 11 }],
    currentHp: 40,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 4 Sorcerer holding Shield under its own key, so its level 5 plan offers the spell swap: forget Shield, learn
// Magic Missile. The Level-Up Flow replacement scenario walks it to Review.
export const LEVEL_UP_SORCERER_ID = "char_levelup_sorcerer";
function levelUpSorcererCharacter() {
  const classSource = catalogSource("classes", "Sorcerer");
  const spellSource = (name) => catalogSource("spells", name);
  const ownerKey = `Sorcerer__${classSource}`;
  return makeChar({
    id: LEVEL_UP_SORCERER_ID,
    name: "Vesna",
    createdAt: 24,
    updatedAt: 24,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 10, wis: 10, cha: 16 },
    classes: [{ className: "Sorcerer", source: classSource, level: 4 }],
    currentHp: 26,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    knownSpells: ["Shield", "Mage Hand"].map((name) => ({ name, source: spellSource(name), ownerKey })),
  });
}

// A level 2 Sorcerer: its Sorcery Points card shows the points alone, with no Metamagic button.
const SORCERER_TWO_ID = "char_sorcerer_two";
function sorcererTwoCharacter() {
  return makeChar({
    id: SORCERER_TWO_ID,
    name: "Lys",
    createdAt: 23,
    updatedAt: 23,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Sorcerer", source: catalogSource("classes", "Sorcerer"), level: 2 }],
    currentHp: 12,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 3 Wizard with Burning Hands (a Dexterity save) and Magic Missile prepared. Cast on Burning Hands offers the
// 1st and 2nd level slots, so its cast sheet opens with the save line. `used` sets the slots already spent.
export const CAST_WIZARD_ID = "char_cast_wizard";
export const CAST_EMPTY_ID = "char_cast_empty";
function castWizardCharacter({ id, name, used }) {
  const classSource = catalogSource("classes", "Wizard");
  const ownerKey = `Wizard__${classSource}`;
  const spellSource = (spell) => catalogSource("spells", spell);
  const known = ["Burning Hands", "Magic Missile", "Mage Hand"];
  return makeChar({
    id,
    name,
    createdAt: 97,
    updatedAt: 97,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
    classes: [{ className: "Wizard", source: classSource, level: 3 }],
    currentHp: 15,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    knownSpells: known.map((spell) => ({ name: spell, source: spellSource(spell), ownerKey })),
    preparedSpells: ["Burning Hands", "Magic Missile"].map((spell) => `${spell}__${spellSource(spell)}__${ownerKey}`),
    usedSpellSlots: used,
  });
}

// A level 3 Wizard with Fire Bolt and a prepared Burning Hands, Stunned with free slots: every Cast on the Spells and
// Actions tabs is blocked with the condition's name, and the cantrip's dice still show on the Actions row.
export const STUNNED_CASTER_ID = "char_stunned_caster";
function stunnedCasterCharacter() {
  const classSource = catalogSource("classes", "Wizard");
  const ownerKey = `Wizard__${classSource}`;
  const spellSource = (spell) => catalogSource("spells", spell);
  return makeChar({
    id: STUNNED_CASTER_ID,
    name: "Orrin",
    createdAt: 39,
    updatedAt: 39,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
    classes: [{ className: "Wizard", source: classSource, level: 3 }],
    currentHp: 15,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    conditions: ["Stunned"],
    knownSpells: [
      { name: "Fire Bolt", source: spellSource("Fire Bolt"), ownerKey },
      { name: "Burning Hands", source: spellSource("Burning Hands"), ownerKey },
    ],
    preparedSpells: [`Burning Hands__${spellSource("Burning Hands")}__${ownerKey}`],
  });
}

// A level 3 Wizard with Toll the Dead (XGE, so integrated mode only). Its two dice are alternatives, so Cast opens the
// sheet with both listed, and the sheet's Rolls line names both.
export const CAST_TOLL_ID = "char_cast_toll";
function castTollCharacter() {
  const classSource = catalogSource("classes", "Wizard");
  const ownerKey = `Wizard__${classSource}`;
  return makeChar({
    id: CAST_TOLL_ID,
    name: "Tollan",
    createdAt: 96,
    updatedAt: 96,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
    classes: [{ className: "Wizard", source: classSource, level: 3 }],
    currentHp: 15,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    knownSpells: [{ name: "Toll the Dead", source: catalogSource("spells", "Toll the Dead"), ownerKey }],
  });
}

// A level 3 Wizard with Fire Bolt (a cantrip, rolled at the character's level) and Burning Hands prepared. The
// Actions tab lists both, and each row's Cast sits beside its roll badges.
export const ACTIONS_CAST_ID = "char_actions_cast";
function actionsCastCharacter() {
  const classSource = catalogSource("classes", "Wizard");
  const ownerKey = `Wizard__${classSource}`;
  const spellSource = (spell) => catalogSource("spells", spell);
  return makeChar({
    id: ACTIONS_CAST_ID,
    name: "Ada",
    createdAt: 99,
    updatedAt: 99,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
    classes: [{ className: "Wizard", source: classSource, level: 3 }],
    currentHp: 15,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    knownSpells: ["Fire Bolt", "Burning Hands"].map((spell) => ({ name: spell, source: spellSource(spell), ownerKey })),
    preparedSpells: [`Burning Hands__${spellSource("Burning Hands")}__${ownerKey}`],
  });
}

// A level 3 Wizard concentrating on Hold Person, which is prepared. Casting it again asks before it replaces the spell.
export const CONCENTRATING_CAST_ID = "char_cast_concentrating";
function concentratingCastCharacter() {
  const classSource = catalogSource("classes", "Wizard");
  const ownerKey = `Wizard__${classSource}`;
  const spellSource = catalogSource("spells", "Hold Person");
  return makeChar({
    id: CONCENTRATING_CAST_ID,
    name: "Nell",
    createdAt: 98,
    updatedAt: 98,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
    classes: [{ className: "Wizard", source: classSource, level: 3 }],
    currentHp: 15,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    knownSpells: [{ name: "Hold Person", source: spellSource, ownerKey }],
    preparedSpells: [`Hold Person__${spellSource}__${ownerKey}`],
    concentration: { name: "Hold Person", source: spellSource, ownerKey, level: 2 },
  });
}

// A level 11 Warlock who is also a level 1 Wizard, with a Mystic Arcanum chosen. Its Wizard page shows the arcanum
// row with the Warlock's DC and attack bonus (Charisma 18 at total level 12: DC 16, +8).
const ARCANUM_OTHER_ID = "char_arcanum_other";
function arcanumOtherClassCharacter() {
  return makeChar({
    id: ARCANUM_OTHER_ID,
    name: "Oren",
    createdAt: 24,
    updatedAt: 24,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 8, dex: 14, con: 14, int: 16, wis: 10, cha: 18 },
    classes: [
      { className: "Warlock", source: catalogSource("classes", "Warlock"), level: 11 },
      { className: "Wizard", source: catalogSource("classes", "Wizard"), level: 1 },
    ],
    ruleChoices: [
      {
        id: "Warlock__Mystic Arcanum 11",
        trait: "Mystic Arcanum (6th Level)",
        origin: "class",
        choose: 1,
        from: ["Circle of Death"],
        picked: ["Circle of Death"],
      },
    ],
    currentHp: 40,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 11 Warlock with Sunbeam in its Mystic Arcanum and Armor of Shadows, which grants Mage Armor at will: the
// arcanum card and the at-will row both show Cast.
const ARCANUM_CAST_ID = "char_arcanum_cast";
function arcanumCastCharacter() {
  return makeChar({
    id: ARCANUM_CAST_ID,
    name: "Ves",
    createdAt: 25,
    updatedAt: 25,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 8, dex: 14, con: 14, int: 10, wis: 12, cha: 18 },
    classes: [{ className: "Warlock", source: catalogSource("classes", "Warlock"), level: 11 }],
    ruleChoices: [
      {
        id: "Warlock__Mystic Arcanum 11",
        trait: "Mystic Arcanum (6th Level)",
        origin: "class",
        choose: 1,
        from: ["Sunbeam"],
        picked: ["Sunbeam"],
      },
      {
        id: "PHB__Warlock__Invocations 2",
        trait: "Eldritch Invocations (2nd Level)",
        origin: "class",
        choose: 1,
        from: ["Armor of Shadows"],
        picked: ["Armor of Shadows"],
      },
    ],
    currentHp: 40,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A level 1 Fighter with a Longsword equipped and ammunition carried, so the Actions tab's weapon row has a
// rollable to-hit badge (+5) and damage pool (1d8 + 3), and a roll scenario can assert nothing is spent.
export const ACTIONS_ID = "char_actions";
export const ACTIONS_ROUTE = `/character/${ACTIONS_ID}`;
function actionsCharacter() {
  return makeChar({
    id: ACTIONS_ID,
    name: "Kara",
    createdAt: 22,
    updatedAt: 22,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    currentHp: 12,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    items: [
      {
        id: "item_longsword",
        name: "Longsword",
        source: catalogSource("items", "Longsword"),
        quantity: 1,
        isEquipped: true,
        damage: "1d8",
        damageType: "slashing",
      },
      {
        id: "item_arrows",
        name: "Arrows (20)",
        source: catalogSource("items", "Arrows (20)"),
        quantity: 20,
        isEquipped: false,
      },
    ],
    resourceCounters: {
      second_wind: { id: "second_wind", name: "Second Wind", current: 1, max: 1, resetOn: "short" },
    },
  });
}

// A level 3 Wizard with Fire Bolt known, Prone: a Cast of the cantrip rolls its spell attack with disadvantage and
// the card names Prone.
export const CONDITIONED_CASTER_ID = "char_conditioned_caster";
function conditionedCasterCharacter() {
  const classSource = catalogSource("classes", "Wizard");
  const ownerKey = `Wizard__${classSource}`;
  return makeChar({
    id: CONDITIONED_CASTER_ID,
    name: "Fenn",
    createdAt: 30,
    updatedAt: 30,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 8, dex: 14, con: 12, int: 16, wis: 12, cha: 10 },
    classes: [{ className: "Wizard", source: classSource, level: 3 }],
    currentHp: 15,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    conditions: ["Prone"],
    knownSpells: [{ name: "Fire Bolt", source: catalogSource("spells", "Fire Bolt"), ownerKey }],
  });
}

// The concentrating Wizard at Exhaustion 3: its Constitution save rolls with disadvantage and names the cause.
// Two of them, one per scenario: a scenario's damage stays on its character for the scenarios that follow it.
export const CONCENTRATING_EXHAUSTED_ID = "char_concentrating_exhausted";
export const CONCENTRATING_EXHAUSTED_CARD_ID = "char_concentrating_exhausted_card";
function concentratingExhaustedCharacter({ id, name, createdAt }) {
  return { ...concentratingCastCharacter(), id, name, createdAt, updatedAt: createdAt, conditions: ["Exhaustion 3"] };
}

// A level 1 Fighter with a Longsword equipped and the given conditions, for the Condition Mode scenarios. Its
// ability modifiers are Str +3, Dex +1, Con +2, Int +0, Wis +0, Cha -1; Str and Con saves are proficient (+5, +4);
// its Longsword to-hit is +5.
export const CONDITIONED_POISONED_ID = "char_conditioned_poisoned";
export const CONDITIONED_INVISIBLE_ID = "char_conditioned_invisible";
export const CONDITIONED_BOTH_ID = "char_conditioned_both";
export const CONDITIONED_STUNNED_ID = "char_conditioned_stunned";
export const EXHAUSTION_PICKER_ID = "char_exhaustion_picker";
export const EXHAUSTION_LOWER_ID = "char_exhaustion_lower";
export const EXHAUSTION_BADGE_ID = "char_exhaustion_badge";
export const EXHAUSTION_REMOVE_ID = "char_exhaustion_remove";
export const EXHAUSTION_HALVED_ID = "char_exhaustion_halved";
export const GRAPPLED_SPEED_ID = "char_grappled_speed";
export const EXHAUSTION_REST_ID = "char_exhaustion_rest";
export const RESTRAINED_ID = "char_conditioned_restrained";
export const GRAPPLED_SWIMMER_ID = "char_grappled_swimmer";
// A Lizardfolk, integrated mode only (no SRD race swims): its swim speed is 30 ft, and Grappled sets it to 0.
function grappledSwimmerCharacter() {
  return {
    ...conditionedFighterCharacter({ id: GRAPPLED_SWIMMER_ID, name: "Skwal", createdAt: 41, conditions: ["Grappled"] }),
    race: { name: "Lizardfolk", source: catalogSource("races", "Lizardfolk") },
  };
}
function conditionedFighterCharacter({ id, name, createdAt, conditions }) {
  return makeChar({
    id,
    name,
    createdAt,
    updatedAt: createdAt,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    baseAbilityScores: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    currentHp: 12,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    conditions,
    items: [
      {
        id: "item_longsword",
        name: "Longsword",
        source: catalogSource("items", "Longsword"),
        quantity: 1,
        isEquipped: true,
        damage: "1d8",
        damageType: "slashing",
      },
    ],
  });
}

// A draft on the Background step: a level 1 Human Fighter with no background picked yet. The home list shows
// it as "Draft · Background", and opening it lands on the Background step of the Creation Flow, not the sheet.
export const DRAFT_ID = "char_draft";
function draftCharacter() {
  return makeChar({
    id: DRAFT_ID,
    name: "Sable",
    createdAt: 16,
    updatedAt: 16,
    startingOption: "equipment",
    race: {
      name: "Human",
      source: catalogSource("races", "Human"),
      ...(INTEGRATED ? { subraceName: "Variant", subraceSource: "PHB" } : {}),
    },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    currentHp: 12,
    backgroundGrantsApplied: true,
    creationProgress: { currentStep: "background" },
  });
}

// A finished level 1 Fighter with a point-buy Strength of 8 and no ancestry, so the identity panel shows the
// signed modifier of a score below 10: "8 (-1)", never "(+-1)".
const LOW_SCORE_ID = "char_lowscore";
function lowScoreCharacter() {
  return makeChar({
    id: LOW_SCORE_ID,
    name: "Pip",
    createdAt: 19,
    updatedAt: 19,
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    startingOption: "equipment",
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    currentHp: 10,
    baseAbilityScores: { str: 8, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  });
}

// A finished level 1 Fighter with Constitution 8, so the Level-Up Flow's Hit Points step shows the
// Constitution modifier with its sign: "1d10-1", never "1d10+-1".
export const LOW_CON_ID = "char_lowcon";
function lowConCharacter() {
  return makeChar({
    id: LOW_CON_ID,
    name: "Bramble",
    createdAt: 21,
    updatedAt: 21,
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    startingOption: "equipment",
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    currentHp: 9,
    baseAbilityScores: { str: 14, dex: 10, con: 8, int: 10, wis: 10, cha: 10 },
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A finished level 20 Fighter: at the level cap the sheet's header hides Level up (there is no level left
// to gain) and keeps Edit Build.
export const MAX_LEVEL_ID = "char_maxlevel";
function maxLevelCharacter() {
  return makeChar({
    id: MAX_LEVEL_ID,
    name: "Ulric",
    createdAt: 22,
    updatedAt: 22,
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    startingOption: "equipment",
    baseAbilityScores: { str: 20, dex: 14, con: 16, int: 10, wis: 12, cha: 8 },
    classes: [
      {
        className: "Fighter",
        source: catalogSource("classes", "Fighter"),
        level: 20,
        subclassName: "Champion",
        subclassSource: "SRD",
      },
    ],
    currentHp: 120,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// Fixed Rolled Abilities results, so a scenario can tap a chip by its total without depending on the roll.
const ROLLED_RESULTS = [
  { dice: [{ sides: 6, face: 6, dropped: false }, { sides: 6, face: 5, dropped: false }, { sides: 6, face: 5, dropped: false }, { sides: 6, face: 4, dropped: true }], droppedIndex: 3, total: 16 },
  { dice: [{ sides: 6, face: 6, dropped: false }, { sides: 6, face: 5, dropped: false }, { sides: 6, face: 4, dropped: false }, { sides: 6, face: 4, dropped: true }], droppedIndex: 3, total: 15 },
  { dice: [{ sides: 6, face: 6, dropped: false }, { sides: 6, face: 4, dropped: false }, { sides: 6, face: 4, dropped: false }, { sides: 6, face: 4, dropped: true }], droppedIndex: 3, total: 14 },
  { dice: [{ sides: 6, face: 5, dropped: false }, { sides: 6, face: 4, dropped: false }, { sides: 6, face: 3, dropped: false }, { sides: 6, face: 3, dropped: true }], droppedIndex: 3, total: 12 },
  { dice: [{ sides: 6, face: 4, dropped: false }, { sides: 6, face: 4, dropped: false }, { sides: 6, face: 3, dropped: false }, { sides: 6, face: 3, dropped: true }], droppedIndex: 3, total: 11 },
  { dice: [{ sides: 6, face: 3, dropped: false }, { sides: 6, face: 3, dropped: false }, { sides: 6, face: 3, dropped: false }, { sides: 6, face: 3, dropped: true }], droppedIndex: 3, total: 9 },
];

// A finished Fighter whose abilities were rolled with the fixed results above: `picks` null leaves every slot
// unplaced, the full map places one result on each ability.
const ROLLED_ID = "char_rolled";
const ROLLED_PICKS_ID = "char_rolledpicks";
function rolledCharacter(id, name, picks) {
  const totals = ROLLED_RESULTS.map((r) => r.total);
  return makeChar({
    id,
    name,
    createdAt: 20,
    updatedAt: 20,
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    startingOption: "equipment",
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    currentHp: 10,
    abilityMethod: "rolled",
    rolledAbilities: ROLLED_RESULTS,
    rolledAbilityPicks: picks ?? {},
    baseAbilityScores: picks
      ? { str: totals[0], dex: totals[1], con: totals[2], int: totals[3], wis: totals[4], cha: totals[5] }
      : { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  });
}

// A draft on the Review step with every step valid: Fighter 1 with its class skills and Fighting Style picked,
// Human (Variant in integrated mode), Acolyte, a full standard array, starting gold, and a name. Confirming
// Review finishes the character and opens its sheet.
export const REVIEW_DRAFT_ID = "char_reviewdraft";
function reviewDraftCharacter() {
  const standardArray = { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 };
  const base = makeChar({
    id: REVIEW_DRAFT_ID,
    name: "Wren",
    createdAt: 17,
    updatedAt: 17,
    startingOption: "gold",
    race: {
      name: "Human",
      source: catalogSource("races", "Human"),
      ...(INTEGRATED ? { subraceName: "Variant", subraceSource: "PHB" } : {}),
    },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    classes: [{ className: "Fighter", source: catalogSource("classes", "Fighter"), level: 1 }],
    currentHp: 12,
    abilityMethod: "standardArray",
    standardArrayPicks: standardArray,
    baseAbilityScores: standardArray,
    ruleChoices: [
      {
        id: "PHB__Fighter__Fighting Style",
        trait: "Fighting Style",
        origin: "class",
        choose: 1,
        from: ["Defense"],
        picked: ["Defense"],
      },
    ],
    creationProgress: { currentStep: "review" },
  });
  // The Fighter's starting skill grant, picked with two of its skills. Its id names the PHB with either catalog.
  const startingSkillId = "PHB/Fighter/Starting Proficiencies@1#skills:choice:from";
  return { ...base, proficiencyPicks: { [startingSkillId]: ["Acrobatics", "Athletics"] } };
}

// A finished level 3 Battle Master with its Fighting Style and three maneuvers picked and a claimed kit.
// Edit Build reopens its Creation Flow; lowering the Fighter releases the level-3 maneuvers and flags their steps.
export const EDIT_BUILD_ID = "char_editbuild";
function editBuildCharacter() {
  return makeChar({
    id: EDIT_BUILD_ID,
    name: "Haldane",
    createdAt: 18,
    updatedAt: 18,
    startingOption: "equipment",
    race: { name: "Human", source: catalogSource("races", "Human") },
    background: { name: "Acolyte", source: catalogSource("backgrounds", "Acolyte") },
    abilityMethod: "standardArray",
    standardArrayPicks: { str: 15, dex: 14, con: 13, int: 10, wis: 12, cha: 8 },
    baseAbilityScores: { str: 15, dex: 14, con: 13, int: 10, wis: 12, cha: 8 },
    classes: [
      {
        className: "Fighter",
        source: catalogSource("classes", "Fighter"),
        level: 3,
        subclassName: "Battle Master",
        subclassSource: "PHB",
      },
    ],
    currentHp: 28,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
    ruleChoices: [
      {
        id: "PHB__Fighter__Fighting Style",
        trait: "Fighting Style",
        origin: "class",
        choose: 1,
        from: ["Defense"],
        picked: ["Defense"],
      },
      {
        id: "PHB__Fighter__Battle Master__Maneuvers 3",
        trait: "Combat Superiority (3rd Level)",
        origin: "subclass",
        choose: 3,
        from: ["Riposte", "Rally", "Trip Attack"],
        picked: ["Riposte", "Rally", "Trip Attack"],
      },
    ],
  });
}

// The nested folders the home list shows: "Trips" holds a character and the subfolder "Day 1", which holds one.
const FOLDER_TRIPS_ID = "folder_trips";
const FOLDER_DAY1_ID = "folder_day1";
const TRIP_DIRECT_ID = "char_trip_direct";
const TRIP_DAY1_ID = "char_trip_day1";

function folderCharacter({ id, name, folderId, createdAt }) {
  return makeChar({
    id,
    name,
    folderId,
    createdAt,
    updatedAt: createdAt,
    race: { name: "Half-Orc", source: "PHB" },
    background: { name: "Acolyte", source: "PHB" },
    startingOption: "equipment",
    classes: [{ className: "Fighter", source: "PHB", level: 1 }],
    currentHp: 12,
    startingGrantsApplied: true,
    backgroundGrantsApplied: true,
  });
}

// A 3:1 portrait with a red left third, a green middle third and a blue right third. A square thumbnail filled from
// the centre shows only green; a stretched or contained one shows red or blue or empty space at its edges.
export const PORTRAIT_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100" viewBox="0 0 300 100">' +
    '<rect x="0" y="0" width="100" height="100" fill="#ff0000"/>' +
    '<rect x="100" y="0" width="100" height="100" fill="#00ff00"/>' +
    '<rect x="200" y="0" width="100" height="100" fill="#0000ff"/>' +
    "</svg>",
)}`;

// The seed a scenario names with `seed:` instead of the run's default: the same seed with its library changed.
export const SEED_VARIANTS = {
  empty: (seed) => ({ ...seed, characters: [], folders: [] }),
  backup: (seed) => ({ ...seed, importBackup: { characters: [], folders: [], importedAt: 1765800000000 } }),
};

// The seed the app starts from: the characters, folders, settings, and (integrated mode) the catalog.
export function buildSeed({ root, integrated }) {
  ROOT = root;
  INTEGRATED = integrated;
  // Record sources the active catalog uses, so seeded characters refer to records the app can find.
  const catalogDir = INTEGRATED ? join(ROOT, "dnd5eToolsScrap", "data") : join(ROOT, "src", "data");
  catalogSource = makeCatalogReader(catalogDir).catalogSource;
  const defaults = defaultSettings();
  return {
    characters: [
      makeChar({
        id: CHARACTER_ID,
        name: "Rendar",
        createdAt: 1,
        updatedAt: 1,
        race: { name: "Half-Orc", source: "PHB" },
        background: { name: "Acolyte", source: "PHB" },
        startingOption: "equipment",
        classes: [{ className: "Paladin", source: "PHB", level: 1 }],
        currentHp: 10,
        startingGrantsApplied: true,
        backgroundGrantsApplied: true,
        // Added Proficiencies: a known tool and a known and a long custom language, so the Stats tab shows the "added" rows.
        addedTools: ["Smith's Tools"],
        addedLanguages: ["Elvish", "Dusty Hollow Cant of Vennmoor"],
        avatarUri: PORTRAIT_URI,
      }),
      makeChar({
        id: DRUID_ID,
        name: "Mossa",
        createdAt: 2,
        updatedAt: 2,
        startingOption: "equipment",
        classes: [{ className: "Druid", source: "PHB", level: 4 }],
        currentHp: 14,
        startingGrantsApplied: true,
        backgroundGrantsApplied: true,
        activeWildShape: { name: "Black Bear", source: "SRD", ac: 11, currentHp: 12, maxHp: 19, tempHp: 4 },
      }),
      wizardCharacter(),
      sorcererWarlockCharacter(),
      ...(INTEGRATED ? [artificerCharacter()] : []),
      halfElfCharacter(),
      ...(INTEGRATED ? [tieflingCharacter()] : []),
      rangerCharacter(),
      rangerHunterCharacter(),
      longNameCharacter(),
      noticesCharacter(),
      noticesManyCharacter(),
      noticesFewCharacter(),
      ...(INTEGRATED ? [kenseiCharacter()] : []),
      ...(INTEGRATED ? [initiativeCharacter(), asiFighterCharacter(), subclassDraftCharacter(), subclassEditCharacter()] : []),
      bardCharacter(),
      noRaceCharacter(),
      noBackgroundCharacter(),
      fighterCharacter({ id: FIGHTER_ID, name: "Tavish", picked: false }),
      fighterCharacter({ id: FIGHTER_PICKED_ID, name: "Brannoc", picked: true }),
      battleMasterCharacter(),
      levelUpBattleMasterCharacter(),
      ...(INTEGRATED ? [levelUpFighterTwoCharacter(), levelUpRogueCharacter()] : []),
      ...(INTEGRATED ? [magicInitiateCharacter()] : []),
      highElfCharacter(),
      ...(INTEGRATED ? [backgroundFeatCharacter(), variantOriginCharacter(), variantSkilledCharacter(), asiSkilledCharacter()] : []),
      grantedSpellsCharacter(),
      ...(INTEGRATED ? [preparedGrantCharacter(), preparedFighterCharacter()] : []),
      ...(INTEGRATED ? [clericCharacter({ id: CLERIC_ID, name: "Corwin", domain: false })] : []),
      clericCharacter({ id: CLERIC_DOMAIN_ID, name: "Ysolde", domain: true }),
      INTEGRATED ? knowledgeClericCharacter() : multiclassSkillCharacter(),
      draftCharacter(),
      reviewDraftCharacter(),
      editBuildCharacter(),
      lowScoreCharacter(),
      lowConCharacter(),
      maxLevelCharacter(),
      rolledCharacter(ROLLED_ID, "Bram", null),
      rolledCharacter(ROLLED_PICKS_ID, "Ivo", { str: 0, dex: 1, con: 2, int: 3, wis: 4, cha: 5 }),
      arcanumCharacter(),
      arcanumOtherClassCharacter(),
      arcanumCastCharacter(),
      sorcererTwoCharacter(),
      levelUpSorcererCharacter(),
      castWizardCharacter({ id: CAST_WIZARD_ID, name: "Cass", used: { 1: 1 } }),
      castWizardCharacter({ id: CAST_EMPTY_ID, name: "Emil", used: { 1: 4, 2: 2 } }),
      ...(INTEGRATED ? [castTollCharacter()] : []),
      concentratingCastCharacter(),
      actionsCastCharacter(),
      actionsCharacter(),
      conditionedFighterCharacter({ id: CONDITIONED_POISONED_ID, name: "Pell", createdAt: 26, conditions: ["Poisoned"] }),
      conditionedFighterCharacter({ id: CONDITIONED_INVISIBLE_ID, name: "Wren", createdAt: 27, conditions: ["Invisible"] }),
      conditionedFighterCharacter({ id: CONDITIONED_BOTH_ID, name: "Sable Vane", createdAt: 28, conditions: ["Invisible", "Poisoned"] }),
      conditionedFighterCharacter({ id: CONDITIONED_STUNNED_ID, name: "Quill", createdAt: 29, conditions: ["Stunned"] }),
      conditionedCasterCharacter(),
      stunnedCasterCharacter(),
      concentratingExhaustedCharacter({ id: CONCENTRATING_EXHAUSTED_ID, name: "Ottie", createdAt: 31 }),
      concentratingExhaustedCharacter({ id: CONCENTRATING_EXHAUSTED_CARD_ID, name: "Pim", createdAt: 32 }),
      // The Exhaustion stepper: each scenario that changes the level has its own Character.
      conditionedFighterCharacter({ id: EXHAUSTION_PICKER_ID, name: "Tam", createdAt: 33, conditions: [] }),
      conditionedFighterCharacter({ id: EXHAUSTION_LOWER_ID, name: "Ilse", createdAt: 34, conditions: [] }),
      conditionedFighterCharacter({ id: EXHAUSTION_BADGE_ID, name: "Oren", createdAt: 35, conditions: ["Exhaustion"] }),
      conditionedFighterCharacter({ id: EXHAUSTION_REMOVE_ID, name: "Vesna", createdAt: 36, conditions: ["Exhaustion 2"] }),
      // Its maximum of 12 reads 6 at Exhaustion 4; current HP sits at that 6.
      { ...conditionedFighterCharacter({ id: EXHAUSTION_HALVED_ID, name: "Brann", createdAt: 37, conditions: ["Exhaustion 4"] }), currentHp: 6 },
      // Grappled sets the walking speed to 0; the Movement Speeds detail names the cause.
      conditionedFighterCharacter({ id: GRAPPLED_SPEED_ID, name: "Ferro", createdAt: 38, conditions: ["Grappled"] }),
      // Exhaustion 4 halves the maximum to 15 on the sheet; the Long Rest preview reads it after the level falls to 3.
      { ...conditionedFighterCharacter({ id: EXHAUSTION_REST_ID, name: "Hale", createdAt: 39, conditions: ["Exhaustion 4"] }), maxHpOverride: 31, currentHp: 15 },
      conditionedFighterCharacter({ id: RESTRAINED_ID, name: "Mavi", createdAt: 40, conditions: ["Restrained"] }),
      ...(INTEGRATED ? [grappledSwimmerCharacter(), aberrantSorcererCharacter()] : []),
      folderCharacter({ id: TRIP_DIRECT_ID, name: "Bo", folderId: FOLDER_TRIPS_ID, createdAt: 90 }),
      folderCharacter({ id: TRIP_DAY1_ID, name: "Aria", folderId: FOLDER_DAY1_ID, createdAt: 91 }),
    ],
    // "Camp" stays as the draft-folder check expects: "New character" leaves its draft in Uncategorized, and
    // Camp's count badge does not change. "Trips" holds "Day 1", which holds a character.
    folders: [
      { id: "folder_camp", name: "Camp", createdAt: 1 },
      { id: FOLDER_TRIPS_ID, name: "Trips", createdAt: 2, parentId: null },
      { id: FOLDER_DAY1_ID, name: "Day 1", createdAt: 3, parentId: FOLDER_TRIPS_ID },
    ],
    settings: {
      ...defaults,
      hasCompletedFirstRun: true,
      // AAG is switched on for the Astral Drifter background, which grants Magic Initiate (the background section lists its feat only when the book is on).
      // SCC is switched on for Strixhaven Initiate, which the Spells tab scenario holds.
      activeResourceBooks: INTEGRATED ? [...new Set([...defaults.activeResourceBooks, "MM", "AAG", "SCC"])] : defaults.activeResourceBooks,
    },
    integrated: INTEGRATED ? withPreparedGrantFeat(integratedCollections(ROOT)) : null,
  };
}

export function buildScreens({ integrated }) {
  INTEGRATED = integrated;
  // The screens each width visits, in order. `route` is opened first (a modal always reopens its route).
  // `tabs` are tapped in order. `open` is the list of steps played in order (for example the one that opens a
  // modal), and `modal` is that modal's title. Each step is one tap, as data: `{ tap: { text, exact } }` taps by
  // text, `{ tap: { pattern } }` by a text pattern, `{ tap: { label, exact } }` by accessibility label, and
  // `index` picks which match to tap (the first by default). A step with `name` instead of a locator has no
  // native form; the scenario carrying one is flagged web-only below. `ready` (a string or regex) is text the
  // screen shows once it is ready. `nativeTexts` lists further texts the Android player waits for in the dump
  // once ready (the web check reads `expect` instead). `scrollTo` scrolls a needle into view. A scenario may
  // also carry `wide`: `{ minWidth, ...overrides }`, merged over the scenario by the web runner
  // (scripts/lib/scenario-override.mjs, applyWideOverride) when the page width is at or above `minWidth`, so one
  // scenario can assert a different path at wide widths (the Android runner never applies it). `seed` names a
  // SEED_VARIANTS entry the scenario starts from instead of the run's seed; the Android runner re-seeds when it
  // differs from the previous scenario's.
  const RENDAR_ROUTE = `/character/${CHARACTER_ID}`;
  const DRUID_ROUTE = `/character/${DRUID_ID}`;
  const WIZARD_ROUTE = `/character/${WIZARD_ID}`;
  const ARTIFICER_ROUTE = `/character/${ARTIFICER_ID}`;
  const LONG_NAME_ROUTE = `/character/${LONG_NAME_ID}`;
  const NOTICES_ROUTE = `/character/${NOTICES_ID}`;
  const NOTICES_MANY_ROUTE = `/character/${NOTICES_MANY_ID}`;
  const NOTICES_FEW_ROUTE = `/character/${NOTICES_FEW_ID}`;
  const KENSEI_ROUTE = `/character/${KENSEI_ID}`;
  const INITIATIVE_ROUTE = `/character/${INITIATIVE_ID}`;
  const BATTLE_MASTER_ROUTE = `/character/${BATTLE_MASTER_ID}`;
  // The Creation Flow routes: the same builder sections, reached through /build/<id>?step=<stepId>.
  const buildRoute = (id, step) => `/build/${id}?step=${step}`;
  const REVIEW_DRAFT_ROUTE = `/build/${REVIEW_DRAFT_ID}?step=review`;
  const screens = [
      { shot: true, name: "Builder Abilities", route: buildRoute(CHARACTER_ID, "abilities"), ready: /points remaining/i },
      // The Standard Array pool: tapping a value makes it pending without narrating the next tap, and the card
      // does not carry the numbered how-to lines.
      { name: "Abilities standard array pending", route: buildRoute(CHARACTER_ID, "abilities"), open: [{ tap: { text: "Std Array", exact: true } }, { tap: { text: "15", exact: true } }], ready: "Reset", expect: { absentMatching: [/Now tap an ability slot/, /Tap a value from the pool/], fitsWidth: true } },
      // The Rolled Abilities method: switch to it and roll, so the six results with their dice are checked too.
      { name: "Abilities rolled", route: buildRoute(CHARACTER_ID, "abilities"), open: [{ tap: { text: "Rolled", exact: true } }, { tap: { text: "Roll", exact: true } }], ready: /reroll/i, scrollTo: "Reroll" },
      // A pending rolled chip shows no "Now tap an ability slot" hint.
      { name: "Rolled pending chip hint", route: buildRoute(ROLLED_ID, "abilities"), open: [{ tap: { text: "15", exact: true } }], ready: "Reroll", expect: { absentMatching: [/Now tap an ability slot/], fitsWidth: true } },
      // Re-tapping the already-active Rolled method does nothing: the placements stay on their slots.
      { name: "Rolled retap keeps placements", route: buildRoute(ROLLED_PICKS_ID, "abilities"), open: [{ tap: { text: "Rolled", exact: true } }], ready: /reroll/i, expect: { absentMatching: [/^—$/], fitsWidth: true } },
      // The identity panel of a point-buy 8 score shows a signed modifier: "8 (-1)", never "8 (+-1)". On
      // phones and at 768-1023px the panel opens from the identity line (phone bottom bar, wide footer) as
      // the "Character" modal; from 1024px up it is the side column, on screen with no tap and no modal.
      {
        name: "Builder identity panel",
        route: buildRoute(LOW_SCORE_ID, "class"),
        open: [{ tap: { pattern: "^Fighter 1 · Acolyte$" } }],
        modal: "Character",
        expect: { texts: ["8 (-1)"], absent: ["8 (+-1)"], fitsWidth: true },
        wide: {
          minWidth: BREAKPOINTS.desktop,
          open: [],
          modal: null,
          ready: "8 (-1)",
          expect: { texts: ["8 (-1)"], absent: ["8 (+-1)"], fitsWidth: true },
        },
      },
      { shot: true, name: "Builder Race", route: buildRoute(CHARACTER_ID, "race"), ready: /traits:/i },
      { name: "Builder Race language choice", route: buildRoute(HALF_ELF_ID, "race"), ready: /Granted Languages:/, scrollTo: "Granted Languages:" },
      // The Subrace step (integrated mode only, where the held race offers several forms): the banner names the
      // ancestry and shows no Size or Darkvision line.
      ...(INTEGRATED
        ? [{ name: "Builder Subrace step", route: buildRoute(HIGH_ELF_ID, "subrace"), ready: "Subrace", expect: { texts: ["Subrace"], absentMatching: [/^Size /, /Darkvision/], fitsWidth: true } }]
        : []),
      // The SCAG Tiefling's one Increase Choice row (integrated mode only).
      ...(INTEGRATED
        ? [
            {
              name: "Builder Race Tiefling choice row",
              route: buildRoute(TIEFLING_ID, "race"),
              ready: "Choose +2 to 1 ability score (0/1 chosen)",
              scrollTo: "Choose +2 to 1 ability score",
              expect: { texts: ["DEX", "CHA"], absent: ["STR", "INT", "WIS"], fitsWidth: true },
            },
            {
              name: "Builder Race Tiefling choice row picked",
              route: buildRoute(TIEFLING_ID, "race"),
              open: [{ tap: { text: "CHA", exact: true } }],
              ready: "Choose +2 to 1 ability score (1/1 chosen)",
              scrollTo: "Choose +2 to 1 ability score",
              expect: { texts: ["CHA +2", "DEX"], absent: ["STR", "INT", "WIS"], fitsWidth: true },
            },
          ]
        : []),
      { name: "Builder Class feats", route: buildRoute(HALF_ELF_ID, "asiFeats"), ready: /Selected Ability Improvements/i, scrollTo: "Selected Ability Improvements" },
      { shot: true, name: "Builder Background", route: buildRoute(CHARACTER_ID, "background"), ready: /background benefits/i, scrollTo: "Claim again", expect: { absentMatching: [/Granted and chosen from race, background/], fitsWidth: true } },
      // Pickers for characters with no race (the race list) or no background (the background list, then the Custom Background creator).
      // In integrated mode Half-Elf's card has the plain row, the race's own form with no subrace name, under "Subraces / Variants:".
      { name: "Builder Race picker", route: buildRoute(NO_RACE_ID, "race"), ready: "Half-Elf", scrollTo: "Half-Elf", expect: { placeholders: ["Search races…"], plainRaceRow: INTEGRATED ? "Half-Elf" : undefined } },
      { name: "Builder Background picker", route: buildRoute(NO_BG_ID, "background"), ready: "Create Custom", expect: { texts: ["Acolyte"], placeholders: ["Search backgrounds…"], absentMatching: [/Create your own background with a custom name/], fitsWidth: true } },
      {
        name: "Builder Background custom form",
        route: buildRoute(NO_BG_ID, "background"),
        open: [{ tap: { text: "Create Custom", exact: true } }],
        ready: "Apply Custom Background",
        scrollTo: "Feature from Another Background (optional):",
        expect: {
          texts: [
            "Background Name:",
            "Select 2 Skill Proficiencies:",
            "Acrobatics",
            "Select 2 Tool or Language Proficiencies:",
            "Elvish",
            "Feature from Another Background (optional):",
          ],
          placeholders: ["e.g. Bounty Hunter, Village Hero...", "Search features…"],
          absentMatching: [/Create your own background with a custom name/],
        },
      },
      { shot: true, name: "Builder Class", route: buildRoute(CHARACTER_ID, "class"), ready: /total level/i, scrollTo: "Total Level:" },
      { name: "Builder Class proficiency choices", route: buildRoute(RANGER_ID, "classChoices"), ready: "Class & Subclass Choices", scrollTo: "Class & Subclass Choices" },
      { shot: true, name: "Class Choices SRD Hunter", route: buildRoute(RANGER_HUNTER_ID, "classChoices"), ready: "Hunter's Prey", scrollTo: "Hunter's Prey", expect: { texts: ["Hunter's Prey", "Colossus Slayer", "Giant Killer", "Horde Breaker"], fitsWidth: true } },
      // Kensei weapons (integrated mode only): the Path of the Kensei choices, and the weapon rows they add to the sheet.
      ...(INTEGRATED
        ? [
            { name: "Builder Class kensei weapon choices", route: buildRoute(KENSEI_ID, "classChoices"), ready: /Path of the Kensei/, scrollTo: "Path of the Kensei" },
            { name: "Stats kensei weapon proficiencies", route: KENSEI_ROUTE, tabs: ["Stats"], ready: /hit points/i, scrollTo: "Weapon Proficiencies" },
          ]
        : []),
      // Magic Initiate's own picks (integrated mode only): its spell list, then the cantrips and spell of the list
      // chosen. The feat is an ASI/Feat selection, so its pick controls render on the asiFeats step.
      ...(INTEGRATED
        ? [
            {
              name: "Builder Class feat spell picks",
              route: buildRoute(MAGIC_INITIATE_ID, "asiFeats"),
              ready: /Selected Ability Improvements/i,
              scrollTo: "Magic Initiate Spell List (choose 1)",
              expect: { texts: ["Selected Ability Improvements & Feats:", "Magic Initiate", "Magic Initiate Spell List (choose 1)", "Magic Initiate Cantrip (choose 2)", "Magic Initiate Spell (choose 1)"], fitsWidth: true },
            },
            {
              name: "Builder Race spell picks",
              route: buildRoute(HIGH_ELF_ID, "race"),
              ready: /traits:/i,
              scrollTo: "Racial Spells",
              expect: { texts: ["Racial Spells", "High Elf Cantrip (choose 1)"], fitsWidth: true },
            },
            // A background that grants Magic Initiate: its pick controls sit under the feat the background section shows.
            {
              name: "Builder Background feat spell picks",
              route: buildRoute(BACKGROUND_FEAT_ID, "background"),
              ready: /background feat/i,
              scrollTo: "Magic Initiate Spell List (choose 1)",
              expect: { texts: ["Feat Added to Character", "Magic Initiate Spell List (choose 1)", "Magic Initiate Cantrip (choose 2)", "Magic Initiate Spell (choose 1)"], fitsWidth: true },
            },
          ]
        : []),
      // A Variant Human's origin feat: the modal takes Fighting Initiate, and the race card's style choice takes a pick.
      ...(INTEGRATED
        ? [
            {
              shot: true,
              name: "Builder origin feat",
              route: buildRoute(VARIANT_ORIGIN_ID, "race"),
              ready: "Fighting Initiate Style (1/1):",
              open: [
                { tap: { text: "Select Origin Feat", exact: true } },
                { tap: { label: "Feat Fighting Initiate" } },
                { tap: { label: "Fighting Initiate Style Archery" } },
              ],
              scrollTo: "Fighting Initiate Style",
              expect: { texts: ["Variant Human Origin Feat", "Fighting Initiate Style (1/1):", "Archery"], fitsWidth: true },
            },
            // Skilled taken as an origin feat, then as an ASI: each saved card shows the three-skill pick under the feat.
            {
              shot: true,
              name: "Builder origin feat Skilled",
              route: buildRoute(VARIANT_SKILLED_ID, "race"),
              ready: "Picked 0 / 3",
              scrollTo: "Skilled",
              expect: { texts: ["Variant Human Origin Feat", "Skilled", "Picked 0 / 3"], fitsWidth: true },
            },
            {
              shot: true,
              name: "Builder ASI feat Skilled",
              route: buildRoute(ASI_SKILLED_ID, "asiFeats"),
              ready: /Selected Ability Improvements/i,
              scrollTo: "Skilled",
              expect: { texts: ["Selected Ability Improvements & Feats:", "Skilled", "Picked 0 / 3"], fitsWidth: true },
            },
          ]
        : []),
      // The equipment card: one option per slot, the picker of a generic entry, Claim disabled until every slot is picked.
      { shot: true, name: "Builder Class equipment choices", route: buildRoute(FIGHTER_ID, "equipment"), ready: "Starting Equipment & Gold:", scrollTo: "Starting Equipment & Gold:", expect: { texts: ["Chain Mail", "Choice 1 of 4"], disabled: ["Claim Starting Equipment"], fitsWidth: true } },
      { name: "Builder Class equipment picked", route: buildRoute(FIGHTER_PICKED_ID, "equipment"), ready: "Starting Equipment & Gold:", scrollTo: "Starting Equipment & Gold:", expect: { enabled: ["Claim Starting Equipment"], fitsWidth: true } },
      { name: "Builder Class equipment picker open", route: buildRoute(FIGHTER_PICKED_ID, "equipment"), open: [{ tap: { text: "Martial weapon", exact: true } }], ready: "Greatsword", scrollTo: "Martial weapon", expect: { placeholders: ["Search…"] } },
      { name: "Builder Class equipment cleric domain", route: buildRoute(CLERIC_DOMAIN_ID, "equipment"), ready: "Starting Equipment & Gold:", scrollTo: "Starting Equipment & Gold:", expect: { texts: ["Chain Mail", "Included"], absent: ["Warhammer"], fitsWidth: true } },
      // The Creation Flow's Spells step (Edit Build on the finished wizard reaches it as well).
      // The Wizard 3 knows 3 cantrips of 3 due and 5 spellbook spells of 10 due (6, then 2 per level): the spellbook counter is red.
      { shot: true, name: "Builder Spells step", route: buildRoute(WIZARD_ID, "spells"), ready: /add spells/i, expect: { texts: ["Cantrips 3/3", "Spellbook 5/10"], fitsWidth: true } },
      { shot: true, name: "Creation Flow Details step", route: buildRoute(REVIEW_DRAFT_ID, "details"), ready: "Gender", expect: { fitsWidth: true } },
      // The SRD Baseline has one Cleric domain, which the app applies at once, so a Cleric without a domain exists in integrated mode only.
      ...(INTEGRATED
        ? [{ name: "Builder Class equipment cleric", route: buildRoute(CLERIC_ID, "equipment"), ready: "Starting Equipment & Gold:", scrollTo: "Starting Equipment & Gold:", expect: { texts: ["Scale Mail"], absent: ["Warhammer", "Chain Mail"], fitsWidth: true } }]
        : []),
      { name: "Builder Class skill proficiency choices", route: buildRoute(BARD_ID, "classChoices"), ready: "Class & Subclass Choices", scrollTo: "Class & Subclass Choices" },
      // The Skills card above Class & Subclass Choices: each skill pick named by its source, with Expertise on the Blessings picks.
      ...(INTEGRATED
        ? [{ name: "Builder Class skills card cleric", route: buildRoute(KNOWLEDGE_ID, "classChoices"), ready: /starting skills/i, scrollTo: "starting skills", expect: { texts: ["Cleric starting skills", "Blessings of Knowledge", "Rogue multiclass skill", "Expertise"], absent: ["Variant"], fitsWidth: true } }]
        : [{ name: "Builder Class skills card multiclass", route: buildRoute(MULTICLASS_SKILLS_ID, "classChoices"), ready: /starting skills/i, scrollTo: "starting skills", expect: { texts: ["Fighter starting skills", "Rogue multiclass skill"], fitsWidth: true } }]),
      // The Knowledge Cleric's Class & Subclass Choices and Expertise cards, open: the picker of each card is listed.
      ...(INTEGRATED
        ? [{ name: "Builder Class skills card cleric choices", route: buildRoute(KNOWLEDGE_ID, "classChoices"), ready: "Class & Subclass Choices", scrollTo: "Class & Subclass Choices", expect: { texts: ["Class & Subclass Choices", "Blessings of Knowledge: Language", "Expertise", "Rogue Expertise (Level 1)"], fitsWidth: true } }]
        : []),
      // The picks cards collapse and expand: the Skills, Class & Subclass Choices and Expertise cards here, the Race and Background
      // picks cards below, and the Optional & Replacement Class Features card (Ranger, both modes). Collapsed, a card shows its
      // title row and subtitle only, and a reopened card lists its picks again. Each collapsed-state scenario loads its route
      // again (`fresh`), so the cards start open whatever the scenario before it left collapsed.
      ...(INTEGRATED
        ? [
            { name: "Builder Class skills card collapsed", route: buildRoute(KNOWLEDGE_ID, "classChoices"), fresh: true, ready: "Class & Subclass Choices", open: [{ tap: { text: "Skills", exact: true } }, { tap: { text: "Class & Subclass Choices", exact: true } }, { tap: { text: "Expertise", exact: true } }], scrollTo: "Class & Subclass Choices", expect: { texts: ["Skills", "Class & Subclass Choices", "Expertise"], absent: ["Blessings of Knowledge", "Cleric starting skills", "Blessings of Knowledge: Language", "Rogue Expertise (Level 1)"], fitsWidth: true } },
            { name: "Builder Class skills card reopened", route: buildRoute(KNOWLEDGE_ID, "classChoices"), fresh: true, ready: "Class & Subclass Choices", open: [{ tap: { text: "Class & Subclass Choices", exact: true } }, { tap: { text: "Class & Subclass Choices", exact: true } }], scrollTo: "Class & Subclass Choices", expect: { texts: ["Class & Subclass Choices", "Blessings of Knowledge: Language"], fitsWidth: true } },
          ]
        : [{ name: "Builder Class skills card collapsed", route: buildRoute(MULTICLASS_SKILLS_ID, "classChoices"), fresh: true, ready: "Skills", open: [{ tap: { text: "Skills", exact: true } }], scrollTo: "Class & Subclass Choices", expect: { texts: ["Skills"], absent: ["Fighter starting skills"], fitsWidth: true } }]),
      { name: "Builder Class optional features card", route: buildRoute(RANGER_ID, "classChoices"), ready: "Optional & Replacement Class Features:", scrollTo: "Optional & Replacement Class Features:", expect: { texts: ["Optional & Replacement Class Features:", "Deft Explorer", "Favored Foe"], fitsWidth: true } },
      { name: "Builder Class optional features card collapsed", route: buildRoute(RANGER_ID, "classChoices"), fresh: true, ready: "Optional & Replacement Class Features:", open: [{ tap: { text: "Optional & Replacement Class Features:", exact: true } }], scrollTo: "Optional & Replacement Class Features:", expect: { texts: ["Optional & Replacement Class Features:", "Tasha's Cauldron optional features and replacements for your classes."], absent: ["Deft Explorer", "Favored Foe"], fitsWidth: true } },
      // A choice card with a badge: the Fighting Style badge sits in the title row beside the chevron, in both states.
      { name: "Builder Class fighting styles card", route: buildRoute(FIGHTER_ID, "classChoices"), fresh: true, ready: "Fighting Styles", scrollTo: "Fighting Styles", expect: { texts: ["Fighting Styles", "Fighting Style"], fitsWidth: true } },
      { name: "Builder Class fighting styles card collapsed", route: buildRoute(FIGHTER_ID, "classChoices"), fresh: true, ready: "Fighting Styles", open: [{ tap: { text: "Fighting Styles", exact: true } }], scrollTo: "Fighting Styles", expect: { texts: ["Fighting Styles", "Fighting Style"], absent: ["Archery", "Blind Fighting", "Defense"], fitsWidth: true } },
      // The Race card: the Variant Human's language and skill picks, named by what they pick, then collapsed to its title.
      ...(INTEGRATED
        ? [
            { name: "Builder Race skill picks", route: buildRoute(KNOWLEDGE_ID, "race"), ready: /traits:/i, scrollTo: "Languages & Proficiencies", expect: { texts: ["Languages & Proficiencies", "Language", "Skill"], fitsWidth: true } },
            { name: "Builder Race skill picks collapsed", route: buildRoute(KNOWLEDGE_ID, "race"), ready: "Languages & Proficiencies", open: [{ tap: { text: "Languages & Proficiencies", exact: true } }], scrollTo: "Languages & Proficiencies", expect: { absent: ["Granted Languages:", "Language", "Skill"], fitsWidth: true } },
          ]
        : [{ name: "Builder Race skill picks collapsed", route: buildRoute(HALF_ELF_ID, "race"), ready: "Languages & Proficiencies", open: [{ tap: { text: "Languages & Proficiencies", exact: true } }], scrollTo: "Languages & Proficiencies", expect: { absent: ["Granted Languages:"], fitsWidth: true } }]),
      // The picks card's options are listed under its title when open, and the title row alone when collapsed.
      { name: "Builder Background picks card", route: buildRoute(CHARACTER_ID, "background"), ready: /background benefits/i, scrollTo: "Languages", expect: { texts: ["Languages", "Dwarvish"], absentMatching: [/Granted and chosen from race, background/], fitsWidth: true } },
      { name: "Builder Background picks card collapsed", route: buildRoute(CHARACTER_ID, "background"), ready: "Languages", open: [{ tap: { text: "Languages", exact: true } }], scrollTo: "Languages", expect: { texts: ["Languages"], absent: ["Dwarvish"], fitsWidth: true } },
      { shot: true, name: "Stats", route: RENDAR_ROUTE, tabs: ["Stats"], ready: /hit points/i },
      { name: "Stats long header name", route: LONG_NAME_ROUTE, tabs: ["Stats"], ready: /hit points/i, headerName: LONG_NAME },
      // While the form is active the Hit Points card shows normal HP (14 in the seed) read-only, and the Wild Shape card has the temp HP field.
      { shot: true, name: "Stats Wild Shape HP", route: DRUID_ROUTE, tabs: ["Stats"], ready: /wild shape hp/i, expect: { texts: ["HIT POINTS", "WILD SHAPE HP", "14", "Temp HP:", "Apply"], placeholders: ["New Temp"], absent: ["Wild Shape Temp HP:"], fitsWidth: true } },
      { name: "Stats add tool modal", route: RENDAR_ROUTE, tabs: ["Stats"], open: [{ tap: { label: "Add tool proficiency" } }], modal: "Add Tool Proficiency" },
      { name: "Stats add language modal", route: RENDAR_ROUTE, tabs: ["Stats"], open: [{ tap: { label: "Add language" } }], modal: "Add Language" },
      // Concentrating on Hold Person at 15 HP: 12 damage typed into the HP box asks for a Concentration Save, DC 10.
      {
        shot: true,
        name: "Stats concentration save",
        route: `/character/${CONCENTRATING_CAST_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        open: [
          { tap: { label: "Change hit points" } },
          { tap: { label: "Amount", exact: true }, type: "12" },
          // The HP box's own Damage button comes after the Stats card's inline one in the page. The Android
          // dump lists the open sheet alone, so its Damage button is the only match there.
          { tap: { text: "Damage", exact: true, index: 1 }, nativeTap: { text: "Damage", exact: true, index: 0 } },
        ],
        modal: "Concentration Save",
        expect: { texts: ["Concentration Save", "DC 10 Constitution save", "Concentration (Hold Person)", "Roll"], fitsWidth: true },
      },
      // At Exhaustion 3 the prompt's Roll carries the down arrow and reads "Roll, disadvantage"; the card below names the cause.
      {
        shot: true,
        name: "Concentration save exhaustion marker",
        fresh: true,
        route: `/character/${CONCENTRATING_EXHAUSTED_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        open: [
          { tap: { label: "Change hit points" } },
          { tap: { label: "Amount", exact: true }, type: "12" },
          { tap: { text: "Damage", exact: true, index: 1 }, nativeTap: { text: "Damage", exact: true, index: 0 } },
        ],
        modal: "Concentration Save",
        expect: { texts: ["Concentration Save", "DC 10 Constitution save", "Concentration (Hold Person)", "Roll"], labels: ["Roll, disadvantage"], fitsWidth: true },
      },
      {
        name: "Concentration save exhaustion card",
        route: `/character/${CONCENTRATING_EXHAUSTED_CARD_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        open: [
          { tap: { label: "Change hit points" } },
          { tap: { label: "Amount", exact: true }, type: "12" },
          { tap: { text: "Damage", exact: true, index: 1 }, nativeTap: { text: "Damage", exact: true, index: 0 } },
          { tap: { label: "Roll, disadvantage", exact: true } },
        ],
        shot: true,
        // The dice are random, so the card may or may not say "Concentration ends"; the source reads the same either way.
        expect: { textsMatching: [/^Pim · Concentration Save · DC 10 · Exhaustion 3( · Concentration ends)?$/], fitsWidth: true },
      },
      // A Poisoned Character's ability checks, skills and initiative carry a down arrow and "disadvantage" in their labels;
      // its saves carry none.
      {
        shot: true,
        name: "Poisoned roll markers",
        route: `/character/${CONDITIONED_POISONED_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        expect: {
          labels: [
            "Roll Strength check, +3, disadvantage",
            "Roll Dexterity check, +1, disadvantage",
            "Roll Constitution check, +2, disadvantage",
            "Roll Intelligence check, +0, disadvantage",
            "Roll Wisdom check, +0, disadvantage",
            "Roll Charisma check, -1, disadvantage",
            "Roll Initiative, +1, disadvantage",
            "Roll Athletics, +3, disadvantage",
            "Roll Perception, +0, disadvantage",
            "Roll Constitution save, +4",
          ],
          absentLabels: [
            "Roll Strength save, +5, disadvantage",
            "Roll Dexterity save, +1, disadvantage",
            "Roll Constitution save, +4, disadvantage",
            "Roll Intelligence save, +0, disadvantage",
            "Roll Wisdom save, +0, disadvantage",
            "Roll Charisma save, -1, disadvantage",
          ],
          fitsWidth: true,
        },
      },
      // A Poisoned Character's Strength check tap rolls with the disadvantage its Condition Mode gives, and the card names Poisoned.
      {
        shot: true,
        name: "Poisoned check tap shows the cause",
        route: `/character/${CONDITIONED_POISONED_ID}`,
        tabs: ["Stats"],
        // The card's heading only shows after the tap; waiting for the page text would swipe over the card.
        ready: "Pell · Strength check · Poisoned",
        open: [{ tap: { label: "Roll Strength check, +3, disadvantage", exact: true } }],
        expect: { textsMatching: [/Strength check · Poisoned/], fitsWidth: true },
      },
      // A Restrained Character's Dexterity save carries the down arrow and "disadvantage"; its Strength save carries none.
      {
        shot: true,
        name: "Restrained save marker",
        route: `/character/${RESTRAINED_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        expect: {
          labels: ["Roll Dexterity save, +1, disadvantage", "Roll Strength save, +5"],
          absentLabels: ["Roll Strength save, +5, disadvantage", "Roll Strength save, +5, advantage"],
          fitsWidth: true,
        },
      },
      // The Initiative box opens its breakdown (integrated mode only, where the Rogue's and the Wizard's Initiative Bonuses exist).
      ...(INTEGRATED
        ? [
            {
              name: "Stats initiative breakdown modal",
              route: INITIATIVE_ROUTE,
              tabs: ["Stats"],
              // Taps the box's label text: the box's centre is now the initiative roll badge, whose own
              // tap rolls instead of opening this modal.
              open: [{ tap: { text: "INITIATIVE", exact: true } }],
              modal: "Initiative",
              expect: { texts: ["Dexterity", "+2", "Rakish Audacity", "+3", "Tactical Wit", "+3", "Total", "+8"], fitsWidth: true },
            },
          ]
        : []),
      { shot: true, name: "Spells", route: WIZARD_ROUTE, tabs: ["Spells"], ready: /add spells/i },
      // The prepared card's always-prepared count sits on its own line, beside the badge that reads only the prepared count.
      {
        shot: true,
        name: "Spells cleric always prepared",
        route: `/character/${CLERIC_DOMAIN_ID}`,
        tabs: ["Spells"],
        ready: /PREPARED SPELLS/,
        scrollTo: "PREPARED SPELLS",
        expect: { texts: ["Spells prepared for the day", "+ 2 always prepared"], fitsWidth: true },
      },
      { shot: true, name: "Spells add spells picker", route: WIZARD_ROUTE, tabs: ["Spells"], open: [{ tap: { text: "Add Spells", exact: true } }], modal: "Add Spells (Wizard)" },
      // A prepared spell with two slot levels to spend: Cast opens the sheet, which states the save and lists both levels.
      {
        shot: true,
        name: "Spells cast sheet",
        route: `/character/${CAST_WIZARD_ID}`,
        tabs: ["Spells"],
        ready: /add spells/i,
        open: [{ tap: { label: "Cast Burning Hands", exact: true } }],
        modal: "Cast Burning Hands",
        expect: { texts: ["DC 13 DEX save", "1st level", "2nd level", "Cast"], fitsWidth: true },
      },
      // Every slot spent: the Cast on a prepared 1st level spell is greyed out with its reason beside it.
      {
        shot: true,
        name: "Spells cast blocked",
        route: `/character/${CAST_EMPTY_ID}`,
        tabs: ["Spells"],
        ready: /add spells/i,
        expect: { texts: ["No 1st-level or higher slots"], fitsWidth: true },
      },
      // Toll the Dead rolls one of two alternatives, so Cast always opens the sheet, even for a cantrip; the sheet lists
      // both and the Rolls line names both dice. Integrated only: the SRD Baseline has no Toll the Dead.
      ...(INTEGRATED
        ? [
            {
              shot: true,
              name: "Spells cast choice",
              route: `/character/${CAST_TOLL_ID}`,
              tabs: ["Spells"],
              ready: /add spells/i,
              open: [{ tap: { label: "Cast Toll the Dead", exact: true } }],
              modal: "Cast Toll the Dead",
              expect: { texts: ["Target at full HP", "Target missing HP", "1d8 or 1d12 necrotic", "Cast"], fitsWidth: true },
            },
          ]
        : []),
      // A Prone caster's Cast on Fire Bolt rolls the spell attack with disadvantage: the card's source names Prone.
      {
        shot: true,
        name: "Spells cast Prone attack card",
        route: `/character/${CONDITIONED_CASTER_ID}`,
        tabs: ["Spells"],
        ready: /add spells/i,
        open: [{ tap: { label: "Cast Fire Bolt", exact: true } }],
        expect: { texts: ["Fenn · Fire Bolt attack · Prone"], fitsWidth: true },
      },
      // A Stunned caster's Spells tab: the cantrip and the prepared spell both read Cast blocked with the condition's name.
      { shot: true, name: "Stunned cast blocked spells", route: `/character/${STUNNED_CASTER_ID}`, tabs: ["Spells"], ready: /add spells/i, expect: { texts: ["Fire Bolt", "Stunned"], fitsWidth: true } },
      // Concentrating on Hold Person: Cast on it again offers one slot, so it casts at once and asks before replacing.
      {
        shot: true,
        name: "Spells concentration replace",
        route: `/character/${CONCENTRATING_CAST_ID}`,
        tabs: ["Spells"],
        ready: /add spells/i,
        open: [{ tap: { label: "Cast Hold Person", exact: true } }],
        modal: "Stop concentrating on Hold Person?",
        expect: { texts: ["Stop concentrating on Hold Person?", "Cancel", "Cast"], fitsWidth: true },
      },
      // A character with no spellcasting at all: the empty state is its label only, no class list, no rule restatement.
      { name: "Spells no spellcasting empty", route: `/character/${FIGHTER_ID}`, tabs: ["Spells"], ready: "No Spellcasting Features", expect: { texts: ["No Spellcasting Features"], absentMatching: [/Add levels in a spellcasting class/, /does not currently have/], fitsWidth: true } },
      // A level 11 Warlock's unchosen Mystic Arcanum tier row narrates nothing.
      { name: "Spells mystic arcanum empty tier", route: `/character/${ARCANUM_ID}`, tabs: ["Spells"], ready: /MYSTIC ARCANUM/, scrollTo: "MYSTIC ARCANUM", expect: { absentMatching: [/No spell selected/], fitsWidth: true } },
      // The Sorcery Points card at a Sorcerer level of 3 or more: its title block and three buttons share one row.
      {
        name: "Spells sorcery card",
        route: SORCERER_ROUTE,
        tabs: ["Spells"],
        ready: /add spells/i,
        scrollTo: "SORCERY POINTS",
        expect: { texts: ["SORCERY POINTS", "Metamagic (1/2)", "Careful Spell"], fitsWidth: true },
      },
      // A Sorcerer 2 has sorcery points but no Metamagic: the card shows the points and no Metamagic button.
      {
        shot: true,
        name: "Spells sorcery points level 2",
        route: `/character/${SORCERER_TWO_ID}`,
        tabs: ["Spells"],
        ready: /add spells/i,
        scrollTo: "SORCERY POINTS",
        expect: { texts: ["SORCERY POINTS", "2 / 2 Available (Long Rest reset)"], absentMatching: [/Metamagic \(/], fitsWidth: true },
      },
      // With the Wizard page open, a Warlock's chosen Mystic Arcanum shows the Warlock's DC and attack bonus.
      {
        shot: true,
        name: "Spells mystic arcanum on another class page",
        route: `/character/${ARCANUM_OTHER_ID}`,
        tabs: ["Spells"],
        ready: /MYSTIC ARCANUM/,
        open: [{ tap: { text: "Wizard (" } }],
        scrollTo: "MYSTIC ARCANUM",
        expect: { texts: ["MYSTIC ARCANUM", "Circle of Death", "1 action • 150 feet • DC 16 • +8 Atk"], fitsWidth: true },
      },
      // The arcanum card's Cast on a Warlock's own page, and the at-will Mage Armor row Cast beside it.
      {
        shot: true,
        name: "Spells arcanum cast",
        route: `/character/${ARCANUM_CAST_ID}`,
        tabs: ["Spells"],
        ready: /MYSTIC ARCANUM/,
        scrollTo: "MYSTIC ARCANUM",
        expect: { texts: ["MYSTIC ARCANUM", "Sunbeam", "Mage Armor", "Cast"], fitsWidth: true },
      },
      // An Innate Magic cantrip and a spell with a use: each has Cast, and the used counter reads Used.
      {
        shot: true,
        name: "Spells innate cast",
        route: GRANTED_ROUTE,
        tabs: ["Spells"],
        ready: /Innate racial magic from your ancestry/,
        scrollTo: INTEGRATED ? "GITHYANKI" : "TIEFLING",
        expect: { texts: INTEGRATED ? ["GITHYANKI", "Cast"] : ["TIEFLING", "Thaumaturgy", "Cast"], fitsWidth: true },
      },
      // A level 5 Artificer's slots come from its own table: four first-level and two second-level, and no third-level row.
      ...(INTEGRATED
        ? [
            {
              name: "Spells artificer slots",
              route: ARTIFICER_ROUTE,
              tabs: ["Spells"],
              ready: /add spells/i,
              scrollTo: "SPELL SLOTS",
              expect: { texts: ["SPELL SLOTS", "1st Level", "2nd Level"], absent: ["3rd Level"], fitsWidth: true },
            },
          ]
        : []),
      // One card per granting source (ADR 0017): the race card in both catalogs, and in integrated mode the Magic Initiate card,
      // the Strixhaven Initiate card with long spell names and a chosen ability, the race card's chosen ability, and the needs-review card.
      {
        name: "Spells granted cards",
        route: GRANTED_ROUTE,
        tabs: ["Spells"],
        ready: /Innate racial magic from your ancestry/,
        scrollTo: "STRIXHAVEN INITIATE",
        expect: {
          texts: INTEGRATED
            ? [
                "GITHYANKI",
                "MAGIC INITIATE (WIZARD)",
                "STRIXHAVEN INITIATE (SILVERQUILL)",
                "FEY TOUCHED",
                "Protection from Evil and Good",
                "Tenser's Floating Disk",
                "Needs review: the ability increase is not recorded",
                "Needs review: pick 1 more spell",
              ]
            : ["TIEFLING", "Thaumaturgy", "Hellish Rebuke", "Darkness"],
          fitsWidth: true,
        },
      },
      // The race card is titled with the subrace and its race, in both catalogs.
      {
        name: "Spells race card title",
        route: HIGH_ELF_ROUTE,
        tabs: ["Spells"],
        ready: /Innate racial magic from your ancestry/,
        scrollTo: "HIGH ELF",
        expect: { texts: ["HIGH ELF"], fitsWidth: true },
      },
      // A feat's prepared spells in the Wizard's class list: the lock icon, and the feat's name as the badge (integrated mode only).
      ...(INTEGRATED
        ? [
            {
              name: "Spells prepared grant class list",
              route: PREPARED_ROUTE,
              tabs: ["Spells"],
              ready: /add spells/i,
              scrollTo: "Misty Step",
              expect: { texts: ["Shield", "Detect Magic", "Misty Step", PREPARED_FEAT], absent: ["Needs review"], fitsWidth: true },
            },
            // A Fighter with no spellcasting class: the feat's plain prepared spells on one locked card, with no stats row.
            {
              name: "Spells locked prepared card",
              route: PREPARED_FIGHTER_ROUTE,
              tabs: ["Spells"],
              ready: /No Class Spellcasting/,
              scrollTo: PREPARED_FEAT.toUpperCase(),
              expect: {
                texts: [PREPARED_FEAT.toUpperCase(), "Shield", "Detect Magic", "Misty Step", "No Class Spellcasting"],
                absent: ["Needs review", "SAVE DC", "ATTACK BONUS"],
                absentMatching: [/does not currently have levels in any spellcasting classes/],
                fitsWidth: true,
              },
            },
            // A prepared group that names its own ability: an Innate Magic card with the picked ability's stats, its at-will spell and
            // its daily spell (the long name wraps in the card).
            {
              name: "Spells prepared grant card",
              route: PREPARED_ROUTE,
              tabs: ["Spells"],
              ready: /add spells/i,
              scrollTo: PREPARED_CARD_FEAT.toUpperCase(),
              expect: {
                texts: [PREPARED_CARD_FEAT.toUpperCase(), "INT (DC 11 / +3)", "SAVE DC", "ATTACK BONUS", "Thunderwave", "Tenser's Floating Disk (self only)"],
                absent: ["Needs review"],
                fitsWidth: true,
              },
            },
            // A feat that names no ability: its card has the cantrip and the daily spell, and no ability, save DC or attack row. The
            // class header of the Wizard shows those labels too, so the row is checked inside the card alone.
            {
              name: "Spells card without ability",
              route: PREPARED_ROUTE,
              tabs: ["Spells"],
              ready: /add spells/i,
              scrollTo: PREPARED_PLAIN_CARD_FEAT.toUpperCase(),
              expect: {
                texts: [PREPARED_PLAIN_CARD_FEAT.toUpperCase(), "Mage Hand", "Fog Cloud"],
                absent: ["Needs review"],
                cardWithout: { title: PREPARED_PLAIN_CARD_FEAT.toUpperCase(), spell: "Fog Cloud", rows: ["ABILITY", "SAVE DC", "ATTACK BONUS", "(DC"] },
                fitsWidth: true,
              },
            },
          ]
        : []),
      // The Shield row shows the equipped circle in the Equipped list.
      { shot: true, name: "Inventory", route: WIZARD_ROUTE, tabs: ["Inventory"], ready: /total wealth/i, expect: { labels: ["Equipped: Shield"], absentLabels: ["Equip Shield"] } },
      { name: "Inventory item picker modal", route: WIZARD_ROUTE, tabs: ["Inventory"], open: [{ tap: { text: "Add from Compendium", exact: true } }], modal: "Add Item from Compendium" },
      { shot: true, name: "Features", route: RENDAR_ROUTE, tabs: ["Features"], ready: /resource trackers/i },
      { shot: true, name: "Journal", route: RENDAR_ROUTE, tabs: ["Journal"], ready: /character name/i },
      { shot: true, name: "Actions", route: RENDAR_ROUTE, tabs: ["Actions"], ready: /attack action/i },
      { name: "Review notices collapsed", route: NOTICES_ROUTE, tabs: ["Stats"], ready: "4 to review", expect: { texts: ["4 to review"], absent: [REVIEW_NOTICES[0]], fitsWidth: true } },
      { name: "Review notices expanded", route: NOTICES_ROUTE, tabs: ["Journal"], open: [{ tap: { text: "4 to review", exact: true } }], ready: "Dismiss all", scrollTo: "Dismiss all", expect: { texts: [...REVIEW_NOTICES, "Dismiss all"], fitsWidth: true } },
      { name: "Review notices two collapsed", route: NOTICES_FEW_ROUTE, tabs: ["Stats"], ready: "2 to review", expect: { texts: ["2 to review"], absent: [NOTICES_FEW[0]], fitsWidth: true } },
      { name: "Review notices dismiss rows apart", route: NOTICES_FEW_ROUTE, tabs: ["Stats"], open: [{ tap: { text: "2 to review", exact: true } }], ready: "Dismiss all", expect: { texts: [...NOTICES_FEW, "Dismiss all"], dismissGapMin: 8, fitsWidth: true } },
      { name: "Review notices many expanded", route: NOTICES_MANY_ROUTE, tabs: ["Journal"], open: [{ tap: { text: "10 to review", exact: true } }], ready: "Dismiss all", expect: { texts: ["10 to review", "Dismiss all"], tabContentBelowNotices: { count: "10 to review", minHeight: 120 }, fitsWidth: true } },
      { name: "Review notices none", route: RENDAR_ROUTE, tabs: ["Stats"], ready: /hit points/i, expect: { absentMatching: [/ to review$/], fitsWidth: true } },
      { name: "Stats battle master superiority dice", route: BATTLE_MASTER_ROUTE, tabs: ["Stats"], ready: /hit points/i, scrollTo: "Superiority Dice: 4d8 + 2d6", expect: { texts: ["Superiority Dice: 4d8 + 2d6"], fitsWidth: true } },
      { name: "Features battle master superiority counters", route: BATTLE_MASTER_ROUTE, tabs: ["Features"], ready: /resource trackers/i, scrollTo: "Superiority Dice [d6]", expect: { texts: ["Superiority Dice [d8]", "Superiority Dice [d6]"], fitsWidth: true } },
      { name: "Actions battle master maneuver dice", route: BATTLE_MASTER_ROUTE, tabs: ["Actions"], ready: /battle master maneuvers/i, scrollTo: "BATTLE MASTER MANEUVERS", expect: { texts: ["Die: d8 / d6", "+d8 / d6"], fitsWidth: true } },
      // Invisible gives the to-hit badges an up arrow; Invisible with Poisoned cancels to none.
      { shot: true, name: "Invisible roll marker", route: `/character/${CONDITIONED_INVISIBLE_ID}`, tabs: ["Actions"], ready: "EQUIPPED WEAPON ATTACKS", scrollTo: "EQUIPPED WEAPON ATTACKS", expect: { labels: ["Roll Longsword attack, +5, advantage"], fitsWidth: true } },
      { shot: true, name: "Invisible and Poisoned roll markers", route: `/character/${CONDITIONED_BOTH_ID}`, tabs: ["Actions"], ready: "EQUIPPED WEAPON ATTACKS", scrollTo: "EQUIPPED WEAPON ATTACKS", expect: { labels: ["Roll Longsword attack, +5"], absentLabels: ["Roll Longsword attack, +5, advantage", "Roll Longsword attack, +5, disadvantage"], fitsWidth: true } },
      // Stunned makes the Strength and Dexterity saves fail: their badges read "Fails" and name the condition; the
      // Constitution save rolls as usual.
      {
        shot: true,
        name: "Stunned fails saves",
        route: `/character/${CONDITIONED_STUNNED_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        expect: {
          labels: ["Strength save fails, Stunned", "Dexterity save fails, Stunned", "Roll Constitution save, +4"],
          absentLabels: ["Roll Strength save, +5", "Roll Dexterity save, +1"],
          texts: ["Fails"],
          fitsWidth: true,
        },
      },
      // A tap on the Dexterity save logs "Dexterity save · Stunned" as a failure on the result card, with no dice.
      {
        shot: true,
        name: "Stunned fails tap shows the card",
        route: `/character/${CONDITIONED_STUNNED_ID}`,
        tabs: ["Stats"],
        // The card's heading only shows after the tap; waiting for the page text would swipe over the card.
        ready: "Quill · Dexterity save · Stunned",
        open: [{ tap: { label: "Dexterity save fails, Stunned" } }],
        expect: {
          labels: ["Quill · Dexterity save · Stunned, Fails"],
          texts: ["Fails"],
          fitsWidth: true,
        },
      },
      // Cast on the Actions tab: a cantrip row shows its dice beside a Cast, and a spent slot level blocks the Cast with its reason.
      { shot: true, name: "Spell attack cast row", route: `/character/${ACTIONS_CAST_ID}`, tabs: ["Actions"], ready: /attack action/i, scrollTo: "SPELL ATTACKS & COMBAT CANTRIPS", expect: { texts: ["1d10 fire", "Cast"], fitsWidth: true } },
      { shot: true, name: "Spell attack cast sheet", route: `/character/${CAST_WIZARD_ID}`, tabs: ["Actions"], ready: /attack action/i, open: [{ tap: { label: "Cast Burning Hands", exact: true } }], modal: "Cast Burning Hands", expect: { texts: ["DC 13 DEX save", "1st level", "2nd level", "Cast"], fitsWidth: true } },
      { shot: true, name: "Spell attack cast blocked", route: `/character/${CAST_EMPTY_ID}`, tabs: ["Actions"], ready: /attack action/i, scrollTo: "SPELL ATTACKS & COMBAT CANTRIPS", expect: { texts: ["No 1st-level or higher slots"], fitsWidth: true } },
      // A Stunned caster's Fire Bolt row: Cast reads blocked with the condition's name, and the attack's dice still show.
      { shot: true, name: "Stunned cast blocked action row", route: `/character/${STUNNED_CASTER_ID}`, tabs: ["Actions"], ready: /attack action/i, scrollTo: "SPELL ATTACKS & COMBAT CANTRIPS", expect: { texts: ["1d10 fire", "Stunned"], fitsWidth: true } },
      { shot: true, name: "Rest modal", route: RENDAR_ROUTE, tabs: ["Stats"], open: [{ tap: { pattern: "^Take Rest" } }], modal: "Rest & Recovery" },
      { name: "Conditions modal", route: RENDAR_ROUTE, tabs: ["Stats"], open: [{ tap: { pattern: "^Conditions \\(" } }], modal: "Toggle Conditions" },
      // Exhaustion stepper: + twice reads level 2 on the row. The row's level is read from its accessibility label, so a
      // press that does nothing fails the check.
      {
        shot: true,
        name: "Exhaustion stepper picker",
        route: `/character/${EXHAUSTION_PICKER_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        open: [
          { tap: { pattern: "^Conditions \\(" } },
          { tap: { label: "Raise exhaustion", exact: true } },
          { tap: { label: "Raise exhaustion", exact: true } },
        ],
        modal: "Toggle Conditions",
        // The Exhaustion row sits below the first rows of the list, so the shot scrolls to its description.
        scrollTo: "Some special abilities",
        expect: { labels: ["Exhaustion level 2", "Lower exhaustion", "Raise exhaustion"], fitsWidth: true },
      },
      {
        shot: true,
        name: "Exhaustion stepper lower",
        route: `/character/${EXHAUSTION_LOWER_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        // Two presses down from level 2 reach 0, where the − is disabled and the Exhaustion entry is gone.
        open: [
          { tap: { pattern: "^Conditions \\(" } },
          { tap: { label: "Raise exhaustion", exact: true } },
          { tap: { label: "Raise exhaustion", exact: true } },
          { tap: { label: "Lower exhaustion", exact: true } },
          { tap: { label: "Lower exhaustion", exact: true } },
        ],
        modal: "Toggle Conditions",
        expect: { labels: ["Exhaustion level 0", "Raise exhaustion", "Lower exhaustion"], absentLabels: ["Exhaustion level 2", "Exhaustion level 1"], fitsWidth: true },
      },
      // A saved plain "Exhaustion" reads as level 1 on the badge; the badge's × is labelled with that level.
      {
        shot: true,
        name: "Exhaustion badge",
        route: `/character/${EXHAUSTION_BADGE_ID}`,
        tabs: ["Stats"],
        ready: "Active Conditions:",
        expect: { texts: ["Exhaustion 1"], labels: ["Remove Exhaustion 1"], fitsWidth: true },
      },
      {
        shot: true,
        name: "Exhaustion badge removed",
        route: `/character/${EXHAUSTION_REMOVE_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        open: [{ tap: { label: "Remove Exhaustion 2", exact: true } }],
        expect: { absent: ["Active Conditions:"], fitsWidth: true },
      },
      // Exhaustion 4 halves the maximum on the HP card: "/ 6" for a maximum of 12.
      {
        shot: true,
        name: "Exhaustion halves max HP",
        route: `/character/${EXHAUSTION_HALVED_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        expect: { texts: ["/ 6", "Exhaustion 4"], absent: ["/ 12"], fitsWidth: true },
      },
      // A Long Rest at Exhaustion 4 lowers the level to 3 before it heals, so the maximum it restores is the full 31.
      {
        shot: true,
        name: "Exhaustion long rest preview",
        route: `/character/${EXHAUSTION_REST_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        open: [
          { tap: { pattern: "^Take Rest" } },
          { tap: { text: "Long Rest (8 Hours)", exact: true } },
        ],
        modal: "Rest & Recovery",
        expect: { textsMatching: [/HP to Maximum \(31 HP\)/], absentMatching: [/\(15 HP\)/], fitsWidth: true },
      },
      {
        shot: true,
        name: "Grappled speed detail",
        route: `/character/${GRAPPLED_SPEED_ID}`,
        tabs: ["Stats"],
        ready: /hit points/i,
        open: [{ tap: { text: "SPEED", exact: true } }],
        modal: "Movement Speeds",
        expect: { textsMatching: [/Walking Speed: 0 ft/, /• Grappled/], absentMatching: [/Walking Speed: 30 ft/], fitsWidth: true },
      },
      // A Grappled swimmer keeps its swim speed on the sheet at 0 ft: the badge and the detail's section both show it.
      ...(INTEGRATED
        ? [
            {
              shot: true,
              name: "Grappled swim badge",
              route: `/character/${GRAPPLED_SWIMMER_ID}`,
              tabs: ["Stats"],
              ready: /hit points/i,
              expect: { texts: ["🏊 0 ft"], fitsWidth: true },
            },
            {
              shot: true,
              name: "Grappled swim speed detail",
              route: `/character/${GRAPPLED_SWIMMER_ID}`,
              tabs: ["Stats"],
              ready: /hit points/i,
              open: [{ tap: { text: "SPEED", exact: true } }],
              modal: "Movement Speeds",
              expect: { textsMatching: [/Swimming Speed: 0 ft/, /• Grappled/], fitsWidth: true },
            },
          ]
        : []),
      { shot: true, name: "Home", route: "/", ready: /5e Character Builder/ },
      // "New character" creates a draft on the Class step and opens the Creation Flow at /build/<id> directly.
      { name: "New character draft", route: "/", open: [{ tap: { name: "home-header-add" } }], ready: "Choose Your Class:", expect: { texts: ["Choose Your Class:"], placeholders: ["Search classes…"], fitsWidth: true } },
      // A seeded draft shows in the list naming its step, opens into the flow on that step, and its sheet route redirects to the flow.
      { name: "Draft listed with step", route: "/", fresh: true, ready: /5e Character Builder/, expect: { texts: ["Draft · Background"], fitsWidth: true } },
      { name: "Draft opens in flow", route: "/", open: [{ tap: { text: "Draft · Background", exact: true } }], ready: "Create Custom", expect: { texts: ["Background"], absent: ["Builder", "Stats", "Actions", "Inventory", "Features", "Journal", "Spells"], fitsWidth: true } },
      { name: "Draft sheet redirects to flow", route: `/character/${DRAFT_ID}`, ready: "Create Custom", expect: { texts: ["Background"], absent: ["Builder", "Stats", "Actions", "Inventory", "Features", "Journal", "Spells"], fitsWidth: true } },
      // Confirming Review finishes the character: the sheet opens on Wren holding Level up and Edit Build.
      // On phones the header's Sheet menu is opened here so both runners see the two rows: the web check's
      // expect (which also sees the name under the open menu), and natively nativeTexts — the dump of an open
      // dialog shows only the dialog's window, so the sheet's name is not in it. At 768px and up the sheet has
      // no menu button (absentLabels "Sheet menu"): the left rail holds Level up and Edit Build as buttons
      // (railLabels), asserted with no modal.
      {
        name: "Review finishes character", shot: true,
        route: REVIEW_DRAFT_ROUTE,
        open: [{ tap: { text: "Create character", exact: true } }, { tap: { label: "Sheet menu" } }],
        modal: "Character",
        nativeTexts: ["Level up", "Edit Build"],
        expect: { texts: ["Level up", "Edit Build", "Wren"], absent: ["Builder"], fitsWidth: true },
        wide: {
          minWidth: BREAKPOINTS.tablet,
          open: [{ tap: { text: "Create character", exact: true } }],
          modal: null,
          ready: "Wren",
          expect: {
            texts: ["Level up", "Edit Build", "Wren"],
            railLabels: ["Level up", "Edit Build"],
            absentLabels: ["Sheet menu"],
            absent: ["Builder"],
            fitsWidth: true,
          },
        },
      },
      // Edit Build on a finished character: choosing the Background step opens the flow there with every step reachable.
      {
        name: "Builder Edit Build background step",
        route: `/build/${EDIT_BUILD_ID}?step=background`,
        ready: /background benefits/i,
        expect: {
          texts: ["Class", "Subclass", "Race", "Background", "Abilities", "Class Choices", "Equipment", "Details", "Review"],
          absentLabels: ["Locked"],
          enabled: ["Back to sheet"],
          fitsWidth: true,
        },
      },
      // The Level-Up Flow (/levelup/<id>, opened by the header's Level up): the Class step lists the held
      // class first with only its level change ("3 → 4"), the other classes with "1", and a class whose
      // multiclass requirement is missed disabled with only the missing score ("Int 13"). These scenarios
      // run before the Edit Build one below, which lowers this character's level.
      {
        name: "Level-Up Flow class step", shot: true,
        route: `/levelup/${EDIT_BUILD_ID}`,
        ready: /Fighter/,
        expect: {
          texts: ["Fighter", "3 → 4", "Barbarian", "Rogue", "Cleric", "Monk", "1", "Int 13", "Cha 13"],
          labels: ["Level up Fighter", "Level up Wizard"],
          fitsWidth: true,
        },
      },
      // Picking the held class plans the level: the step list gains the steps that level brings.
      {
        name: "Level-Up Flow planned steps",
        route: `/levelup/${EDIT_BUILD_ID}`,
        open: [{ tap: { label: "Level up Fighter" } }],
        ready: "Hit Points",
        expect: { texts: ["Class", "Hit Points", "ASI/Feat", "Review", "Fighter", "3 → 4"], fitsWidth: true },
      },
      // The Class Choices step of a level 6 → 7 Battle Master shows its maneuver choice in the Battle Master Maneuvers card.
      {
        name: "Level-Up Flow class choices maneuvers", shot: true,
        route: `/levelup/${LEVEL_UP_BATTLE_MASTER_ID}`,
        open: [{ tap: { label: "Level up Fighter" } }, { tap: { text: "Class Choices", exact: true } }],
        ready: "Battle Master Maneuvers",
        expect: { texts: ["Battle Master Maneuvers", "Additional Maneuvers (7th Level)"], fitsWidth: true },
      },
      // The Class Choices step of a level 5 → 6 Rogue offers the Expertise milestone the new level opens: its two picks
      // come from the skills the held level 1 picks do not claim. Integrated only.
      ...(INTEGRATED
        ? [
            {
              name: "Level-Up Flow expertise", shot: true,
              route: `/levelup/${LEVEL_UP_ROGUE_ID}`,
              open: [{ tap: { label: "Level up Rogue" } }, { tap: { text: "Class Choices", exact: true } }],
              ready: "Rogue Expertise (Level 6)",
              expect: { texts: ["Expertise", "Rogue Expertise (Level 6)", "Perception", "Deception"], fitsWidth: true },
            },
          ]
        : []),
      // Picking Battle Master in a Fighter 2 → 3 plan's Subclass step adds the Class Choices step: its maneuver card
      // and Student of War's tool pick follow the picked subclass. Integrated only.
      ...(INTEGRATED
        ? [
            {
              name: "Level-Up Flow subclass picks class choices", shot: true,
              route: `/levelup/${LEVEL_UP_FIGHTER_TWO_ID}`,
              open: [
                { tap: { label: "Level up Fighter" } },
                { tap: { text: "Subclass", exact: true } },
                { tap: { text: "Battle Master", exact: true } },
                { tap: { text: "Class Choices", exact: true } },
              ],
              ready: "Battle Master Maneuvers",
              expect: { texts: ["Battle Master Maneuvers", "Combat Superiority (3rd Level)"], fitsWidth: true },
            },
            // Picking Eldritch Knight adds the Spells step, which offers the spells the subclass learns from. Integrated only.
            {
              name: "Level-Up Flow subclass picks spells", shot: true,
              route: `/levelup/${LEVEL_UP_FIGHTER_TWO_ID}`, fresh: true,
              open: [
                { tap: { label: "Level up Fighter" } },
                { tap: { text: "Subclass", exact: true } },
                { tap: { text: "Eldritch Knight", exact: true } },
                { tap: { text: "Spells", exact: true } },
              ],
              ready: "Magic Missile",
              expect: { texts: ["Magic Missile", "Mage Hand", "Cantrips 0/2", "Spells 0/3"], fitsWidth: true },
            },
          ]
        : []),
      // The Level-Up Flow's identity line — phone bottom bar below 768px, wide footer from 768px up — opens
      // the same "Character" modal as the Creation Flow's; from 1024px up the panel is the side column, on
      // screen with no tap and no modal. So the default 768px width exercises the Level-Up Flow's wide
      // footer and its identity modal.
      {
        name: "Level-Up Flow identity panel",
        route: `/levelup/${EDIT_BUILD_ID}`,
        open: [{ tap: { pattern: "^Fighter 3 · Human · Acolyte$" } }],
        modal: "Character",
        expect: { texts: ["9 (-1)", "Haldane", "Battle Master"], absent: ["9 (+-1)"], fitsWidth: true },
        wide: {
          minWidth: BREAKPOINTS.desktop,
          open: [],
          modal: null,
          ready: "9 (-1)",
          expect: { texts: ["9 (-1)", "Haldane", "Battle Master"], absent: ["9 (+-1)"], fitsWidth: true },
        },
      },
      // Edit Build's Class step offers only lowering: lowering the Fighter releases the level-3 maneuvers and
      // flags their steps with the warning; no raise control is offered.
      {
        name: "Builder Edit Build class change flags steps",
        route: `/build/${EDIT_BUILD_ID}?step=class`,
        open: [{ tap: { label: "Lower Fighter level" } }],
        ready: /total level/i,
        expect: { labels: ["Needs attention"], absentLabels: ["Raise Fighter level"], texts: ["Back to sheet"], fitsWidth: true },
      },
      // The integration card, scrolled into view: its Skip beasts checkbox and caption show in both catalog modes.
      {
        name: "Settings",
        route: "/options",
        ready: /settings & compendium/i,
        scrollTo: "Skip beasts",
        // The seeded catalog holds beasts (and the SRD Baseline never offers the download), so no download button.
        expect: { texts: ["Skip beasts", "Speeds up integration. Worth enabling if you don't plan to play a Druid. Wild Shape keeps the SRD beasts."], absent: ["Download beasts"], fitsWidth: true },
        shot: true,
      },
      // The Export & import card: with data (the default seed), with no characters or folders (Export disabled),
      // and with an import backup (Undo import shown). The two seed variants are read by SEED_VARIANTS.
      { name: "Export and import section", route: "/options", ready: /settings & compendium/i, scrollTo: "APP DETAILS", expect: { texts: ["EXPORT & IMPORT", "Export", "Import"], absent: ["Undo import"], enabled: ["Export", "Import"], fitsWidth: true }, shot: true },
      { name: "Export and import section empty library", route: "/options", seed: "empty", ready: /settings & compendium/i, scrollTo: "APP DETAILS", expect: { texts: ["EXPORT & IMPORT", "Import"], disabled: ["Export"], enabled: ["Import"], absent: ["Undo import"], fitsWidth: true }, shot: true },
      { name: "Export and import section with backup", route: "/options", seed: "backup", ready: /settings & compendium/i, scrollTo: "APP DETAILS", expect: { texts: ["EXPORT & IMPORT", "Undo import"], enabled: ["Export", "Import", "Undo import"], fitsWidth: true }, shot: true },
      // The floating dice button (label "Dice tray") is on every screen at every width: Home, Options, the
      // character sheet, and the Creation Flow in its draft, Edit Build and Level-Up modes.
      { name: "Dice button on the character list", route: "/", ready: /5e Character Builder/, expect: { labels: ["Dice tray"], fitsWidth: true } },
      { name: "Dice button on Options", route: "/options", ready: /settings & compendium/i, expect: { labels: ["Dice tray"], fitsWidth: true } },
      { name: "Dice button on sheet", route: RENDAR_ROUTE, tabs: ["Stats"], ready: /hit points/i, expect: { labels: ["Dice tray"], fitsWidth: true } },
      { name: "Dice button in Creation Flow", route: `/build/${DRAFT_ID}?step=background`, ready: "Create Custom", expect: { labels: ["Dice tray"], fitsWidth: true } },
      { name: "Dice button in Edit Build", route: `/build/${EDIT_BUILD_ID}?step=background`, ready: /background benefits/i, expect: { labels: ["Dice tray"], fitsWidth: true } },
      { name: "Dice button in Level-Up Flow", route: `/levelup/${EDIT_BUILD_ID}`, ready: /Fighter/, expect: { labels: ["Dice tray"], fitsWidth: true } },
  ];
  // A named step has no text, pattern or label a runner can tap, so the scenario carrying one can only be
  // played by the web runner: flag it web-only.
  return screens.map((screen) => (screen.open?.some((step) => step.tap.name !== undefined) ? { ...screen, webOnly: true } : screen));
}
