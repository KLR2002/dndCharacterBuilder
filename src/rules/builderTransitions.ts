import type { ActiveBooks } from "../constants/books.ts";
import type {
  AbilityKey,
  AsiSelection,
  Character,
  CharacterClass,
  InventoryItem,
  SkillChoiceEntry,
} from "../types/character.ts";
import type { BackgroundData } from "../types/dnd5e.ts";
import { reconcile, teardownSubclass } from "./characterReconciler.ts";
import { applyAsiSelection, subclassLevel } from "./leveling.ts";
import { dropRolledHitPoints, maxHp } from "./hp.ts";
import { fullHealAtLevelUp, followRaisedMaxHp } from "./hitPoints.ts";
import { currentCompendium, type Compendium } from "../services/compendium.ts";
import { normalizeSkillName } from "./skills.ts";
import { moveLegacySkillPicks } from "./proficiencyPicks.ts";
import { CUSTOM_BACKGROUND_SKILLS_ID, CUSTOM_BACKGROUND_TOOLS_OR_LANGUAGES_ID, isCustomBackground } from "./customBackground.ts";
import { findHeldRecord } from "./raceLookup.ts";
import { sizeOptionsOf } from "./sizeChoice.ts";
import { abilityTargetBlocked, increaseOffersOf, increasePoolOf, originAbilityState, type RacialPick } from "./originCustomization.ts";
import { ABILITY_NAMES } from "./abilities.ts";
import { releaseExpandedOnlySpells } from "./backgroundSpells.ts";
import { releaseRaceOriginFeat } from "./feats.ts";
import { rollAbilityScores, type RandomSource } from "./dice.ts";
import { isGrantSpellChoiceId, releaseSupersededRacePicks } from "./choices/featSpells.ts";
import { withNotices } from "./needsReview.ts";
import {
  BACKGROUND_FEAT_SOURCE,
  STANDARD_ARRAY,
  MULTICLASS_PREREQUISITES,
  UNSET_ABILITY_SCORE,
  unsetAbilityScores,
} from "../constants/rules.ts";
import { allCatalogClasses, findClassData, type CharacterCatalogs } from "./catalogs.ts";
import { isSwapId, languageSwapStateOf, multiclassGrantsOf, proficiencySwapStateOf } from "./proficiencySheet.ts";
import { clearProficiencyPick, recordProficiencyPick } from "./proficiencyPools.ts";
import { resolveStartingEquipment, type StartingEquipmentKit } from "./startingEquipment.ts";

export function setStandardArrayPick(
  character: Character,
  ability: AbilityKey,
  value: number | null
): Character {
  if (
    value !== null &&
    (!STANDARD_ARRAY.includes(value) ||
      Object.entries(character.standardArrayPicks ?? {}).some(
        ([key, pick]) => key !== ability && pick === value
      ))
  ) {
    return character;
  }
  const picks = { ...character.standardArrayPicks };
  if (value === null) delete picks[ability];
  else picks[ability] = value;
  return {
    ...character,
    standardArrayPicks: picks,
    baseAbilityScores: { ...character.baseAbilityScores, [ability]: value ?? UNSET_ABILITY_SCORE },
  };
}

/** Rolls the six Rolled Abilities results, replacing any earlier roll, and clears every placement. */
export function rollRolledAbilities(character: Character, random: RandomSource): Character {
  return {
    ...character,
    rolledAbilities: rollAbilityScores(random),
    rolledAbilityPicks: {},
    baseAbilityScores: unsetAbilityScores(),
  };
}

/**
 * Places the rolled result `index` on `ability`, or removes the placement with null. A result already
 * placed on another ability, or an index outside the current roll, leaves the character unchanged.
 */
export function setRolledAbilityPick(
  character: Character,
  ability: AbilityKey,
  index: number | null
): Character {
  const results = character.rolledAbilities ?? [];
  if (
    index !== null &&
    (!Number.isInteger(index) || index < 0 || index >= results.length ||
      Object.entries(character.rolledAbilityPicks ?? {}).some(
        ([key, pick]) => key !== ability && pick === index
      ))
  ) {
    return character;
  }
  const picks = { ...character.rolledAbilityPicks };
  if (index === null) delete picks[ability];
  else picks[ability] = index;
  return {
    ...character,
    rolledAbilityPicks: picks,
    baseAbilityScores: {
      ...character.baseAbilityScores,
      [ability]: index === null ? UNSET_ABILITY_SCORE : results[index].total,
    },
  };
}

/** Clears every Rolled Abilities placement, leaving the rolled results themselves in place. */
export function clearRolledAbilityPicks(character: Character): Character {
  return {
    ...character,
    rolledAbilityPicks: {},
    baseAbilityScores: unsetAbilityScores(),
  };
}

/** The most picks the Flexible Increases take: three +1s, or a +2 and a +1. */
const FLEXIBLE_PICK_LIMIT = 3;

export function setChoiceRacialBonus(
  character: Character,
  picks: RacialPick[]
): Character {
  const fixed: Record<string, number> = { ...(character.racialAbilityBonuses ?? {}) };
  for (const oldPick of character.racialChoiceBonus ?? []) {
    if (fixed[oldPick.key] !== undefined) {
      fixed[oldPick.key] -= oldPick.amount;
      if (fixed[oldPick.key] <= 0) {
        delete fixed[oldPick.key];
      }
    }
  }

  const updatedBonuses: Record<string, number> = { ...fixed };
  for (const pick of picks) {
    updatedBonuses[pick.key] = (updatedBonuses[pick.key] || 0) + pick.amount;
  }

  return {
    ...character,
    racialChoiceBonus: [...picks],
    racialAbilityBonuses: updatedBonuses,
  };
}

/**
 * Places a pick of an Increase Choice (`choiceId`) or of the Flexible Increases (no `choiceId`), or removes the pick already on
 * that score. A new pick over the choice's count, or on a score its offer does not include, leaves the character unchanged.
 */
export function toggleRacialPick(
  character: Character,
  pick: { choiceId?: string; key: AbilityKey; amount: number },
  catalogs: CharacterCatalogs,
): Character {
  const picks = character.racialChoiceBonus ?? [];
  const sameSource = (entry: RacialPick) => entry.choiceId === pick.choiceId;
  const held = picks.find((entry) => entry.key === pick.key && sameSource(entry));
  if (held) return setChoiceRacialBonus(character, picks.filter((entry) => entry !== held));

  const offers = increaseOffersOf(character, catalogs);
  if (pick.choiceId === undefined) {
    const flexiblePicks = picks.filter(sameSource).length;
    const pool = increasePoolOf(character, catalogs, undefined, pick.amount);
    if (!offers.flexible || flexiblePicks >= FLEXIBLE_PICK_LIMIT || !pool.includes(pick.key)) return character;
    return setChoiceRacialBonus(character, [...picks, { key: pick.key, amount: pick.amount }]);
  }

  const offer = offers.choices.find((choice) => choice.id === pick.choiceId);
  if (!offer || offer.picked.length >= offer.count || !offer.pool.includes(pick.key)) return character;
  return setChoiceRacialBonus(character, [...picks, { key: pick.key, amount: offer.amount, choiceId: offer.id }]);
}

/**
 * Moves one Origin Customization ability increase to another ability. Moving it back to the race's own ability stores
 * nothing. A move while the rule is unavailable, to an unknown increase, or to a blocked ability leaves the character unchanged.
 */
export function setOriginAbilitySwap(
  character: Character,
  slotId: string,
  ability: AbilityKey,
  catalogs: CharacterCatalogs,
): Character {
  const { slots, available } = originAbilityState(character, catalogs);
  const slot = slots.find((candidate) => candidate.id === slotId);
  if (!available || !slot || abilityTargetBlocked(character, slots, slot, ability)) return character;
  const swaps = { ...character.originAbilitySwaps };
  if (ability === slot.defaultAbility) delete swaps[slotId];
  else swaps[slotId] = ability;
  return reconcile({ ...character, originAbilitySwaps: swaps }, catalogs.compendium ?? currentCompendium(), {
    activeBooks: catalogs.activeBooks,
  });
}

/**
 * Records the player's choice for one fixed language of the held race or subrace. The original, or the replacement already
 * picked, returns the swap to its default, which is never stored. A replacement outside the swap's pool, or any swap while the
 * rule is unavailable, leaves the character unchanged.
 */
export function setLanguageSwap(character: Character, swapId: string, language: string, catalogs: CharacterCatalogs): Character {
  const { available, slots } = languageSwapStateOf(character, catalogs);
  const slot = slots.find((candidate) => candidate.id === swapId);
  if (!available || !slot) return character;
  const wanted = language.trim().toLowerCase();
  let next: Character;
  if (wanted === slot.original.toLowerCase()) {
    next = clearProficiencyPick(character, swapId);
  } else {
    const option = slot.pool.find((name) => name.toLowerCase() === wanted);
    if (!option) return character;
    next = recordProficiencyPick(character, { id: swapId, choose: 1 }, option);
  }
  return reconcile(next, catalogs.compendium ?? currentCompendium(), { activeBooks: catalogs.activeBooks });
}

/**
 * Records the player's choice for one swappable skill, tool, weapon or armor proficiency of the held race or subrace. The
 * original, or the replacement already picked, returns the swap to its default, which is never stored. A name outside the
 * swap's pool, or any swap while the rule is unavailable, leaves the character unchanged.
 */
export function setProficiencySwap(character: Character, swapId: string, name: string, catalogs: CharacterCatalogs): Character {
  const { available, slots } = proficiencySwapStateOf(character, catalogs);
  const slot = slots.find((candidate) => candidate.id === swapId);
  if (!available || !slot) return character;
  const wanted = name.trim().toLowerCase();
  let next: Character;
  if (wanted === slot.original.toLowerCase() || wanted === slot.replacement?.name.toLowerCase()) {
    next = clearProficiencyPick(character, swapId);
  } else {
    const option = slot.pool.find((entry) => entry.name.toLowerCase() === wanted);
    if (!option) return character;
    next = recordProficiencyPick(character, { id: swapId, choose: 1 }, option.name);
  }
  return reconcile(next, catalogs.compendium ?? currentCompendium(), { activeBooks: catalogs.activeBooks });
}

/** Returns every swap on the Origin Customization card (ability, language and proficiency) to its default, then reconciles. */
export function resetOriginSwaps(character: Character, catalogs: CharacterCatalogs): Character {
  const kept = Object.fromEntries(Object.entries(character.proficiencyPicks ?? {}).filter(([id]) => !isSwapId(id)));
  const next: Character = { ...character, proficiencyPicks: Object.keys(kept).length > 0 ? kept : undefined };
  delete next.originAbilitySwaps;
  return reconcile(next, catalogs.compendium ?? currentCompendium(), { activeBooks: catalogs.activeBooks });
}

/**
 * Records the player's Size Choice. A size the held race or lineage does not list, or any size of a race listing one size,
 * leaves the character unchanged.
 */
export function setSizeChoice(
  character: Character,
  size: string,
  catalogs: CharacterCatalogs,
): Character {
  if (!sizeOptionsOf(character, catalogs).includes(size)) return character;
  return { ...character, sizeChoice: size };
}

function getPrereqForClass(className: string) {
  const match = Object.keys(MULTICLASS_PREREQUISITES).find(
    (k) => k.toLowerCase() === className.toLowerCase()
  );
  return match ? MULTICLASS_PREREQUISITES[match] : undefined;
}

function checkClassPrereq(
  className: string,
  scores: Record<AbilityKey, number>
): { met: boolean; reason?: string } {
  const req = getPrereqForClass(className);
  if (!req) return { met: true };

  if ("or" in req) {
    const met = req.or.some((r) => (scores[r.ability] ?? 0) >= r.minScore);
    if (!met) {
      const needed = req.or.map((r) => `${ABILITY_NAMES[r.ability]} ${r.minScore}`).join(" or ");
      return { met: false, reason: `${className} requires ${needed}` };
    }
    return { met: true };
  }

  const missing = req.filter((r) => (scores[r.ability] ?? 0) < r.minScore);
  if (missing.length > 0) {
    const needed = req.map((r) => `${ABILITY_NAMES[r.ability]} ${r.minScore}`).join(" and ");
    return { met: false, reason: `${className} requires ${needed}` };
  }

  return { met: true };
}

const SHORT_ABILITY_NAMES: Record<AbilityKey, string> = {
  str: "Str",
  dex: "Dex",
  con: "Con",
  int: "Int",
  wis: "Wis",
  cha: "Cha",
};

/** The unmet prerequisites of `className` as short scores ("Int 13"), when the class cannot be entered. */
function unmetPrereqShort(className: string, scores: Record<AbilityKey, number>): string | undefined {
  const req = getPrereqForClass(className);
  if (!req) return undefined;
  if ("or" in req) {
    if (req.or.every((r) => (scores[r.ability] ?? 0) < r.minScore)) {
      return req.or.map((r) => `${SHORT_ABILITY_NAMES[r.ability]} ${r.minScore}`).join(" or ");
    }
    return undefined;
  }
  const missing = req.filter((r) => (scores[r.ability] ?? 0) < r.minScore);
  if (missing.length === 0) return undefined;
  return missing.map((r) => `${SHORT_ABILITY_NAMES[r.ability]} ${r.minScore}`).join(" and ");
}

/**
 * The unmet multiclass requirement of entering `targetClassName` as a short score list ("Int 13"), or
 * undefined when the Character meets it (a class it already holds always qualifies). Mirrors the two
 * checks `validateMulticlass` makes: leaving the held classes, then entering the target.
 */
export function missingMulticlassRequirement(
  character: Character,
  targetClassName: string,
  scores: Record<AbilityKey, number>
): string | undefined {
  if (character.classes.some((c) => c.className.toLowerCase() === targetClassName.toLowerCase())) return undefined;
  for (const existing of character.classes) {
    const unmet = unmetPrereqShort(existing.className, scores);
    if (unmet) return unmet;
  }
  return unmetPrereqShort(targetClassName, scores);
}

export function validateMulticlass(
  character: Character,
  targetClassName: string,
  effectiveScores: Record<AbilityKey, number>
): { ok: boolean; reason?: string } {
  // If character already has this class, leveling up within it is not multiclassing into it
  if (character.classes.some((c) => c.className.toLowerCase() === targetClassName.toLowerCase())) {
    return { ok: true };
  }

  // 1. Check prerequisites for all current/existing classes (multiclassing OUT)
  for (const existing of character.classes) {
    const res = checkClassPrereq(existing.className, effectiveScores);
    if (!res.met) {
      return { ok: false, reason: res.reason };
    }
  }

  // 2. Check prerequisite for target class (multiclassing IN)
  const targetRes = checkClassPrereq(targetClassName, effectiveScores);
  if (!targetRes.met) {
    return { ok: false, reason: targetRes.reason };
  }

  return { ok: true };
}

/**
 * Adds a class entry for `className` from `source`, or one level to the class the character already holds.
 * A later class records the multiclass armor, weapon and tool grants of the Catalog class it names. Its skill
 * choice is a Proficiency Choice on the sheet, read from the same record. `catalogs` defaults to the
 * process-wide Compendium.
 */
export function addMulticlassLevel(
  character: Character,
  className: string,
  source: string,
  catalogs?: CharacterCatalogs
): Character {
  const existingIdx = character.classes.findIndex(
    (c) => c.className.toLowerCase() === className.toLowerCase()
  );

  if (existingIdx !== -1) {
    const updatedClasses = character.classes.map((c, idx) =>
      idx === existingIdx ? { ...c, level: c.level + 1 } : c
    );
    return {
      ...character,
      classes: updatedClasses,
    };
  }

  // New class entry
  const newClass: CharacterClass = { className, source, level: 1 };
  const updatedClasses = [...character.classes, newClass];

  const grants = multiclassGrantsOf({ className, source }, allCatalogClasses(catalogs));
  const updatedMulticlassProfs = character.multiclassProficiencies
    ? [...character.multiclassProficiencies]
    : [];

  if (grants && character.classes.length > 0) {
    updatedMulticlassProfs.push({
      className,
      ...(grants.armor.length > 0 ? { armor: grants.armor } : {}),
      ...(grants.weapons.length > 0 ? { weapons: grants.weapons } : {}),
      ...(grants.tools.length > 0 ? { tools: grants.tools } : {}),
    });
  }

  return {
    ...character,
    classes: updatedClasses,
    ...(updatedMulticlassProfs.length > 0 ? { multiclassProficiencies: updatedMulticlassProfs } : {}),
  };
}

/**
 * Confirms a level-up: adds one level to the class, then, when full heal on level-up is on,
 * sets current HP to the levelled character's max and clears death saves. Temp HP and hit dice
 * are not changed. The max is read after the level is added, so a new class's hit die counts.
 */
export function confirmLevelUp(
  character: Character,
  className: string,
  source: string,
  fullHealOnLevelUp: boolean
): Character {
  const levelled = addMulticlassLevel(character, className, source);
  if (!fullHealOnLevelUp) return levelled;
  const healed = fullHealAtLevelUp(
    { currentHp: levelled.currentHp, tempHp: levelled.tempHp },
    maxHp(levelled)
  );
  return { ...levelled, ...healed };
}

/**
 * Applies an ability score improvement or feat pick. With full heal on level-up on, a max raised by
 * the pick (Constitution, Tough) lifts current HP with it, but only when the character was at full HP
 * before the pick. Death saves, temp HP and hit dice are left as they were.
 */
export function applyAsiWithHitPoints(
  character: Character,
  selection: AsiSelection,
  fullHealOnLevelUp: boolean,
  compendium: Compendium = currentCompendium(),
  activeBooks: ActiveBooks
): Character {
  const picked = applyAsiSelection(character, selection, compendium, activeBooks);
  if (!fullHealOnLevelUp) return picked;
  const followed = followRaisedMaxHp(
    { currentHp: picked.currentHp, tempHp: picked.tempHp },
    maxHp(character),
    maxHp(picked)
  );
  return { ...picked, ...followed };
}

/** Drops every recorded Rule Choice, used when the ancestry itself changes. */
export function clearRuleChoices(character: Character): Character {
  return character.ruleChoices?.length ? { ...character, ruleChoices: [] } : character;
}

/**
 * Drops the race skill picks of the held race, the legacy race skill choices and the skill names they hold, and notices each
 * released skill with the race it came from. Call it once the race is leaving or changing; a pick a later choice holds was
 * moved by moveLegacySkillPicks first.
 */
export function releaseRaceSkillPicks(character: Character): Character {
  const oldRacePicks = new Set(
    (character.skillChoices || []).filter((sc) => sc.origin === "race").flatMap((sc) => sc.picked.map(normalizeSkillName))
  );
  const heldRace = character.race?.name;
  const notices = heldRace
    ? (character.chosenSkills || [])
        .filter((s) => oldRacePicks.has(normalizeSkillName(s)))
        .map((s) => `${s} removed from ${heldRace}: ancestry no longer grants it`)
    : [];
  return withNotices(
    {
      ...character,
      skillChoices: (character.skillChoices || []).filter((sc) => sc.origin !== "race"),
      chosenSkills: (character.chosenSkills || []).filter((s) => !oldRacePicks.has(normalizeSkillName(s))),
    },
    notices
  );
}

/**
 * Settles a change of the race or lineage held: releases the race picks `before` held that `after` no longer grants, each with
 * a notice that names the race as `before` held it, then reconciles, and releases the spells only the old expanded lists gave
 * (ADR 0017).
 */
export function settleAncestryChange(
  before: Character,
  after: Character,
  compendium: Compendium,
  activeBooks: ActiveBooks
): Character {
  const reconciled = reconcile(releaseSupersededRacePicks(before, after), compendium, { activeBooks });
  return releaseExpandedOnlySpells(before, reconciled, compendium, activeBooks);
}

/**
 * Changes the character's race: drops the race, its ability bonuses, and its race-origin Rule
 * Choices and skill picks, then reconciles. Class-origin choices are kept.
 */
export function changeRace(
  character: Character,
  compendium: Compendium = currentCompendium(),
  activeBooks: ActiveBooks
): Character {
  // Leaving the race releases the origin feat it gave first, so the pick and counter it granted are not read back below.
  const leaving = releaseRaceOriginFeat(character, null, compendium, activeBooks);
  // Skill picks saved in the old bucket move into their choices while the race is still held. A pick no choice
  // takes is the race's legacy entry, and it goes with the race.
  const skilled = releaseRaceSkillPicks(moveLegacySkillPicks(leaving, compendium, activeBooks));
  // The race's spell picks stay until releaseSupersededRacePicks names and drops them, as the ancestry transition does.
  const cleared: Character = {
    ...skilled,
    race: null,
    racialAbilityBonuses: {},
    racialChoiceBonus: [],
    ruleChoices: (leaving.ruleChoices || []).filter((rc) => rc.origin !== "race" || isGrantSpellChoiceId(rc.id)),
  };
  return settleAncestryChange(leaving, cleared, compendium, activeBooks);
}

/** The lineage a character takes in place of its race: none, the Custom Lineage, or a named lineage. */
export type LineageChoice = { kind: "none" } | { kind: "custom" } | { kind: "lineage"; name: string };

/**
 * Replaces the character's lineage with the one chosen, or with none, and reconciles in the same step. The race picks of the
 * old lineage are released with a notice, and so are the spells only its expanded list gave (ADR 0017). Leaving Custom Lineage
 * clears the custom race as changeRace does, so the character picks a race again and nothing of the custom race stays granted.
 * Choosing Custom Lineage from a catalog race clears that race the same way, then holds the custom race.
 */
export function changeLineage(
  character: Character,
  lineage: LineageChoice,
  compendium: Compendium = currentCompendium(),
  activeBooks: ActiveBooks
): Character {
  const leavesRace =
    lineage.kind === "custom"
      ? character.race != null && !character.customLineage
      : character.customLineage;
  const base = leavesRace ? changeRace(character, compendium, activeBooks) : character;
  const changed: Character =
    lineage.kind === "custom"
      ? { ...base, customLineage: true, lineageReplacement: null, race: { name: "Custom Lineage", source: "TCE" } }
      : {
          ...base,
          customLineage: false,
          lineageReplacement: lineage.kind === "lineage" ? lineage.name : null,
        };
  return settleAncestryChange(base, changed, compendium, activeBooks);
}

/**
 * Sets a class's subclass. Tears down the previous subclass's dependents, unlearns the spells the
 * caller has confirmed as orphaned (matched by name), then reconciles.
 */
export function changeSubclass(
  character: Character,
  className: string,
  newSubclassName: string,
  subclassSource: string,
  unlearnOrphaned: string[] = [],
  compendium: Compendium = currentCompendium(),
  activeBooks: ActiveBooks
): Character {
  const existing = character.classes.find((c) => c.className === className);
  const oldSubclass = existing?.subclassName || existing?.subclass;

  let updated = character;
  if (oldSubclass && oldSubclass !== newSubclassName) {
    updated = teardownSubclass(updated, className, oldSubclass, compendium, activeBooks);
  }

  if (unlearnOrphaned.length > 0) {
    const unlearnSet = new Set(unlearnOrphaned.map((s) => s.toLowerCase()));
    updated = {
      ...updated,
      knownSpells: (updated.knownSpells || []).filter((k) => !unlearnSet.has(k.name.toLowerCase())),
    };
  }

  const updatedClasses = updated.classes.map((c) =>
    c.className === className
      ? { ...c, subclassName: newSubclassName, subclassSource, subclass: newSubclassName }
      : c
  );

  return reconcile({ ...updated, classes: updatedClasses }, compendium, { activeBooks });
}

/**
 * In SRD mode each class has exactly one subclass, so there is nothing to choose: once a class
 * reaches its subclass level without one, that subclass is applied through `changeSubclass`. Classes
 * with several subclasses are left alone, and an integrated compendium is never changed.
 */
export function applySoleSubclasses(
  character: Character,
  compendium: Compendium = currentCompendium(),
  activeBooks: ActiveBooks
): Character {
  if (compendium.integrated) return character;

  let updated = character;
  for (const entry of character.classes) {
    if (entry.subclassName || entry.subclass || entry.level < subclassLevel(entry.className)) continue;
    const subclasses = findClassData(compendium.for().classes(), entry)?.subclasses ?? [];
    if (subclasses.length !== 1) continue;
    const [sole] = subclasses;
    updated = changeSubclass(updated, entry.className, sole.name, sole.source, [], compendium, activeBooks);
  }
  return updated;
}

/**
 * Removes one level of a class. Removing a class's last level drops the class and every skill
 * pick it granted. Removing a higher level keeps the class and drops the subclass when the new
 * level falls below its requirement. Either way the old subclass's dependents are torn down,
 * then the character is reconciled.
 */
export function removeClassLevel(
  character: Character,
  className: string,
  compendium: Compendium = currentCompendium(),
  activeBooks: ActiveBooks
): Character {
  const existing = character.classes.find((c) => c.className === className);
  if (!existing) return character;

  const oldSubclass = existing.subclassName || existing.subclass;
  // The removed level's rolled Hit Points record goes with it.
  let updated = dropRolledHitPoints(character, existing.className, existing.level);
  let updatedClasses: CharacterClass[];

  if (existing.level <= 1) {
    updated = teardownSubclass(updated, className, oldSubclass || "", compendium, activeBooks);
    updatedClasses = updated.classes.filter((c) => c.className !== className);

    // The removed class's saved skill entries go with it, including the names it could not place: left in place, the
    // next first class's starting skill choice would take them.
    const classSourceKey = `Class: ${className}`;
    const isClassChoice = (sc: SkillChoiceEntry) =>
      sc.id === classSourceKey ||
      sc.id.startsWith(`class__${className}__`) ||
      sc.id.startsWith(`multiclass_skill_${className.toLowerCase()}`);
    const removedPicks = new Set(
      (updated.skillChoices || []).filter(isClassChoice).flatMap((sc) => sc.picked.map(normalizeSkillName))
    );
    updated = {
      ...updated,
      skillChoices: (updated.skillChoices || []).filter((sc) => !isClassChoice(sc)),
      chosenSkills: (updated.chosenSkills || []).filter((s) => !removedPicks.has(normalizeSkillName(s))),
    };
  } else {
    const newLevel = existing.level - 1;
    const losesSubclass = newLevel < subclassLevel(className) && Boolean(oldSubclass);
    if (losesSubclass && oldSubclass) {
      updated = teardownSubclass(updated, className, oldSubclass, compendium, activeBooks);
    }
    updatedClasses = updated.classes.map((c) =>
      c.className === className
        ? {
            ...c,
            level: newLevel,
            ...(losesSubclass
              ? { subclassName: undefined, subclass: undefined, subclassSource: undefined }
              : {}),
          }
        : c
    );
  }

  // The spells only a held expanded list gave a class that no longer casts are released first, with a
  // notice (ADR 0017); the reconcile that ends the transition then releases any spell left above the
  // class's new maximum spell level.
  const stepped: Character = { ...updated, classes: updatedClasses };
  const expandedReleased = releaseExpandedOnlySpells(character, stepped, compendium, activeBooks);
  return reconcile(expandedReleased, compendium, { activeBooks });
}

export const STARTING_GOLD_BY_CLASS: Record<string, number> = {
  Barbarian: 50,
  Bard: 125,
  Cleric: 125,
  Druid: 50,
  Fighter: 125,
  Monk: 12,
  Paladin: 125,
  Ranger: 125,
  Rogue: 100,
  Sorcerer: 75,
  Warlock: 100,
  Wizard: 100,
  Artificer: 125,
};

/** The starting gold a claim grants when the player gives no amount: the first class's default, or 100 for no known class. */
function startingGoldOf(character: Character): number {
  const primary = character.classes[0]?.className;
  const match = primary
    ? Object.keys(STARTING_GOLD_BY_CLASS).find((k) => k.toLowerCase() === primary.toLowerCase())
    : undefined;
  return match ? STARTING_GOLD_BY_CLASS[match] : 100;
}

/** Gives each item an id not used by `existing` or an earlier item here, appending _2, _3, ... on a clash. */
function withUniqueIds(items: InventoryItem[], existing: InventoryItem[]): InventoryItem[] {
  const taken = new Set(existing.map((item) => item.id));
  return items.map((item) => {
    let id = item.id;
    for (let n = 2; taken.has(id); n++) id = `${item.id}_${n}`;
    taken.add(id);
    return { ...item, id };
  });
}

/** Options a starting-grant claim takes. `equipmentItems` replaces the kit the picks resolve to; the claim does not check it. */
export interface StartingGrantOptions {
  goldAmount?: number;
  equipmentItems?: InventoryItem[];
  catalogs: CharacterCatalogs;
}

/** The equipment a claim grants: the items the caller gives, or else the kit the picks resolve to. */
function equipmentKitFor(character: Character, options: StartingGrantOptions): StartingEquipmentKit {
  const resolved = resolveStartingEquipment(character, options.catalogs);
  return options.equipmentItems ? { ...resolved, complete: true, items: options.equipmentItems } : resolved;
}

/**
 * True when every item of the kit is already in the inventory as granted, and no other start_ item is left over.
 * A claim of an unchanged kit then changes nothing.
 */
function kitInstalled(items: InventoryItem[], kit: InventoryItem[]): boolean {
  const installed = (granted: InventoryItem) =>
    items.some((i) => i.id === granted.id && i.name === granted.name && i.quantity === granted.quantity);
  return kit.every(installed) && items.every((i) => !i.id.startsWith("start_") || kit.some((k) => k.id === i.id));
}

/**
 * Releases a starting-grant claim: the `start_` items leave the inventory, the granted gold leaves the pouch
 * (a gold claim with no recorded amount, from an older save, had the default amount granted), and the claim
 * markers reset to the unequipped option, so the Equipment step has to be finished again. Unchanged when no
 * claim was made.
 */
export function releaseStartingGrantClaim(character: Character): Character {
  if (!character.startingGrantsApplied && character.startingEquipmentPicks === undefined) return character;
  const items = (character.items ?? []).filter((item) => !item.id.startsWith("start_"));
  const grantedGold =
    character.startingGrantedGold ??
    (character.startingGrantsApplied && character.startingOption === "gold" ? startingGoldOf(character) : 0);
  const pouch = { ...(character.pouch ?? { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }) };
  if (grantedGold > 0) pouch.gp = Math.max(0, (pouch.gp ?? 0) - grantedGold);
  return {
    ...character,
    items,
    pouch,
    startingOption: "equipment",
    startingGrantsApplied: false,
    startingGrantedGold: undefined,
  };
}

/**
 * Claims starting gold or equipment, replacing an earlier claim of the same kind. Equipment is the kit the picks
 * resolve to; incomplete picks grant nothing and the character is returned unchanged.
 */
export function applyStartingGrants(
  character: Character,
  mode: "gold" | "equipment",
  options: StartingGrantOptions
): Character {
  const kit = mode === "equipment" ? equipmentKitFor(character, options) : undefined;
  if (kit && !kit.complete) return character;
  if (
    character.startingGrantsApplied &&
    character.startingOption === mode &&
    (!kit || kitInstalled(character.items ?? [], kit.items))
  ) {
    return character;
  }

  const base = releaseStartingGrantClaim(character);
  const gold = options.goldAmount ?? startingGoldOf(character);

  if (mode === "gold") {
    return {
      ...base,
      startingOption: "gold",
      startingGrantsApplied: true,
      startingGrantedGold: gold,
      pouch: {
        ...base.pouch,
        gp: (base.pouch.gp ?? 0) + gold,
      },
    };
  }

  // mode === "equipment"
  return {
    ...base,
    startingOption: "equipment",
    startingGrantsApplied: true,
    startingGrantedGold: undefined,
    items: [...base.items, ...(kit?.items ?? [])],
  };
}

/**
 * Claims starting gold or equipment again on top of what the character already has. Earlier grants
 * are kept: nothing is removed. Gold accumulates in `startingGrantedGold`, so a later switch to
 * equipment through `applyStartingGrants` removes all of it. Equipment ids are made unique, and
 * incomplete picks grant nothing.
 * Touches only items, the pouch and the starting-grant markers, so it does not call `reconcile`.
 */
export function reclaimStartingGrants(
  character: Character,
  mode: "gold" | "equipment",
  options: StartingGrantOptions
): Character {
  if (mode === "gold") {
    const gold = options.goldAmount ?? startingGoldOf(character);
    const pouch = character.pouch ?? { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
    return {
      ...character,
      startingOption: "gold",
      startingGrantsApplied: true,
      startingGrantedGold: (character.startingGrantedGold ?? 0) + gold,
      pouch: { ...pouch, gp: (pouch.gp ?? 0) + gold },
    };
  }

  const kit = equipmentKitFor(character, options);
  if (!kit.complete) return character;
  const newItems = withUniqueIds(kit.items, character.items ?? []);
  return {
    ...character,
    startingOption: "equipment",
    startingGrantsApplied: true,
    items: [...(character.items ?? []), ...newItems],
  };
}

/** The picks and the optional borrowed feature a custom background is made with. */
export interface CustomBackgroundDetails {
  /** Tool or language picks, in any combination. Saved under the custom background's tool-or-language choice. */
  toolsOrLanguages?: string[];
  /** A feature of another background, granted by the custom background. */
  feature?: { name: string; description: string };
}

/**
 * Makes the character's background a custom one, named by the player, with its two skill picks. The picks are
 * the custom background's skill Proficiency Choice, and the tool-or-language picks are its second. A borrowed
 * feature is stored on the background. A skill the old custom background picked from the old skill
 * bucket is dropped with it, unless a class choice still holds it.
 */
export function setCustomBackground(
  character: Character,
  name: string,
  skills: string[],
  details: CustomBackgroundDetails = {},
  compendium: Compendium = currentCompendium(),
  activeBooks: ActiveBooks
): Character {
  const legacyBackground = (character.skillChoices ?? []).filter((sc) => sc.origin === "background");
  const droppedSkills = new Set(legacyBackground.flatMap((sc) => sc.picked.map((s) => normalizeSkillName(s).toLowerCase())));
  const classPicked = new Set(
    (character.skillChoices ?? [])
      .filter((sc) => sc.origin === "class")
      .flatMap((sc) => sc.picked.map((s) => normalizeSkillName(s).toLowerCase()))
  );
  const proficiencyPicks: Record<string, string[]> = { ...(character.proficiencyPicks ?? {}) };
  storePicks(proficiencyPicks, CUSTOM_BACKGROUND_SKILLS_ID, skills);
  storePicks(proficiencyPicks, CUSTOM_BACKGROUND_TOOLS_OR_LANGUAGES_ID, details.toolsOrLanguages ?? []);
  const feature = details.feature;

  return reconcile(
    {
      ...character,
      background: {
        name,
        source: "Custom",
        ...(feature ? { customFeatureName: feature.name, customFeatureDesc: feature.description } : {}),
      },
      chosenSkills: (character.chosenSkills ?? []).filter((s) => {
        const key = normalizeSkillName(s).toLowerCase();
        return !droppedSkills.has(key) || classPicked.has(key);
      }),
      skillChoices: (character.skillChoices ?? []).filter((sc) => sc.origin !== "background"),
      proficiencyPicks: Object.keys(proficiencyPicks).length > 0 ? proficiencyPicks : undefined,
    },
    compendium,
    { activeBooks }
  );
}

/** Saves a custom background's picks under its choice id, or drops the entry when none are made. */
function storePicks(picks: Record<string, string[]>, id: string, values: string[]): void {
  if (values.length > 0) picks[id] = [...values];
  else delete picks[id];
}

/**
 * Clears the character's background and the grants that came from it: the background's skill
 * proficiencies (kept when another source also grants the skill), its language and tool picks,
 * any origin feat it granted, and the known spells that only its expanded spell list gave. Ends in
 * the Character Reconciler, which prunes the choices that depended on a removed feat. Records a
 * review notice for each background grant removed.
 */
export function clearBackground(character: Character, catalogs: CharacterCatalogs): Character {
  const compendium = catalogs.compendium ?? currentCompendium();
  // Skill picks saved in the old bucket move into their choices while the background is still held.
  const current = moveLegacySkillPicks(character, compendium, catalogs.activeBooks);
  const bg = current.background;
  const bgName = bg?.name ?? "previous";
  // Unscoped by books, so a background whose book is switched off still gives the skills it granted.
  const bgData = bg && !isCustomBackground(bg) ? findHeldRecord(compendium.for().backgrounds(), bg, catalogs.activeBooks) : undefined;

  const normalize = (s: string) => s.trim().toLowerCase();
  const bgSkillChoice = current.skillChoices?.find((sc) => sc.origin === "background");
  const bgSkills = new Set(
    [...(bgData?.skillProficiencies ?? []), ...(bgSkillChoice?.picked ?? [])].map(normalize)
  );
  const otherSkillSources = new Set(
    (current.skillChoices ?? [])
      .filter((sc) => sc.origin !== "background")
      .flatMap((sc) => sc.picked)
      .map(normalize)
  );
  const removedSkills = current.chosenSkills.filter(
    (s) => bgSkills.has(normalize(s)) && !otherSkillSources.has(normalize(s))
  );
  const chosenSkills = current.chosenSkills.filter((s) => !removedSkills.includes(s));

  const grantedFeats = (character.originFeats ?? []).filter((f) => f.featSource === BACKGROUND_FEAT_SOURCE);
  const keptFeats = (character.originFeats ?? []).filter((f) => f.featSource !== BACKGROUND_FEAT_SOURCE);

  const hadLanguagesOrTools =
    (character.chosenLanguages?.background ?? []).length > 0 ||
    (character.chosenTools?.background ?? []).length > 0;

  const notices = [
    ...grantedFeats.map((f) => `${f.featName} removed: granted by the ${bgName} background`),
    ...(removedSkills.length > 0 || hadLanguagesOrTools
      ? [`${bgName} background removed: granted skills, languages and tools cleared`]
      : []),
  ];

  const cleared: Character = {
    ...current,
    background: null,
    chosenSkills,
    skillChoices: (current.skillChoices ?? []).filter((sc) => sc.origin !== "background"),
    chosenLanguages: { ...character.chosenLanguages, background: [] },
    chosenTools: { ...character.chosenTools, background: [] },
    originFeats: keptFeats,
  };

  // The spells only the background's expanded list gave are released, with a notice (ADR 0017).
  return releaseExpandedOnlySpells(
    current,
    reconcile(withNotices(cleared, notices), compendium, { activeBooks: catalogs.activeBooks }),
    compendium,
    catalogs.activeBooks
  );
}

/**
 * Turns an optional class feature on or off. Turning it off releases the Proficiency Choice pick stored
 * for its grants, with a review notice; turning it back on asks for the pick again.
 */
export function setOptionalFeatureEnabled(
  character: Character,
  featureName: string,
  enabled: boolean,
  compendium: Compendium,
  options: { activeBooks: ActiveBooks },
): Character {
  const optionalFeatureReplacements = { ...(character.optionalFeatureReplacements ?? {}), [featureName]: enabled };
  return reconcile({ ...character, optionalFeatureReplacements }, compendium, options);
}

export function parseBackgroundEquipment(startingEquipment: string[] = []): {
  coins: { cp?: number; sp?: number; ep?: number; gp?: number; pp?: number };
  items: { name: string; quantity: number; isEquipped: boolean }[];
} {
  const coins: { cp?: number; sp?: number; ep?: number; gp?: number; pp?: number } = {};
  const items: { name: string; quantity: number; isEquipped: boolean }[] = [];

  for (const raw of startingEquipment) {
    const text = raw.trim();
    if (!text) continue;

    // Check for pouch containing XX gp, or XX gp
    const moneyMatch = text.match(/(?:containing\s+)?(\d+)\s*(cp|sp|ep|gp|pp)\b/i);
    if (moneyMatch) {
      const amt = parseInt(moneyMatch[1], 10);
      const cur = moneyMatch[2].toLowerCase() as "cp" | "sp" | "ep" | "gp" | "pp";
      coins[cur] = (coins[cur] || 0) + amt;
    }

    // If the entry is just pure coins like "15 gp", do not add it as a separate inventory item
    if (/^\d+\s*(cp|sp|ep|gp|pp)$/i.test(text)) {
      continue;
    }

    // Parse quantity if starts with number, e.g. "5 sticks of incense"
    const qtyMatch = text.match(/^(\d+)\s+(.+)$/);
    if (qtyMatch) {
      const q = parseInt(qtyMatch[1], 10);
      let name = qtyMatch[2].trim();
      name = name.charAt(0).toUpperCase() + name.slice(1);
      items.push({ name, quantity: q, isEquipped: false });
    } else {
      let name = text.replace(/^a\s+pouch\s+containing.*$/i, "Pouch");
      name = name.charAt(0).toUpperCase() + name.slice(1);
      items.push({ name, quantity: 1, isEquipped: false });
    }
  }

  return { coins, items };
}

/** Adds a background's coins, equipment and skill proficiencies to the character, without touching the marker or calling `reconcile`. */
function grantBackground(character: Character, bgData?: BackgroundData): Character {
  const startingEquipment = bgData?.startingEquipment || [];
  const { coins, items } = parseBackgroundEquipment(startingEquipment);

  const updatedPouch = {
    cp: (character.pouch?.cp ?? 0) + (coins.cp || 0),
    sp: (character.pouch?.sp ?? 0) + (coins.sp || 0),
    ep: (character.pouch?.ep ?? 0) + (coins.ep || 0),
    gp: (character.pouch?.gp ?? 0) + (coins.gp || 0),
    pp: (character.pouch?.pp ?? 0) + (coins.pp || 0),
  };

  const bgItems: InventoryItem[] = withUniqueIds(
    items.map((it, idx) => ({
      id: `bg_item_${idx}`,
      name: it.name,
      source: bgData?.source || "PHB",
      quantity: it.quantity,
      isEquipped: it.isEquipped,
    })),
    character.items ?? []
  );

  // The background's skills are its Proficiency Grants, read by the sheet; nothing is written to the skill bucket.
  return {
    ...character,
    pouch: updatedPouch,
    items: [...(character.items || []), ...bgItems],
  };
}

export function applyBackgroundGrants(
  character: Character,
  backgroundData?: BackgroundData
): Character {
  if (character.backgroundGrantsApplied) {
    return character;
  }
  return { ...grantBackground(character, backgroundData), backgroundGrantsApplied: true };
}

/** Claims the background's coins and equipment again, on top of what was already granted. Does not call `reconcile`. */
export function reclaimBackgroundGrants(character: Character, backgroundData?: BackgroundData): Character {
  return { ...grantBackground(character, backgroundData), backgroundGrantsApplied: true };
}

/** A record a character holds that was taken from a book (`code`), in the order the integrity warnings list them. */
interface UsedSource {
  kind: "race" | "subrace" | "class" | "subclass" | "background" | "feat" | "spell" | "item" | "ritual";
  name: string | undefined;
  code: string;
}

/** The kinds `missingBooks` reports. Spells, items and Ritual Book entries are checked only by the integrity warnings. */
const MISSING_BOOK_KINDS: ReadonlySet<UsedSource["kind"]> = new Set(["race", "subrace", "class", "subclass", "background", "feat"]);

/** Every catalog-backed source a character holds, in warning order. Custom backgrounds and custom items are skipped. */
function usedSources(character: Character): UsedSource[] {
  const used: UsedSource[] = [];
  if (character.race?.source) used.push({ kind: "race", name: character.race.name, code: character.race.source });
  if (character.race?.subraceSource) used.push({ kind: "subrace", name: character.race.subraceName, code: character.race.subraceSource });
  for (const cls of character.classes || []) {
    if (cls.source) used.push({ kind: "class", name: cls.className, code: cls.source });
    if (cls.subclassSource) {
      used.push({ kind: "subclass", name: cls.subclassName || cls.subclass || "Unknown", code: cls.subclassSource });
    }
  }
  if (character.background?.source && !isCustomBackground(character.background)) {
    used.push({ kind: "background", name: character.background.name, code: character.background.source });
  }
  for (const asi of character.asiSelections || []) {
    if (asi.type === "feat" && asi.featSource && asi.featSource !== BACKGROUND_FEAT_SOURCE) {
      used.push({ kind: "feat", name: asi.featName, code: asi.featSource });
    }
  }
  for (const feat of character.originFeats || []) {
    if (feat.featSource && feat.featSource !== BACKGROUND_FEAT_SOURCE) {
      used.push({ kind: "feat", name: feat.featName, code: feat.featSource });
    }
  }
  for (const spell of character.knownSpells || []) {
    if (spell.source) used.push({ kind: "spell", name: spell.name, code: spell.source });
  }
  for (const item of character.items || []) {
    if (item.source && !item.isCustom) used.push({ kind: "item", name: item.name, code: item.source });
  }
  for (const ritual of character.ritualBook || []) {
    if (ritual.source) used.push({ kind: "ritual", name: ritual.name, code: ritual.source });
  }
  return used;
}

const WARNING_LABELS: Record<UsedSource["kind"], string> = {
  race: "Race",
  subrace: "Subrace",
  class: "Class",
  subclass: "Subclass",
  background: "Background",
  feat: "Feat",
  spell: "Spell",
  item: "Item",
  ritual: "Ritual",
};

/**
 * Checks character features (race, subrace, classes, subclasses, background, feats, spells, items, Ritual Book)
 * against active books and returns human-readable warnings for any features from disabled books.
 * A source the Compendium admits for `activeBooks` raises no warning.
 */
export function checkActiveBooksIntegrity(
  character: Character,
  activeBooks: string[],
  compendium: Compendium = currentCompendium()
): string[] {
  const listings = compendium.for(activeBooks);
  const warnings = usedSources(character)
    .filter((used) => !listings.admits(used.code))
    .map((used) => {
      const inRitualBook = used.kind === "ritual" ? " in Ritual Book" : "";
      return `${WARNING_LABELS[used.kind]} "${used.name}"${inRitualBook} is from disabled sourcebook "${used.code}".`;
    });
  return Array.from(new Set(warnings));
}

/**
 * The distinct book codes the characters' race, subrace, classes, subclasses, background and feats use that
 * `activeBooks` does not admit, in first-seen order. Custom backgrounds and a background's feats are not from a book.
 */
export function missingBooks(characters: Character[], activeBooks: string[], compendium: Compendium = currentCompendium()): string[] {
  const listings = compendium.for(activeBooks);
  const codes = new Set<string>();
  for (const character of characters) {
    for (const used of usedSources(character)) {
      if (MISSING_BOOK_KINDS.has(used.kind) && !listings.admits(used.code)) codes.add(used.code);
    }
  }
  return Array.from(codes);
}
