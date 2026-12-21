import type { InitiativeBonus, ProficiencyGrant } from "./proficiency.ts";
import type { StartingEquipmentSlot } from "./startingEquipment.ts";

export interface RuleChoiceModel {
  /** How many options the player must pick. */
  pick: number;
  /** Character level at which the choice becomes available. */
  level: number;
  /** Set when the chosen option's effect only applies from a later level. */
  effectLevel?: number;
  /** The feature this choice replaces, when the source data marks one. */
  replaces?: string;
  options: { name: string; description: string }[];
}

export interface TraitModel {
  name: string;
  description: string;
  /** Present when this trait grants a pick from a fixed set of options. */
  choice?: RuleChoiceModel;
  /** The Initiative Bonus the trait's prose gives, or from its override (ADR 0016). */
  initiativeBonus?: InitiativeBonus;
}

/** An Increase Choice: the player places `amount` on each of `count` scores taken from `from` (ADR 0019). */
export interface AbilityScoreChoice {
  from: string[];
  count: number;
  amount: number;
}

export interface RaceModel {
  name: string;
  source: string;
  size: string[];
  speed: {
    walk: number;
    fly?: number;
    swim?: number;
    climb?: number;
    burrow?: number;
  };
  /** Fixed Increases only. The choice the record leaves to the player is in `abilityScoreChoices`. */
  abilityScoreIncrease: Record<string, number>[];
  /** The Increase Choices the record states. Absent when it states none. */
  abilityScoreChoices?: AbilityScoreChoice[];
  darkvision: number | null;
  traits: TraitModel[];
  languages: string[];
  subraces: SubraceModel[];
  description: string;
  rawEntries?: any[];
  /** Proficiency Grants from the race's structured proficiency fields. */
  grants?: ProficiencyGrant[];
  /** The spells the race grants, as the source gives them (ADR 0017). Absent when it grants none. */
  additionalSpells?: AdditionalSpells[];
}

export interface SubraceModel {
  /** Proficiency Grants the subrace's structured proficiency entries give. Absent when it gives none. */
  grants?: ProficiencyGrant[];
  /** The spells the subrace grants, as the source gives them (ADR 0017). Absent when it grants none. */
  additionalSpells?: AdditionalSpells[];
  name: string;
  /** True when this subrace is a rules variant of its ancestry. */
  isVariant: boolean;
  source: string;
  raceName: string;
  raceSource: string;
  /** Fixed Increases only. The choice the record leaves to the player is in `abilityScoreChoices`. */
  abilityScoreIncrease: Record<string, number>[];
  /** The Increase Choices the record states. Absent when it states none. */
  abilityScoreChoices?: AbilityScoreChoice[];
  /** Set when the record replaces its race's ability score increases rather than adding to them (ADR 0019). */
  replacesRaceAbilityScores?: true;
  darkvision: number | null;
  traits: TraitModel[];
  description: string;
  rawEntries?: any[];
}

/**
 * One option a feature lets the player pick. `source` is the book it is printed in, and `level` the level
 * its option feature is gained at. `grants` are the Proficiency Grants of the option's own text: they
 * apply only while the parent's pick names this option.
 */
export interface ChoiceOption {
  name: string;
  description: string;
  source?: string;
  level?: number;
  grants?: ProficiencyGrant[];
}

/** A pick from a fixed set of options a feature grants. `from` is the raw filter for cantrip-style lists. */
export interface FeatureChoice {
  pick: number;
  options?: ChoiceOption[];
  from?: { filter: string; count?: number };
}

export interface ClassFeatureModel {
  name: string;
  level: number;
  description: string;
  isOptional?: boolean;
  /** Present when the feature's raw `options` entry resolves to its option features. */
  choices?: FeatureChoice;
  /** Proficiency Grants extracted from the feature's prose, or from its override. */
  grants?: ProficiencyGrant[];
  /** The Initiative Bonus the feature's prose gives, or from its override (ADR 0016). */
  initiativeBonus?: InitiativeBonus;
}

/**
 * One spell grant of a subclass, feat, race or background, as the source gives it. `ability` is the casting ability: a fixed
 * key, `inherit` (the ability the feat's increase raised) or a `choose` list. A `choose` object inside a spell list is a pick.
 */
export interface AdditionalSpells {
  name?: string;
  ability?: string | { choose: string[] };
  /** Always-prepared spells, keyed by character level, `_`, or `sN` (a spell slot level). Each key holds names, `daily` or `will` groups, or picks. */
  prepared?: Record<string, any>;
  /** Per spell level: a list of spell names, or a `_` list of `choose` filters (cantrip lists). */
  known?: Record<string, any>;
  expanded?: Record<string, any>;
  innate?: Record<string, any>;
  /** The Rule Choice option this grant waits on: the grant is read only while the player picked it. Set by a reviewed gate. */
  gatedBy?: { choiceId: string; option: string };
  /** The level each named spell is cast at where the source's `#N` suffix gives one, keyed by the lower-case spell name. */
  castLevels?: Record<string, number>;
  /** A short note the reviewed corrections give a named spell, keyed by the lower-case spell name (for example "self only"). */
  notes?: Record<string, string>;
}

export interface SubclassModel {
  name: string;
  shortName: string;
  source: string;
  className: string;
  classSource: string;
  spellcastingAbility?: string;
  /** Cantrips the subclass adds at each class level (index 0 is level 1). Present for the Eldritch Knight and Arcane Trickster. */
  cantripsKnown?: number[];
  /** Spells the subclass adds to its known spells at each class level (index 0 is level 1). */
  spellsKnown?: number[];
  features: ClassFeatureModel[];
  additionalSpells?: AdditionalSpells[];
  /** Present when the additional spells grant a pick between named options, lifted from them. */
  spellChoice?: FeatureChoice;
  description: string;
}

export interface ClassModel {
  name: string;
  source: string;
  hitDie: string;
  primaryAbility: string[];
  savingThrows: string[];
  armorProficiencies: string[];
  weaponProficiencies: string[];
  toolProficiencies: string[];
  skillProficiencies: {
    choose: number;
    from: string[];
  };
  spellcasting?: {
    ability: string;
    progression: string;
    preparedSpells?: string;
    /** Cantrips known at each class level (index 0 is level 1). Absent when the class states no cantrip progression. */
    cantripsKnown?: number[];
    /** Spells known at each class level. Absent for a class that learns a fixed spellbook instead (the Wizard). */
    spellsKnown?: number[];
    /** Spells the class adds to its spellbook at each class level, the Wizard's rule. Absent for other classes. */
    spellbookSpellsGained?: number[];
  } | null;
  /** The starting equipment slots, in printed order. Absent for a class whose record carries none. */
  startingEquipment?: StartingEquipmentSlot[];
  features: ClassFeatureModel[];
  subclasses: SubclassModel[];
  /** Proficiency Grants from the class's starting proficiencies (the "Starting Proficiencies" grant owner). */
  grants?: ProficiencyGrant[];
  multiclassing?: {
    requirements?: Record<string, number>;
    proficienciesGained?: {
      armor?: string[];
      weapons?: string[];
      tools?: string[];
      skills?: any;
    };
  };
  description: string;
}

export interface FeatModel {
  name: string;
  source: string;
  prerequisite: string | null;
  /** Fixed Increases only. The choice the record leaves to the player is in `abilityScoreChoices`. */
  abilityScoreIncrease: Record<string, number>[] | null;
  /** The Increase Choices the record states. Absent when it states none. */
  abilityScoreChoices?: AbilityScoreChoice[];
  description: string;
  rawEntries?: any[];
  /** Proficiency Grants extracted from the feat's prose, or from its override. */
  grants?: ProficiencyGrant[];
  /** The Initiative Bonus the feat's prose gives, or from its override (ADR 0016). */
  initiativeBonus?: InitiativeBonus;
  /** The spells the feat grants, as the source gives them (ADR 0017). Absent when it grants none. */
  additionalSpells?: AdditionalSpells[];
}

export interface OptionFeatureModel {
  name: string;
  source: string;
  category: string;
  featureType: string[];
  prerequisite: string | null;
  description: string;
  rawEntries?: any[];
  /** Set on a record that carries replicable-item tables; the app does not offer it as a selectable option. */
  isUmbrella?: boolean;
}

export interface BackgroundModel {
  name: string;
  source: string;
  skillProficiencies: string[];
  toolProficiencies: string[];
  languages: string[];
  /** Proficiency Grants from the background's structured proficiency fields. */
  grants?: ProficiencyGrant[];
  startingEquipment: string[];
  feature: {
    name: string;
    description: string;
  } | null;
  characteristics: {
    personalityTraits?: { roll: string; text: string }[];
    ideals?: { roll: string; text: string }[];
    bonds?: { roll: string; text: string }[];
    flaws?: { roll: string; text: string }[];
  };
  description: string;
  rawEntries?: any[];
  /** The expanded spell lists the background adds to a class's list, as the source gives them (ADR 0017). Absent when none. */
  additionalSpells?: AdditionalSpells[];
}

export interface ItemModel {
  name: string;
  source: string;
  type: string;
  itemCategory: string;
  rarity: string;
  attunement: boolean | string;
  cost: string | null;
  weight: number | null;
  damage: string | null;
  damageType: string | null;
  range: string | null;
  properties: string[];
  ac: number | null;
  strengthRequirement: number | null;
  stealthDisadvantage: boolean;
  description: string;
  rawEntries?: any[];
  bonusWeapon?: number;
  bonusAc?: number;
  /** Set on base weapons only: the simple or martial category the source data gives them. */
  weaponCategory?: "simple" | "martial";
  /** The name the SRD gives this record, when the source marks it as an SRD record under another name. */
  srdName?: string;
}

export interface SpellClassVariantModel {
  name: string;
  source: string;
  definedInSource: string;
}

export interface SpellModel {
  name: string;
  source: string;
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: {
    verbal: boolean;
    somatic: boolean;
    material: boolean | string;
  };
  componentsString: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  classes: string[];
  classVariants?: SpellClassVariantModel[];
  subclasses: string[];
  damageTypes: string[];
  savingThrows: string[];
  description: string;
  higherLevels: string | null;
  /** The kinds of attack roll the spell needs, as the source names them: "M" melee, "R" ranged, "O" other. Absent when none. */
  spellAttack?: string[];
  /** The dice the spell rolls: damage, healing and temporary hit points. Absent when it rolls none. */
  rolls?: SpellRoll[];
  /** The name the SRD gives this record, when the source marks it as an SRD record under another name. */
  srdName?: string;
  rawEntries?: any[];
}

/** One dice roll a spell makes, read from the source's tags (ADR 0028). */
export interface SpellRoll {
  kind: "damage" | "healing" | "tempHp";
  /** The base dice, "8d6" or "1d4 + 1". */
  dice: string;
  /** The damage type, e.g. "fire", when the text names exactly one. */
  type?: string;
  /** Extra dice for every `every` slot levels above the spell's level. */
  perSlot?: { dice: string; every: number };
  /** Character level to dice, for a cantrip whose dice scale. */
  cantrip?: Record<number, string>;
  /** The text adds the spellcasting ability modifier. */
  addModifier?: boolean;
  /**
   * Rolls of one spell that carry a `choice` are alternatives: the cast rolls exactly one of them. The label says
   * when each applies, e.g. "Target missing HP".
   */
  choice?: string;
}

export interface BeastActionModel {
  name: string;
  description: string;
  attackBonus?: number;
  damageDice?: string;
  damageType?: string;
}

export interface BeastTraitModel {
  name: string;
  description: string;
}

export interface BeastModel {
  name: string;
  source: string;
  size: string; // "Tiny" | "Small" | "Medium" | "Large" | "Huge" | "Gargantuan"
  type: "beast" | "elemental";
  cr: string;
  crNumeric: number;
  ac: number;
  hp: {
    average: number;
    formula: string;
  };
  speed: {
    walk?: number;
    swim?: number;
    fly?: number;
    climb?: number;
    burrow?: number;
  };
  abilities: {
    str: number;
    dex: number;
    con: number;
    int: number;
    wis: number;
    cha: number;
  };
  senses?: string[];
  passivePerception?: number;
  skills?: Record<string, number>;
  traits?: BeastTraitModel[];
  actions?: BeastActionModel[];
  isElementalWildShape?: boolean;
}

export interface BookModel {
  name: string;
  id: string;
  source?: string;
  group?: string;
  published?: string;
  author?: string;
}

export interface ToolsClient {
  fetchJson<T>(endpoint: string, forceNetwork?: boolean): Promise<T>;
}

