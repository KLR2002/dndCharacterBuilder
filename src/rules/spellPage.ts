import type { AbilityKey, Character, RitualBookEntry } from "../types/character.ts";
import type { SpellData } from "../types/dnd5e.ts";
import { metamagicAllowance, type ClassSpellProfile, type LockedPreparedCard } from "./spellcasting.ts";
import type { CharacterCatalogs } from "./catalogs.ts";
import type { ActiveBooks } from "../constants/books.ts";
import { currentCompendium, type Compendium } from "../services/compendium.ts";
import { getEldritchBlastDamage } from "./attacks.ts";
import { evaluateCharacter, type EvaluatedCharacter } from "./characterEvaluation.ts";
import {
  countPrepared,
  getSpellSlotLedger,
  isPrepared,
  type PactSlotLedger,
  type SorceryPointsLedger,
  type SpellbookLedger,
  type SpellSlotLedgerEntry,
} from "./characterSpells.ts";
import { learnableSpells } from "./learnableSpells.ts";
import {
  applyConcentratingCast,
  arcanumOffer,
  atWillOffer,
  castOffer,
  castRollAlternatives,
  innateOffer,
  castSpellRolls,
  describeCastRolls,
  makesSpellAttack,
  wildShapeCastBlock,
  type CastOffer,
  type CastRollAlternative,
  type CastRollOptions,
  type CastRollOwner,
  type CastSlot,
} from "./spellCast.ts";
import { replacedConcentration, stopConcentrationQuestion } from "./concentration.ts";
import { conditionMode } from "./conditionEffects.ts";
import type { D20Mode } from "./dice.ts";
import type { RollAndPublish } from "./actionRolls.ts";
import { effectiveScores } from "./abilities.ts";
import { totalLevel } from "./proficiencies.ts";
import { spellCounts, type SpellCounts } from "./spellCounts.ts";
import {
  getAtWillInvocationSpells,
  getMaxRitualBookLevel,
  hasInvocation,
  isSpellEligibleForRitualBook,
  type MysticArcanumTierInfo,
} from "./ruleChoices.ts";
import type { InnateSpellEntry, InnateSpellProfile } from "./innateMagic.ts";
import {
  getEligibleSubclassSpellSwaps,
  getSubclassAllowedSwapSchools,
  isSubclassSpellReplaceable,
} from "./subclassSpells.ts";

export const SPELL_LEVEL_NAMES = [
  "Cantrips",
  "1st Level",
  "2nd Level",
  "3rd Level",
  "4th Level",
  "5th Level",
  "6th Level",
  "7th Level",
  "8th Level",
  "9th Level",
];

const PACT_OF_THE_TOME_OWNER = "Warlock__Tome";

export interface SpellPageOwner {
  ownerKey: string;
  label: string;
  selected: boolean;
}

export interface SpellPageBadge {
  label: string;
  tone: "accent" | "secondary" | "surface";
}

/**
 * A spell a Cast can make: a Spell Page row, or a card's spell (a Mystic Arcanum, Innate Magic or at-will spell). It
 * carries the offer, what the caster adds to its Rolls, and the level a cast with no cost option is at.
 */
export interface CastableSpell {
  name: string;
  source: string;
  ownerKey: string;
  details?: SpellData;
  /** The level a cast with no cost option is at: the spell's own level, or the level a grant casts it at. */
  castLevel: number;
  /** The cast offer, or null when the spell cannot be cast here: unprepared, Ki, or no owner to cast for. */
  cast: CastOffer | null;
  /** What the caster adds to this spell's Rolls when it is cast. */
  castOwner: CastRollOwner;
  /** Whether the spell makes an attack roll, so a held Cast offers Advantage or Disadvantage. */
  castAttack: boolean;
}

export interface SpellPageRow extends CastableSpell {
  level: number;
  subtitle: string;
  badges: SpellPageBadge[];
  prepare: "toggle" | "locked" | "none";
  prepared: boolean;
  canForget: boolean;
  swap: { canSwap: boolean; canReset: boolean; originalName: string } | null;
}

/**
 * Every spell the character can cast, from any Spell Owner: the Spell Page rows (cast or not), and the Mystic
 * Arcanum, granted, and at-will spells. The Actions tab reads its spell offers from this list, so both tabs
 * share one castability.
 */
export function spellCastables(character: Character, catalogs: CharacterCatalogs): CastableSpell[] {
  const compendium = catalogs.compendium ?? currentCompendium();
  const evaluated = evaluateCharacter(character, catalogs);
  const profiles = evaluated.spellProfiles;
  const ledger = getSpellSlotLedger(character, evaluated);
  const resources = spellPageResources(character, ledger, evaluated, catalogs, compendium);
  const rows = profiles.flatMap((profile) =>
    buildLevels(character, profile, profiles, catalogs, compendium, ledger).flatMap((level) => level.rows),
  );
  return [
    ...rows,
    ...resources.mysticArcanum.flatMap((tier) => (tier.castable ? [tier.castable] : [])),
    ...resources.grantedCards.flatMap((card) => card.spells.map((spell) => spell.castable)),
    ...resources.atWillCards.flatMap((card) => (card.castable ? [card.castable] : [])),
  ];
}

/** The line a cast sheet shows for a row at a cast level, e.g. "+6 to hit · 5d6 fire"; empty when it rolls nothing. */
export function castRowLine(row: CastableSpell, castLevel: number): string {
  return row.details ? describeCastRolls(row.details, castLevel, row.castOwner) : "";
}

/** The alternative Rolls a cast of the row chooses between, at `castLevel`; empty when the spell has none. */
export function castRowAlternatives(row: CastableSpell, castLevel: number): CastRollAlternative[] {
  return row.details ? castRollAlternatives(row.details, castLevel, row.castOwner) : [];
}

/** The character after a cast: the cost spent, and any concentration the spell starts at the level it is cast at. */
export function castRowCharacter(character: Character, option: CastSlot | null, row: CastableSpell): Character {
  return applyConcentratingCast(character, option, {
    name: row.name,
    source: row.source,
    ownerKey: row.ownerKey,
    level: row.castLevel,
    details: row.details,
  });
}

/** The question a cast asks first, when it would replace a held concentration; null when it casts at once. */
export function castRowReplaceQuestion(character: Character, row: CastableSpell): string | null {
  const held = replacedConcentration(character, row);
  return held ? stopConcentrationQuestion(held) : null;
}

/** A cast's Rolls: the options of its Roll, with the d20 mode the player chose and the conditions the Condition Mode reads. */
export interface CastRowRollOptions extends Omit<CastRollOptions, "name" | "mode" | "causes"> {
  /** The d20 mode the player held for or chose on the sheet. Undefined for a plain Cast, which takes the Condition Mode. */
  mode?: D20Mode;
  /** The caster's conditions, which give the attack's Condition Mode for a plain Cast. */
  conditions: readonly string[];
}

/**
 * Publishes a spell's Rolls for a cast at `castLevel`. A plain Cast's attack rolls the Condition Mode of the caster's
 * conditions and names its causes; a mode the player chose rolls exactly that, with no cause. Rolls spend nothing:
 * the caller spends the cost.
 */
export function castRowRolls(row: CastableSpell, castLevel: number, options: CastRowRollOptions, rollAndPublish: RollAndPublish): void {
  if (!row.details) return;
  const attack =
    options.mode === undefined ? conditionMode(options.conditions, { kind: "attack" }) : { mode: options.mode, causes: [] };
  castSpellRolls(
    row.details,
    castLevel,
    row.castOwner,
    {
      name: row.name,
      characterName: options.characterName,
      save: options.save,
      alternative: options.alternative,
      mode: attack.mode,
      causes: attack.causes,
    },
    rollAndPublish,
  );
}

/** What the caster of a class profile adds to a cast's Rolls: its total level, ability modifier and attack bonus. */
function castOwnerOf(
  character: Character,
  profile: { ability: AbilityKey; spellAttackBonus: number },
  agonizingBlast: boolean,
): CastRollOwner {
  return {
    characterLevel: totalLevel(character),
    abilityModifier: effectiveScores(character).modifiers[profile.ability],
    attackBonus: profile.spellAttackBonus,
    agonizingBlast,
  };
}

export interface SpellPageLevel {
  level: number;
  title: string;
  rows: SpellPageRow[];
}

/** One count of the open owner, as the Spells tab states it. `warn` marks a count that is not met. */
export interface SpellPageCount {
  text: string;
  warn: boolean;
}

export interface SpellPageCounts {
  cantrips: SpellPageCount | null;
  spells: SpellPageCount | null;
}

export interface SpellPage {
  owners: SpellPageOwner[];
  /** The open Spell Owner's key, or null when the character has no class spell profile. */
  owner: string | null;
  header: { ability: string; className: string; spellSaveDc: number; spellAttackBonus: number } | null;
  prepared: {
    count: number;
    limit: number;
    alwaysPrepared: number;
    overLimit: boolean;
    text: string;
  } | null;
  listTitle: string;
  listSubtitle: string;
  /** The open owner's cantrips and spells against what its class level is due. Neither is blocked. */
  counts: SpellPageCounts;
  canAddSpells: boolean;
  levels: SpellPageLevel[];
  /** The open Spell Owner's class profile, for the write calls. Null when the character has none. */
  profile: ClassSpellProfile | null;
  /** The standard slot levels the character has, clamped. Null when there are none. */
  slots: SpellSlotLedgerEntry[] | null;
  pactSlots: PactSlotLedger | null;
  sorceryPoints: SorceryPointsLedger | null;
  /** From Sorcerer 3. */
  metamagic: { allowance: number; chosen: string[] } | null;
  mysticArcanum: SpellPageArcanumTier[];
  ritualBook: SpellPageRitualBook | null;
  grantedCards: SpellPageGrantedCard[];
  lockedCards: LockedPreparedCard[];
  atWillCards: SpellPageAtWillCard[];
}

/** A granted source whose spells carry the Agonizing Blast damage text when it applies. */
export interface SpellPageGrantedCard extends InnateSpellProfile {
  spells: SpellPageGrantedSpell[];
}

export interface SpellPageGrantedSpell extends InnateSpellEntry {
  details?: SpellData;
  /** Uses left on the spell's resource counter, or its maximum when it has none. */
  remaining: number;
  /** The spell as a castable spell, cast with its source's ability. */
  castable: CastableSpell;
  blast?: AgonizingBlastText;
}

/** The badge and damage text an Eldritch Blast carries while Agonizing Blast is held. */
export interface AgonizingBlastText {
  badge: SpellPageBadge;
  damage: string;
}

/** The title, subtitle and body of a spell's detail modal. */
export interface SpellDetailText {
  title: string;
  subtitle: string;
  content: string;
}

/** A Mystic Arcanum tier with the Warlock owner's spell save DC and attack bonus. */
export interface SpellPageArcanumTier extends MysticArcanumTierInfo {
  /** Null when the character has no Warlock profile. */
  dc: number | null;
  attackBonus: number | null;
  /** The tier's spell as a castable spell, cast from the tier's one use. Null when no spell is chosen or no Warlock profile. */
  castable: CastableSpell | null;
}

export interface SpellPageRitualEntry extends RitualBookEntry {
  /** The catalog spell the entry names, when the catalog has it. */
  details?: SpellData;
}

export interface SpellPageRitualBook {
  maxLevel: number;
  entries: SpellPageRitualEntry[];
  /** The rituals the book can still take: eligible, not inscribed, sorted by level then name. */
  inscribeOffer: SpellData[];
}

export interface SpellPageAtWillCard {
  invocationName: string;
  spellName: string;
  details?: SpellData;
  /** The spell as a castable spell, cast free from the Warlock. Null when the character has no Warlock profile. */
  castable: CastableSpell | null;
  blast?: AgonizingBlastText;
}

/** A spell entry while the rows are merged, before its badges and controls are decided. */
interface SpellEntry {
  name: string;
  source: string;
  ownerKey: string;
  details?: SpellData;
  isAlwaysPrepared?: boolean;
  grantedSource?: string;
  isSubclassGrant?: boolean;
  isReplaced?: boolean;
  originalName?: string;
  isAtWillInvocation?: boolean;
}

/**
 * The Spell Page for one Spell Owner: the class pills, the open owner's header and prepared counter,
 * and its spells grouped by level with their badges and controls. The key picks the open owner; an
 * unknown or missing key opens the first owner.
 */
export function spellPage(character: Character, catalogs: CharacterCatalogs, ownerKey?: string): SpellPage {
  const compendium = catalogs.compendium ?? currentCompendium();
  const evaluated = evaluateCharacter(character, catalogs);
  const profiles = evaluated.spellProfiles;
  const open = profiles.find((p) => p.ownerKey === ownerKey) ?? profiles[0] ?? null;
  const ledger = getSpellSlotLedger(character, evaluated);
  const resources = spellPageResources(character, ledger, evaluated, catalogs, compendium);

  if (!open) {
    return {
      owners: [],
      owner: null,
      profile: null,
      header: null,
      prepared: null,
      listTitle: "",
      listSubtitle: "",
      counts: { cantrips: null, spells: null },
      canAddSpells: false,
      levels: [],
      ...resources,
    };
  }

  const owners = profiles.map((p) => ({ ownerKey: p.ownerKey, label: ownerLabel(p), selected: p === open }));
  const knownCount = open.knownSpells.length;
  const subclassKnownCount = open.subclassKnownSpells?.length ?? 0;
  const alwaysPrepared = alwaysPreparedCount(open);
  const isMonk = open.className === "Monk";

  return {
    owners,
    owner: open.ownerKey,
    header: {
      ability: open.ability.toUpperCase(),
      className: open.className,
      spellSaveDc: open.spellSaveDc,
      spellAttackBonus: open.spellAttackBonus,
    },
    prepared: preparedCounter(character, open, compendium, alwaysPrepared),
    listTitle: isMonk ? "MONK KI SPELLS" : `${open.className.toUpperCase()} SPELLBOOK & CANTRIPS`,
    listSubtitle: listSubtitle(character, open, compendium, alwaysPrepared, knownCount, subclassKnownCount),
    counts: countLabels(spellCounts(character, open, catalogs)),
    canAddSpells: !isMonk,
    levels: buildLevels(character, open, profiles, catalogs, compendium, ledger),
    profile: open,
    ...resources,
  };
}

/**
 * The resource cards and the granted, locked and at-will cards. They do not depend on the open owner,
 * and a character without a class spell profile still reads them.
 */
function spellPageResources(
  character: Character,
  ledger: SpellbookLedger,
  evaluated: EvaluatedCharacter,
  catalogs: CharacterCatalogs,
  compendium: Compendium,
): SpellPageResources {
  const warlock = evaluated.spellProfiles.find((p) => p.className === "Warlock");
  const warlockLevel = classLevel(character, "warlock");
  const allowance = metamagicAllowance(character);

  return {
    slots: ledger.hasStandardSlots ? ledger.standardSlots : null,
    pactSlots: ledger.pactSlots,
    sorceryPoints: ledger.sorceryPoints,
    metamagic: allowance > 0 ? { allowance, chosen: character.chosenMetamagic } : null,
    mysticArcanum: ledger.mysticArcanum.map((tier) => ({
      ...tier,
      dc: warlock?.spellSaveDc ?? null,
      attackBonus: warlock?.spellAttackBonus ?? null,
      castable: arcanumCastable(character, tier, warlock, compendium),
    })),
    ritualBook: hasInvocation(character, "Book of Ancient Secrets")
      ? {
          maxLevel: getMaxRitualBookLevel(warlockLevel),
          entries: (character.ritualBook ?? []).map((entry) => ({
            ...entry,
            details: compendium.findSpell(entry.name, entry.source) ?? compendium.findSpell(entry.name),
          })),
          inscribeOffer: inscribeOffer(character, warlockLevel, catalogs.activeBooks, compendium),
        }
      : null,
    grantedCards: (evaluated.grantedSpellSources ?? []).map((source) => ({
      ...source,
      spells: source.spells.map((spell) => grantedSpell(character, source, spell, compendium)),
    })),
    lockedCards: evaluated.lockedPreparedCards ?? [],
    atWillCards: getAtWillInvocationSpells(character).map(({ invocationName, spellName }) => {
      const agonizing = agonizingBlast(character, spellName);
      return {
        invocationName,
        spellName,
        details: compendium.findSpell(spellName),
        castable: atWillCastable(character, spellName, warlock, compendium),
        ...(agonizing === null ? {} : { blast: agonizing }),
      };
    }),
  };
}

/** The Agonizing Blast badge and damage for an Eldritch Blast with the invocation, and null for every other spell. */
function agonizingBlast(character: Character, spellName: string): AgonizingBlastText | null {
  if (spellName.toLowerCase() !== "eldritch blast") return null;
  if (!hasInvocation(character, "Agonizing Blast")) return null;
  return { badge: { label: "Agonizing Blast", tone: "accent" }, damage: getEldritchBlastDamage(character) };
}

/** A Mystic Arcanum tier's spell, cast from the tier's use with the Warlock's save and attack bonus. */
function arcanumCastable(
  character: Character,
  tier: MysticArcanumTierInfo,
  warlock: ClassSpellProfile | undefined,
  compendium: Compendium,
): CastableSpell | null {
  if (!tier.chosenSpellName || !warlock) return null;
  const details = compendium.findSpell(tier.chosenSpellName);
  return {
    name: tier.chosenSpellName,
    source: details?.source ?? "",
    ownerKey: warlock.ownerKey,
    details,
    castLevel: tier.spellLevel,
    cast: arcanumOffer(
      { spellLevel: tier.spellLevel, isSpent: tier.isSpent },
      details ?? {},
      { spellSaveDc: warlock.spellSaveDc },
      wildShapeCastBlock(character, { druidSpell: false, druidLevel: 0 }),
    ),
    castOwner: castOwnerOf(character, warlock, false),
    castAttack: makesSpellAttack(details ?? {}),
  };
}

/** An at-will invocation spell, cast free with the Warlock's owner and blocked only in Wild Shape. */
function atWillCastable(
  character: Character,
  spellName: string,
  warlock: ClassSpellProfile | undefined,
  compendium: Compendium,
): CastableSpell | null {
  if (!warlock) return null;
  const details = compendium.findSpell(spellName);
  return {
    name: spellName,
    source: details?.source || "PHB",
    ownerKey: `${warlock.className}__Invocation`,
    details,
    castLevel: details?.level ?? 0,
    cast: atWillOffer(
      details ?? {},
      warlock,
      wildShapeCastBlock(character, { druidSpell: false, druidLevel: 0 }),
    ),
    castOwner: castOwnerOf(character, warlock, agonizingBlast(character, spellName) !== null),
    castAttack: makesSpellAttack(details ?? {}),
  };
}

function grantedSpell(
  character: Character,
  source: InnateSpellProfile,
  spell: InnateSpellEntry,
  compendium: Compendium,
): SpellPageGrantedSpell {
  const agonizing = agonizingBlast(character, spell.name);
  const counter = spell.resourceCounterId ? character.resourceCounters?.[spell.resourceCounterId] : undefined;
  const remaining = counter !== undefined ? counter.current : (spell.maxUses ?? 1);
  const details = compendium.findSpell(spell.name, spell.source);
  return {
    ...spell,
    details,
    remaining,
    castable: innateCastable(character, source, spell, details, remaining, agonizing !== null),
    ...(agonizing === null ? {} : { blast: agonizing }),
  };
}

/**
 * An Innate Magic spell as a castable spell, rolled with its source's own ability, save DC and attack bonus. Its
 * level is the level its entry casts it at. A source whose casting ability is not picked yet blocks the cast.
 */
function innateCastable(
  character: Character,
  source: InnateSpellProfile,
  spell: InnateSpellEntry,
  details: SpellData | undefined,
  remaining: number,
  agonizing: boolean,
): CastableSpell {
  const abilityNotSet = source.ability === undefined || source.spellSaveDc === undefined ? "Casting ability not set" : null;
  return {
    name: spell.name,
    source: spell.source,
    ownerKey: `${source.origin}__${source.title}`,
    details,
    castLevel: spell.level,
    cast: innateOffer(
      spell,
      remaining,
      details ?? {},
      { spellSaveDc: source.spellSaveDc ?? 0 },
      wildShapeCastBlock(character, { druidSpell: false, druidLevel: 0 }) ?? abilityNotSet,
    ),
    castOwner: {
      characterLevel: totalLevel(character),
      abilityModifier: source.ability ? effectiveScores(character).modifiers[source.ability] : 0,
      attackBonus: source.spellAttackBonus ?? 0,
      agonizingBlast: agonizing,
    },
    castAttack: makesSpellAttack(details ?? {}),
  };
}

type SpellPageResources = Pick<
  SpellPage,
  | "slots"
  | "pactSlots"
  | "sorceryPoints"
  | "metamagic"
  | "mysticArcanum"
  | "ritualBook"
  | "grantedCards"
  | "lockedCards"
  | "atWillCards"
>;

/** The detail modal's text for a spell. The damage line appears on an Eldritch Blast with Agonizing Blast. */
export function spellDetailText(spell: SpellData, character: Character): SpellDetailText {
  const agonizing = agonizingBlast(character, spell.name);
  const content =
    `${spell.level === 0 ? "Cantrip" : `${spell.level}th-level`} ${spell.school || ""}\n\n` +
    `• Casting Time: ${spell.castingTime || "1 action"}\n` +
    `• Range: ${spell.range || "Self"}\n` +
    `• Components: ${spell.componentsString || "V, S"}\n` +
    `• Duration: ${spell.duration || "Instantaneous"}\n` +
    (agonizing === null ? "" : `• Damage: ${agonizing.damage}\n`) +
    `\n${spell.description || "No description available."}`;
  return {
    title: spell.name,
    subtitle: `${spell.level === 0 ? "Cantrip" : `Level ${spell.level}`} (${spell.source})`,
    content,
  };
}

function classLevel(character: Character, className: string): number {
  return (character.classes || []).find((c) => c.className.toLowerCase() === className)?.level ?? 0;
}

/** The rituals a Book of Ancient Secrets can still take, from Warlock 2. */
function inscribeOffer(
  character: Character,
  warlockLevel: number,
  activeBooks: ActiveBooks,
  compendium: Compendium,
): SpellData[] {
  if (warlockLevel < 2) return [];
  const inscribed = new Set((character.ritualBook ?? []).map((r) => r.name.toLowerCase().trim()));
  return compendium
    .for(activeBooks)
    .spells()
    .filter((s) => isSpellEligibleForRitualBook(s, warlockLevel, activeBooks, compendium))
    .filter((s) => !inscribed.has(s.name.toLowerCase().trim()))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}

/**
 * The subclass spell replacements the open owner's subclass allows for one granted spell, the schools it may
 * take, and the granted spell itself (null when the catalog does not have it).
 */
export function subclassSwapOffer(
  character: Character,
  ownerKey: string,
  originalSpellName: string,
  catalogs: CharacterCatalogs,
): { original: SpellData | null; allowedSchools: string[]; eligible: SpellData[] } {
  const compendium = catalogs.compendium ?? currentCompendium();
  const subclass = evaluateCharacter(character, catalogs).spellProfiles.find((p) => p.ownerKey === ownerKey)?.subclass;
  const original = compendium.findSpell(originalSpellName) ?? null;
  if (!subclass || !original) return { original, allowedSchools: [], eligible: [] };
  return {
    original,
    allowedSchools: getSubclassAllowedSwapSchools(subclass),
    eligible: getEligibleSubclassSpellSwaps(subclass, original, catalogs.activeBooks, compendium),
  };
}

/** The Add Spells list for one Spell Owner: the spells it may learn, plus the ones it already knows (shown locked). */
export interface AddSpellsOffer {
  /** Sorted by level and name. */
  spells: SpellData[];
  /** The schools the owner's learnable spells are restricted to. Empty when unrestricted. */
  restrictedSchools: string[];
  knownNames: string[];
}

/** The Add Spells list for the Spell Owner with this key. An unknown key gives an empty list. */
export function addSpellsOffer(character: Character, ownerKey: string, catalogs: CharacterCatalogs): AddSpellsOffer {
  const compendium = catalogs.compendium ?? currentCompendium();
  const profile = evaluateCharacter(character, catalogs).spellProfiles.find((p) => p.ownerKey === ownerKey);
  if (!profile) return { spells: [], restrictedSchools: [], knownNames: [] };

  const learnable = learnableSpells(character, profile, { compendium, activeBooks: catalogs.activeBooks });
  const scoped = compendium.for(catalogs.activeBooks).spells();
  const known = profile.knownSpells
    .map((k) => scoped.find((s) => s.name === k.name && s.source === k.source))
    .filter((s): s is SpellData => s !== undefined);
  return {
    spells: [...learnable.spells, ...known].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)),
    restrictedSchools: learnable.restrictedSchools,
    knownNames: profile.knownSpells.map((k) => k.name),
  };
}

/** The counter texts. A spellbook warns only below its count, since a Wizard may copy spells in beyond it. */
function countLabels(counts: SpellCounts): SpellPageCounts {
  const cantrips = counts.cantrips && {
    text: `Cantrips ${counts.cantrips.known}/${counts.cantrips.due}`,
    warn: counts.cantrips.known !== counts.cantrips.due,
  };
  const spells = counts.spells && {
    text:
      counts.spells.kind === "spellbook"
        ? `Spellbook ${counts.spells.known}/${counts.spells.due}`
        : `Spells ${counts.spells.known}/${counts.spells.due}`,
    warn: counts.spells.kind === "spellbook" ? counts.spells.known < counts.spells.due : counts.spells.known !== counts.spells.due,
  };
  return { cantrips: cantrips ?? null, spells: spells ?? null };
}

function ownerLabel(profile: ClassSpellProfile): string {
  const sign = profile.spellAttackBonus >= 0 ? "+" : "";
  return `${profile.className} (${profile.ability.toUpperCase()} DC ${profile.spellSaveDc} / ${sign}${profile.spellAttackBonus})`;
}

/** The always-prepared levelled spells the subclass gives. Feat and race grants are not counted. */
function alwaysPreparedCount(profile: ClassSpellProfile): number {
  if (!profile.alwaysPreparedSpells) return 0;
  const granted = profile.grantedPreparedSources ?? {};
  return profile.alwaysPreparedSpells.filter((s) => s.level > 0 && granted[s.name.toLowerCase()] === undefined).length;
}

function preparedCounter(
  character: Character,
  profile: ClassSpellProfile,
  compendium: Compendium,
  alwaysPrepared: number,
): SpellPage["prepared"] {
  if (profile.preparedLimit === undefined) return null;
  const count = countPrepared(character, profile, compendium);
  const limit = profile.preparedLimit;
  const text = alwaysPrepared > 0 ? `${count} / ${limit} prepared` : `${count} / ${limit} Prepared`;
  return { count, limit, alwaysPrepared, overLimit: count > limit, text };
}

function listSubtitle(
  character: Character,
  profile: ClassSpellProfile,
  compendium: Compendium,
  alwaysPrepared: number,
  knownCount: number,
  subclassKnownCount: number,
): string {
  if (profile.preparedLimit !== undefined) {
    const count = countPrepared(character, profile, compendium);
    const always = alwaysPrepared > 0 ? ` (+ ${alwaysPrepared} always prepared)` : "";
    // The spellbook holds levelled spells; cantrips are known apart from it.
    const inSpellbook = profile.knownSpells.filter((k) => (compendium.findSpell(k.name, k.source)?.level ?? 0) > 0).length;
    const spellbook = profile.className.toLowerCase() === "wizard" ? ` • ${inSpellbook} in spellbook` : "";
    return `${count} / ${profile.preparedLimit} prepared${always}${spellbook}`;
  }
  if (profile.className === "Monk") return `${knownCount + subclassKnownCount} Ki spells available`;
  return `${knownCount + subclassKnownCount} spells known`;
}

/** The spells the open owner lists: known, always prepared, subclass-granted and, for Warlocks, at-will. */
function mergeEntries(
  character: Character,
  profile: ClassSpellProfile,
  profiles: ClassSpellProfile[],
  compendium: Compendium,
): Map<number, SpellEntry[]> {
  const map = new Map<number, SpellEntry[]>();
  for (let i = 0; i <= 9; i++) map.set(i, []);
  const push = (level: number, entry: SpellEntry) => map.get(level)?.push(entry);

  const alwaysPrepMap = new Map<string, SpellData>();
  for (const s of profile.alwaysPreparedSpells || []) alwaysPrepMap.set(s.name.toLowerCase(), s);

  const seen = new Set<string>();
  const ownerKey = profile.ownerKey;

  for (const item of profile.knownSpells) {
    const details = compendium.findSpell(item.name, item.source);
    const norm = item.name.toLowerCase();
    seen.add(norm);
    const isAlwaysPrepared = alwaysPrepMap.has(norm);
    push(details?.level ?? 0, {
      name: item.name,
      source: item.source,
      ownerKey: item.ownerKey ?? ownerKey,
      details,
      isAlwaysPrepared,
      grantedSource: isAlwaysPrepared ? profile.grantedPreparedSources?.[norm] : undefined,
    });
  }

  for (const spell of profile.alwaysPreparedSpells || []) {
    const norm = spell.name.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    push(spell.level ?? 0, {
      name: spell.name,
      source: spell.source,
      ownerKey,
      details: spell,
      isAlwaysPrepared: true,
      grantedSource: profile.grantedPreparedSources?.[norm],
    });
  }

  for (const spell of profile.subclassKnownSpells || []) {
    const norm = spell.name.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    push(spell.level ?? 0, {
      name: spell.name,
      source: spell.source,
      ownerKey,
      details: spell,
      isSubclassGrant: true,
      isReplaced: spell.isReplaced,
      originalName: spell.originalName,
    });
  }

  const isWarlockOrPrimary =
    profile.className === "Warlock" ||
    (!profiles.some((p) => p.className === "Warlock") && profiles[0] === profile);
  if (isWarlockOrPrimary) {
    for (const { spellName } of getAtWillInvocationSpells(character)) {
      const norm = spellName.toLowerCase();
      if (seen.has(norm)) continue;
      seen.add(norm);
      const details = compendium.findSpell(spellName);
      push(0, {
        name: spellName,
        source: details?.source || "PHB",
        ownerKey: `${profile.className}__Invocation`,
        details,
        isAtWillInvocation: true,
      });
    }
  }

  for (const entries of map.values()) entries.sort((a, b) => a.name.localeCompare(b.name));
  return map;
}

function buildLevels(
  character: Character,
  profile: ClassSpellProfile,
  profiles: ClassSpellProfile[],
  catalogs: CharacterCatalogs,
  compendium: Compendium,
  ledger: SpellbookLedger,
): SpellPageLevel[] {
  const entriesByLevel = mergeEntries(character, profile, profiles, compendium);
  const restrictedSchools = learnableSpells(character, profile, {
    compendium,
    activeBooks: catalogs.activeBooks,
  }).restrictedSchools;

  const druid = profiles.find((p) => p.className === "Druid") ?? null;
  const levels: SpellPageLevel[] = [];
  for (let level = 0; level <= 9; level++) {
    const entries = entriesByLevel.get(level) ?? [];
    if (entries.length === 0) continue;
    const hasAtWill = entries.some((e) => e.isAtWillInvocation);
    const title = level === 0 && hasAtWill ? "CANTRIPS & AT-WILL" : SPELL_LEVEL_NAMES[level].toUpperCase();
    const rows = entries.map((entry) => buildRow(character, profile, level, entry, restrictedSchools, ledger, druid));
    levels.push({ level, title, rows });
  }
  return levels;
}

function buildRow(
  character: Character,
  profile: ClassSpellProfile,
  level: number,
  entry: SpellEntry,
  restrictedSchools: string[],
  ledger: SpellbookLedger,
  druid: ClassSpellProfile | null,
): SpellPageRow {
  const school = entry.details?.school;
  const agonizing = agonizingBlast(character, entry.name);

  const badges: SpellPageBadge[] = [];
  if (entry.isAlwaysPrepared) {
    badges.push({
      label: entry.grantedSource ?? profile.subclass ?? profile.className,
      tone: "secondary",
    });
  }
  if (entry.isSubclassGrant && !entry.isAlwaysPrepared) {
    badges.push({
      label: level === 0 ? "Subclass Cantrip" : profile.className === "Monk" ? "Ki Spell" : "Subclass Grant",
      tone: "secondary",
    });
  }
  if (entry.ownerKey === PACT_OF_THE_TOME_OWNER) {
    badges.push({ label: "[Pact of the Tome]", tone: "accent" });
  }
  const kiCost = entry.details?.kiCost;
  if (kiCost !== undefined && kiCost > 0) {
    badges.push({ label: `${kiCost} Ki`, tone: "accent" });
  }
  if (entry.isReplaced && entry.originalName) {
    badges.push({ label: `Replaced: ${entry.originalName}`, tone: "accent" });
  }
  if (level > 0 && school !== undefined && restrictedSchools.length > 0 && !restrictedSchools.includes(school)) {
    badges.push({ label: "Any school", tone: "secondary" });
  }
  if (entry.isAtWillInvocation) {
    badges.push({ label: "At Will - Invocation", tone: "accent" });
  }
  if (agonizing !== null) {
    badges.push(agonizing.badge);
  }

  const subtitle =
    `${entry.details?.school || ""} • ${entry.details?.castingTime || "1 action"} • ${entry.source}` +
    (agonizing === null ? "" : ` • ${agonizing.damage}`);

  const levelled = level > 0 && profile.className !== "Monk";
  const prepare = !levelled ? "none" : entry.isAlwaysPrepared ? "locked" : "toggle";

  const canForget =
    !entry.isAlwaysPrepared &&
    !entry.isSubclassGrant &&
    !entry.isAtWillInvocation &&
    entry.ownerKey !== PACT_OF_THE_TOME_OWNER;

  const swappable =
    entry.isSubclassGrant &&
    !entry.isAlwaysPrepared &&
    level > 0 &&
    isSubclassSpellReplaceable(profile.className, profile.subclass, level);

  const prepared = isPrepared(character, profile, { name: entry.name, source: entry.source, ownerKey: entry.ownerKey });
  return {
    name: entry.name,
    source: entry.source,
    ownerKey: entry.ownerKey,
    level,
    details: entry.details,
    subtitle,
    badges,
    prepare,
    prepared,
    canForget,
    swap: swappable
      ? {
          canSwap: true,
          canReset: entry.isReplaced === true,
          originalName: entry.originalName || entry.name,
        }
      : null,
    cast: isCastable(profile, level, entry, prepared)
      ? entry.isAtWillInvocation
        ? atWillOffer(
            entry.details ?? {},
            profile,
            wildShapeCastBlock(character, { druidSpell: false, druidLevel: 0 }),
          )
        : castOffer(
            ledger,
            { level, savingThrows: entry.details?.savingThrows, higherLevels: entry.details?.higherLevels },
            profile,
            wildShapeCastBlock(character, {
              druidSpell: druid !== null && entry.ownerKey === druid.ownerKey,
              druidLevel: druid?.level ?? 0,
            }),
          )
      : null,
    castLevel: entry.isAtWillInvocation ? (entry.details?.level ?? 0) : level,
    castOwner: castOwnerOf(character, profile, agonizing !== null),
    castAttack: makesSpellAttack(entry.details ?? {}),
  };
}

/**
 * Whether a row can be cast. At-will invocations always can, for nothing. Cantrips always can; a levelled spell can
 * when it is always prepared, or known by a caster with no prepared limit, or prepared. Ki spells cost Ki.
 */
function isCastable(profile: ClassSpellProfile, level: number, entry: SpellEntry, prepared: boolean): boolean {
  if (entry.isAtWillInvocation) return true;
  if (level === 0) return true;
  if (profile.className === "Monk" || (entry.details?.kiCost ?? 0) > 0) return false;
  return Boolean(entry.isAlwaysPrepared) || profile.preparedLimit === undefined || prepared;
}
