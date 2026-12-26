import type { SpellRoll } from "../../dnd5eToolsScrap/src/types/models.ts";
import type { Character } from "../types/character.ts";
import {
  getSpellSlotLedger,
  spendInnateSpellUse,
  toggleMysticArcanumCast,
  togglePactSlot,
  toggleSpellSlot,
  type InnateSpellCounter,
  type SpellbookLedger,
} from "./characterSpells.ts";
import { formatModifier } from "./abilities.ts";
import { startConcentration } from "./concentration.ts";
import { incapacitatingCondition } from "./conditionEffects.ts";
import { sourceWithCauses, type RollAndPublish } from "./actionRolls.ts";
import { isNatural20, parseDicePool, rollD20, rollDamage, type D20Mode, type RandomSource } from "./dice.ts";
import type { RollLogEntryInput } from "./rollLog.ts";

/**
 * Whether a spell calls for a spell attack roll: its Catalog record's structured attack-type field
 * ("M" melee, "R" ranged, "O" other) when present, else its text naming a melee or ranged spell attack.
 * Save-based and utility spells make no attack, so their rows carry no attack bonus.
 */
export function makesSpellAttack(sp: { spellAttack?: string[]; description?: string }): boolean {
  if (sp.spellAttack && sp.spellAttack.length > 0) return true;
  const text = (sp.description || "").toLowerCase();
  return text.includes("melee spell attack") || text.includes("ranged spell attack");
}

/**
 * One cost a spell can spend, at the level it is cast at: a standard spell slot, a pact slot or a Mystic Arcanum
 * use, or the one use of an Innate Magic spell (`use` names its counter).
 */
export type CastSlot =
  | { kind: "slot" | "pact" | "arcanum"; level: number }
  | { kind: "use"; level: number; use: InnateSpellCounter };

/** The save a spell calls for, with the owner's DC. `ability` is the three-letter form, such as "DEX". */
export interface CastSave {
  ability: string;
  dc: number;
}

/**
 * What a cast of one spell can do: free (a cantrip), a choice among the slots it can spend, or blocked with
 * the reason. A spell that calls for a save carries the DC and ability whatever the state.
 */
export type CastOffer =
  | { state: "free"; save: CastSave | null }
  | { state: "spend"; options: CastSlot[]; save: CastSave | null }
  | { state: "blocked"; reason: string; save: CastSave | null };

export const WILD_SHAPE_CAST_REASON = "Can't cast in Wild Shape";

/** The Druid level from which Beast Spells lets a Druid cast druid spells while in Wild Shape (SRD). */
export const BEAST_SPELLS_DRUID_LEVEL = 18;

/**
 * The reason a cast is blocked by Wild Shape, or null when it is not. While a Wild Shape is active every cast is
 * blocked, except a druid spell of a Druid at Beast Spells level. `druidLevel` is the Druid class level, not the
 * character's total level. Any cast offer, including the ones for dice, Mystic Arcanum and at-will costs, passes
 * this reason to `castOffer`.
 */
export function wildShapeCastBlock(
  character: { activeWildShape?: unknown },
  cast: { druidSpell: boolean; druidLevel: number },
): string | null {
  if (!character.activeWildShape) return null;
  if (cast.druidSpell && cast.druidLevel >= BEAST_SPELLS_DRUID_LEVEL) return null;
  return WILD_SHAPE_CAST_REASON;
}

/**
 * The reason every cast of the character is blocked, or null when none is: the name of an incapacitating condition
 * the character has, which wins over Wild Shape's reason, else `wildShapeCastBlock`'s.
 */
export function castBlock(
  character: { conditions?: readonly string[]; activeWildShape?: unknown },
  cast: { druidSpell: boolean; druidLevel: number },
): string | null {
  return incapacitatingCondition(character.conditions ?? []) ?? wildShapeCastBlock(character, cast);
}

/**
 * The slots a spell of this level may spend from the ledger: every free standard slot and the free pact slot
 * at or above its level, lowest first, with the pact slot before a standard slot of the same level. A spell with
 * no At Higher Levels text (`higherLevels` null or blank) offers only the first of those, since a higher slot
 * would add nothing. A non-null `blocked` reason, such as `wildShapeCastBlock`'s, blocks the cast whatever the slots.
 */
export function castOffer(
  ledger: SpellbookLedger,
  spell: { level: number; savingThrows?: readonly string[]; higherLevels?: string | null },
  owner: { spellSaveDc: number },
  blocked: string | null = null,
): CastOffer {
  const save = saveOf(spell, owner);
  if (blocked !== null) return { state: "blocked", reason: blocked, save };
  if (spell.level === 0) return { state: "free", save };

  const options: CastSlot[] = [];
  for (const slot of ledger.standardSlots) {
    if (slot.level >= spell.level && slot.remaining > 0) options.push({ kind: "slot", level: slot.level });
  }
  if (ledger.pactSlots && ledger.pactSlots.level >= spell.level && ledger.pactSlots.remaining > 0) {
    options.push({ kind: "pact", level: ledger.pactSlots.level });
  }
  options.sort((a, b) => a.level - b.level || (a.kind === b.kind ? 0 : a.kind === "pact" ? -1 : 1));

  if (options.length === 0) {
    return { state: "blocked", reason: `No ${ordinal(spell.level)}-level or higher slots`, save };
  }
  const hasUpcast = (spell.higherLevels ?? "").trim() !== "";
  return { state: "spend", options: hasUpcast ? options : options.slice(0, 1), save };
}

/**
 * The offer of a Mystic Arcanum tier: its one use per Long Rest, at the tier's spell level. A spent tier is blocked
 * with "Used". A non-null `blocked` reason, such as Wild Shape's, wins over both.
 */
export function arcanumOffer(
  tier: { spellLevel: number; isSpent: boolean },
  spell: { savingThrows?: readonly string[] },
  owner: { spellSaveDc: number },
  blocked: string | null = null,
): CastOffer {
  const save = saveOf(spell, owner);
  if (blocked !== null) return { state: "blocked", reason: blocked, save };
  if (tier.isSpent) return { state: "blocked", reason: "Used", save };
  return { state: "spend", options: [{ kind: "arcanum", level: tier.spellLevel }], save };
}

/**
 * The offer of an Innate Magic spell. One with no use counter is free, a cantrip or an at-will spell. One with a
 * counter spends its use at the level its entry casts it, and is blocked with "Used" once that use is spent.
 * `remaining` is the counter's uses left.
 */
export function innateOffer(
  entry: { name: string; level: number; resourceCounterId?: string; maxUses?: number },
  remaining: number,
  spell: { savingThrows?: readonly string[] },
  owner: { spellSaveDc: number },
  blocked: string | null = null,
): CastOffer {
  if (entry.resourceCounterId === undefined) return atWillOffer(spell, owner, blocked);
  const save = saveOf(spell, owner);
  if (blocked !== null) return { state: "blocked", reason: blocked, save };
  if (remaining <= 0) return { state: "blocked", reason: "Used", save };
  const use = { name: entry.name, resourceCounterId: entry.resourceCounterId, maxUses: entry.maxUses ?? 1 };
  return { state: "spend", options: [{ kind: "use", level: entry.level, use }], save };
}

/** The offer of an at-will invocation spell: free at any level, blocked only by a non-null `blocked` reason. */
export function atWillOffer(
  spell: { savingThrows?: readonly string[] },
  owner: { spellSaveDc: number },
  blocked: string | null = null,
): CastOffer {
  const save = saveOf(spell, owner);
  return blocked !== null ? { state: "blocked", reason: blocked, save } : { state: "free", save };
}

function saveOf(spell: { savingThrows?: readonly string[] }, owner: { spellSaveDc: number }): CastSave | null {
  return spell.savingThrows && spell.savingThrows.length > 0
    ? { ability: spell.savingThrows[0].slice(0, 3).toUpperCase(), dc: owner.spellSaveDc }
    : null;
}

/** Spends one cost of the chosen option. Exactly one slot, pact slot or Arcanum use is used. */
export function applyCast(character: Character, option: CastSlot): Character {
  if (option.kind === "use") return spendInnateSpellUse(character, option.use);
  if (option.kind === "arcanum") return toggleMysticArcanumCast(character, option.level);
  const ledger = getSpellSlotLedger(character);
  if (option.kind === "pact") {
    return togglePactSlot(character, ledger.pactSlots?.used ?? 0);
  }
  const used = ledger.standardSlots.find((slot) => slot.level === option.level)?.used ?? 0;
  return toggleSpellSlot(character, option.level, used);
}

/** The row fields a cast reads to start concentration: the spell's identity, its Spell Owner and whether it concentrates. */
export interface ConcentratingCastSpell {
  name: string;
  source: string;
  ownerKey: string;
  level: number;
  details?: { concentration: boolean };
}

/**
 * The character after a cast: the slot spent (none for a free cantrip), and for a concentration spell the
 * concentration recorded at the level it was cast at. A cantrip's level is its own.
 */
export function applyConcentratingCast(
  character: Character,
  option: CastSlot | null,
  spell: ConcentratingCastSpell,
): Character {
  const spent = option ? applyCast(character, option) : character;
  if (!spell.details?.concentration) return spent;
  return {
    ...spent,
    concentration: startConcentration({
      name: spell.name,
      source: spell.source,
      ownerKey: spell.ownerKey,
      level: option?.level ?? spell.level,
    }),
  };
}

/** The spell fields a cast reads: its level, its attack text and its Rolls. */
export interface CastRollSpell {
  level: number;
  description?: string;
  spellAttack?: string[];
  rolls?: SpellRoll[];
}

/** What the caster adds to a cast's Rolls. */
export interface CastRollOwner {
  /** The character's total level, which picks a cantrip's dice. */
  characterLevel: number;
  /** The spellcasting ability modifier, added where a Roll says so. */
  abilityModifier: number;
  /** The attack bonus of an attack spell's d20. */
  attackBonus: number;
  /** Agonizing Blast: the modifier is added to every Roll of the spell. Set for Eldritch Blast only. */
  agonizingBlast?: boolean;
}

/**
 * One set of dice a cast rolls: a damage, healing or temporary HP pool, e.g. "5d6" or "1d8 + 3". `label` is the
 * alternative it was chosen as, when the spell offers alternatives.
 */
export interface CastRollPool {
  kind: SpellRoll["kind"];
  pool: string;
  type?: string;
  label?: string;
}

/** The d20 a cast rolls for an attack spell, and the pools it rolls, at one cast level. */
export interface CastRollPlan {
  attack: { modifier: number } | null;
  pools: CastRollPool[];
}

/** One alternative a spell's Rolls offer, by its index among them, with the dice it rolls at the cast's levels. */
export interface CastRollAlternative {
  index: number;
  label: string;
  text: string;
}

interface ParsedPool {
  dice: { count: number; sides: number }[];
  modifier: number;
}

/** Rolls without a `choice` are rolled every time; Rolls with one are alternatives, and a cast rolls exactly one. */
type CastRollGroup = { fixed: CastRollPool } | { choices: (CastRollPool & { index: number })[] };

function castRollGroups(spell: CastRollSpell, castLevel: number, owner: CastRollOwner): CastRollGroup[] {
  const groups: CastRollGroup[] = [];
  let choices: (CastRollPool & { index: number })[] | null = null;
  let alternatives = 0;
  for (const roll of spell.rolls ?? []) {
    const pool = poolAt(roll, spell.level, castLevel, owner);
    if (roll.choice === undefined) {
      if (pool !== null) groups.push({ fixed: poolOf(roll, pool) });
      continue;
    }
    if (choices === null) {
      choices = [];
      groups.push({ choices });
    }
    const index = alternatives++;
    if (pool !== null) choices.push({ ...poolOf(roll, pool), index });
  }
  return groups;
}

function poolOf(roll: SpellRoll, pool: string): CastRollPool {
  return {
    kind: roll.kind,
    pool,
    ...(roll.type ? { type: roll.type } : {}),
    ...(roll.choice !== undefined ? { label: roll.choice } : {}),
  };
}

/** The alternatives a spell's Rolls offer at one cast, in the order the spell gives them. */
export function castRollAlternatives(spell: CastRollSpell, castLevel: number, owner: CastRollOwner): CastRollAlternative[] {
  return castRollGroups(spell, castLevel, owner).flatMap((group) =>
    "choices" in group ? group.choices.map((c) => ({ index: c.index, label: c.label ?? "", text: poolText(c) })) : [],
  );
}

/**
 * The Rolls a cast makes at `castLevel`: the attack, if the spell makes one, and each set of dice it rolls. Of a
 * spell's alternatives only the one at `alternative` (its index) is rolled; with none named, the first.
 */
export function planCastRolls(spell: CastRollSpell, castLevel: number, owner: CastRollOwner, alternative?: number): CastRollPlan {
  const attack = makesSpellAttack(spell) ? { modifier: owner.attackBonus } : null;
  const pools: CastRollPool[] = [];
  for (const group of castRollGroups(spell, castLevel, owner)) {
    if ("fixed" in group) {
      pools.push(group.fixed);
      continue;
    }
    const chosen = alternative === undefined ? group.choices[0] : group.choices.find((c) => c.index === alternative);
    if (chosen) pools.push(chosen);
  }
  return { attack, pools };
}

function poolAt(roll: SpellRoll, spellLevel: number, castLevel: number, owner: CastRollOwner): string | null {
  let base = roll.dice;
  if (spellLevel === 0 && roll.cantrip) {
    const level = Object.keys(roll.cantrip)
      .map(Number)
      .filter((scaling) => scaling <= owner.characterLevel)
      .sort((a, b) => b - a)[0];
    if (level === undefined) return null;
    base = roll.cantrip[level];
  }
  let parsed = parseDicePool(base);
  if (!parsed) return null;
  if (roll.perSlot && spellLevel > 0 && castLevel > spellLevel) {
    const steps = Math.floor((castLevel - spellLevel) / roll.perSlot.every);
    const extra = parseDicePool(roll.perSlot.dice);
    if (steps > 0 && extra) parsed = mergePools(parsed, scalePool(extra, steps));
  }
  const addsModifier = roll.addModifier === true || owner.agonizingBlast === true;
  return formatPool({
    dice: parsed.dice,
    modifier: parsed.modifier + (addsModifier ? owner.abilityModifier : 0),
  });
}

function mergePools(a: ParsedPool, b: ParsedPool): ParsedPool {
  const dice = a.dice.map((term) => ({ ...term }));
  for (const term of b.dice) {
    const same = dice.find((existing) => existing.sides === term.sides);
    if (same) same.count += term.count;
    else dice.push({ ...term });
  }
  return { dice, modifier: a.modifier + b.modifier };
}

function scalePool(pool: ParsedPool, times: number): ParsedPool {
  return {
    dice: pool.dice.map((term) => ({ count: term.count * times, sides: term.sides })),
    modifier: pool.modifier * times,
  };
}

function formatPool(pool: ParsedPool): string {
  const terms = pool.dice.map((term) => `${term.count}d${term.sides}`).join(" + ");
  if (pool.modifier === 0) return terms;
  return pool.modifier > 0 ? `${terms} + ${pool.modifier}` : `${terms} - ${-pool.modifier}`;
}

/** One line for the cast sheet: the attack's bonus, then each set of dice, e.g. "+6 to hit · 5d6 fire". */
export function describeCastRolls(spell: CastRollSpell, castLevel: number, owner: CastRollOwner): string {
  const plan = planCastRolls(spell, castLevel, owner);
  const parts: string[] = [];
  if (plan.attack) parts.push(`${formatModifier(plan.attack.modifier)} to hit`);
  parts.push(...castRollParts(spell, castLevel, owner));
  return parts.join(" · ");
}

/** The dice a cast rolls without the attack bonus, e.g. "1d10 fire"; empty when it rolls no dice. */
export function describeCastDamage(spell: CastRollSpell, castLevel: number, owner: CastRollOwner): string {
  return castRollParts(spell, castLevel, owner).join(" · ");
}

/** Each roll group as text; alternatives are joined with "or" in the place of the first of them. */
function castRollParts(spell: CastRollSpell, castLevel: number, owner: CastRollOwner): string[] {
  return castRollGroups(spell, castLevel, owner)
    .map((group) => ("fixed" in group ? poolText(group.fixed) : alternativesText(group.choices)))
    .filter((text) => text !== "");
}

/** "1d8 or 1d12 necrotic": the dice of each alternative, with the type they share once. */
function alternativesText(choices: CastRollPool[]): string {
  if (choices.length === 0) return "";
  const [first] = choices;
  const shareType = choices.every((c) => c.kind === first.kind && c.type === first.type);
  if (!shareType) return choices.map(poolText).join(" or ");
  const dice = choices.map((c) => c.pool).join(" or ");
  return [dice, poolText({ ...first, pool: "" })].filter(Boolean).join(" ");
}

function poolText(pool: CastRollPool): string {
  return [pool.pool, pool.type ?? KIND_WORD[pool.kind]].filter(Boolean).join(" ");
}

const KIND_WORD: Record<SpellRoll["kind"], string> = {
  damage: "",
  healing: "healing",
  tempHp: "temporary HP",
};

/** Where a cast's Rolls are logged from: the spell, the rolling character, and the save shown in the source. */
export interface CastRollOptions {
  name: string;
  characterName?: string;
  /** The save to show in each source, for a cast with no sheet. */
  save?: CastSave | null;
  /** Advantage or Disadvantage for an attack's d20. */
  mode?: D20Mode;
  /** The conditions behind the attack's mode, named after its source. A player's chosen mode has none. */
  causes?: string[];
  /** The index of the spell's alternative Rolls to roll (see `castRollAlternatives`); the first when unset. */
  alternative?: number;
}

/**
 * Publishes a cast's Rolls through the Roll Log seam as one batch. An attack publishes its d20 with a damage
 * follow-up that rolls every damage pool (the first one doubled after a natural 20); the other pools are rolled at once.
 * Rolls spend nothing and change no HP: the caller spends the slot.
 */
export function castSpellRolls(
  spell: CastRollSpell,
  castLevel: number,
  owner: CastRollOwner,
  options: CastRollOptions,
  rollAndPublish: RollAndPublish,
  random?: RandomSource,
): void {
  const plan = planCastRolls(spell, castLevel, owner, options.alternative);
  const mode = options.mode ?? "none";
  const saveText = options.save ? ` · DC ${options.save.dc} ${options.save.ability} save` : "";
  const sourceOf = (pool: CastRollPool) => {
    const word = pool.kind === "damage" ? [pool.type, "damage"].filter(Boolean).join(" ") : KIND_WORD[pool.kind];
    return `${options.name} · ${[word, pool.label].filter(Boolean).join(" · ")}${saveText}`;
  };
  // A natural 20 doubles the first pool only: a later pool of the same spell (Acid Arrow's delayed damage, the
  // explosion of Ice Knife) is a separate effect and rolls normally.
  const rollPools = (pools: CastRollPool[], seamRandom: RandomSource, doubleFirst: boolean): RollLogEntryInput[] =>
    pools.map((pool, index) => {
      const critical = doubleFirst && index === 0;
      return {
        roll: rollDamage(pool.pool, { critical }, random ?? seamRandom),
        source: sourceOf(pool),
        characterName: options.characterName,
        critical,
      };
    });

  if (!plan.attack) {
    if (plan.pools.length === 0) return;
    rollAndPublish((seam) => rollPools(plan.pools, seam, false));
    return;
  }

  const damage = plan.pools.filter((pool) => pool.kind === "damage");
  const atOnce = plan.pools.filter((pool) => pool.kind !== "damage");
  const attackBonus = plan.attack.modifier;
  rollAndPublish((seam) => {
    const roll = rollD20(attackBonus, mode, random ?? seam);
    const critical = isNatural20(roll);
    const attackEntry: RollLogEntryInput = {
      roll,
      source: sourceWithCauses(`${options.name} attack`, options.causes),
      characterName: options.characterName,
      d20Mode: mode,
      followUp:
        damage.length > 0
          ? {
              label: critical ? "Roll critical damage" : "Roll damage",
              onPress: () => {
                rollAndPublish((seamDamage) => rollPools(damage, seamDamage, critical));
              },
            }
          : undefined,
    };
    return [attackEntry, ...rollPools(atOnce, seam, false)];
  });
}

function ordinal(level: number): string {
  if (level === 1) return "1st";
  if (level === 2) return "2nd";
  if (level === 3) return "3rd";
  return `${level}th`;
}
