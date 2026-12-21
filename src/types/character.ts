export type AbilityKey = "str" | "dex" | "con" | "int" | "wis" | "cha";

/** The Creation Steps of the Creation Flow, by id. */
export type CreationStepId =
  | "class"
  | "subclass"
  | "race"
  | "subrace"
  | "background"
  | "abilities"
  | "classChoices"
  | "asiFeats"
  | "spells"
  | "equipment"
  | "details"
  | "review";

/**
 * The Creation Steps of the Creation Flow, in the order the flow walks them. Lives here, in a leaf module,
 * so save loading (`migrateCharacter`) can validate a progress record without pulling in the rules modules.
 */
export const CREATION_STEP_ORDER: readonly CreationStepId[] = [
  "class",
  "subclass",
  "race",
  "subrace",
  "background",
  "abilities",
  "classChoices",
  "asiFeats",
  "spells",
  "equipment",
  "details",
  "review",
];

/**
 * Where a draft sits in the Creation Flow. Absent means the character is finished, so a save from the
 * old builder carries no record and counts as finished without a rewrite.
 */
export interface CreationProgress {
  currentStep: CreationStepId;
  /**
   * The steps an earlier step's change released picks from, marked as needing attention until each is
   * finished again. Absent on saves made before it existed.
   */
  needsAttention?: CreationStepId[];
  /**
   * True while a finished Character is reopened in Edit Build: the attention marks ride in this record, but the
   * Character stays finished (its sheet stays reachable and the flow shows every step as reachable).
   */
  editBuild?: boolean;
}

export interface AbilityScores {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

/** One Rolled Abilities result: four d6 with the lowest marked dropped, and the total of the other three. */
export interface RolledAbilityResult {
  dice: { sides: number; face: number; dropped: boolean }[];
  droppedIndex: number;
  total: number;
}

export interface CharacterClass {
  className: string;
  source: string;
  level: number;
  subclassName?: string;
  subclass?: string;
  subclassSource?: string;
}

export interface SkillChoiceEntry {
  id: string;
  origin: "race" | "class" | "background";
  choose: number;
  from: string[];
  picked: string[];
}

export interface RuleChoiceEntry {
  /** Stable identity of the choice: source__race__subrace__trait. */
  id: string;
  /** The trait that grants the choice, so consumers need not parse the id. */
  trait: string;
  /** "feat" and "background" are only ever offered for Proficiency Choices, which are stored outside ruleChoices. */
  origin: "race" | "background" | "class" | "subclass" | "feat";
  choose: number;
  from: string[];
  picked: string[];
}

export interface ClassChoice {
  id: string;
  classId: string;
  classLevel: number;
  kind: "subclass" | "feat" | "expertise" | "asi" | "fightingStyle" | "invocation" | "metamagic";
  value?: string;
  featName?: string;
  featSource?: string;
  asi?: Record<string, number>;
}

export interface RitualBookEntry {
  name: string;
  source: string;
  level: number;
  isStarting?: boolean;
}

export interface KnownSpell {
  name: string;
  source: string;
  ownerKey: string; // `${className}__${source}`
  className?: string; // Legacy display/ownership hint, retained during migration.
  ability?: AbilityKey;
}

export interface LegacyKnownSpell {
  name: string;
  source: string;
  className?: string;
  ownerKey?: string;
  ability?: AbilityKey;
}

export interface AsiSelection {
  level: number;
  className?: string;
  classLevel?: number;
  type: "asi" | "feat";
  asi?: Record<string, number>;
  featName?: string;
  featSource?: string;
  featAbility?: AbilityKey;
}

export type ArmorCategory = "light" | "medium" | "heavy" | "shield";

export interface InventoryItem {
  id: string;
  name: string;
  source: string;
  quantity: number;
  isEquipped: boolean;
  weight?: number | null;
  cost?: string | null;
  damage?: string | null;
  damageType?: string | null;
  range?: string | null;
  ac?: number | null;
  description?: string;
  isCustom?: boolean;
  infusedWith?: string;
  isInfused?: boolean;
  rarity?: string;
  attunement?: boolean | string;
  isAttuned?: boolean;
  bonusWeapon?: number;
  bonusAc?: number;
  itemCategory?: string;
  /** Copied from the catalog record's type. Absent on legacy items and on items that are not armor or shields. */
  armorCategory?: ArmorCategory;
}

/**
 * The player's picks for the first class's starting equipment. `options` holds the option letter taken in each
 * choice slot, by slot index. `items` holds the item names chosen for each generic entry, by the entry's address
 * (see `startingEquipmentEntryKey`). The picks belong to the class named by `className` and `source`.
 */
export interface StartingEquipmentPicks {
  className: string;
  source: string;
  options: Record<string, string>;
  items: Record<string, string[]>;
}

export interface ResourceCounter {
  id: string;
  name: string;
  current: number;
  max: number;
  resetOn: "short" | "long";
}

export interface ActiveWildShape {
  name: string;
  source: string;
  currentHp: number;
  maxHp: number;
  ac: number;
  /** Temporary HP held by the form. Absent on saves from before it existed, which counts as 0. */
  tempHp?: number;
}

export interface Character {
  id: string;
  name: string;
  folderId: string | null;
  gender: string;
  alignment: string;
  faction: {
    name: string;
    rank: string;
    renown: string;
    notes: string;
  };
  avatarUri: string | null;
  createdAt: number;
  updatedAt: number;

  /**
   * Creation Flow progress of a draft. Absent means the character is finished: old saves need no
   * rewrite, and `migrateCharacter` keeps that true.
   */
  creationProgress?: CreationProgress;

  // Builder settings
  abilityMethod: "pointBuy" | "standardArray" | "manual" | "rolled";
  baseAbilityScores: AbilityScores;
  standardArrayPicks?: Partial<Record<AbilityKey, number>>;
  /** The six Rolled Abilities results of the latest roll, in roll order. Absent until the player rolls. */
  rolledAbilities?: RolledAbilityResult[];
  /** Rolled Abilities placements: each ability's assigned index into `rolledAbilities`. */
  rolledAbilityPicks?: Partial<Record<AbilityKey, number>>;
  skillChoices?: SkillChoiceEntry[];
  ruleChoices?: RuleChoiceEntry[];
  /**
   * The player's picks of racial ability increases. A pick of an Increase Choice carries that choice's id; a pick of the
   * Flexible Increases carries none. Derived into `racialAbilityBonuses` with the Fixed Increases.
   */
  racialChoiceBonus?: { key: AbilityKey; amount: number; choiceId?: string }[];
  /** The Size Choice: one of the sizes the held race or lineage lists. Absent until picked, and released when that record stops listing it. */
  sizeChoice?: string;
  /**
   * Origin Customization ability swaps: each reassigned ability increase of the held race or subrace, keyed by its slot id,
   * to the ability it moved to. A swap equal to the race's own is never stored. Kept, not applied, while the rule is unavailable.
   */
  originAbilitySwaps?: Record<string, AbilityKey>;
  classChoices?: ClassChoice[];
  needsReview?: string[];
  customLineage: boolean;
  lineageReplacement: string | null; // "Dhampir" | "Hexblood" | "Reborn" | null
  race: {
    name: string;
    source: string;
    subraceName?: string;
    subraceSource?: string;
  } | null;
  racialAbilityBonuses: Record<string, number>;
  background: {
    name: string;
    source: string;
    isCustom?: boolean;
    customName?: string;
    customFeatureName?: string;
    customFeatureDesc?: string;
  } | null;
  startingOption: "equipment" | "gold";
  startingGrantsApplied?: boolean;
  startingGrantedGold?: number;
  /** The player's starting equipment picks for the first class. Absent on saves made before they existed. */
  startingEquipmentPicks?: StartingEquipmentPicks;
  backgroundGrantsApplied?: boolean;
  /** Legacy: saved by older builds and no longer written or read. The Proficiency Sheet derives languages. */
  languages?: string[];
  // Added Proficiencies: tools and languages the player records by hand (GLOSSARY).
  addedTools?: string[];
  addedLanguages?: string[];
  chosenLanguages?: {
    race?: string[];
    background?: string[];
  };
  chosenTools?: {
    race?: string[];
    background?: string[];
    class?: string[];
  };
  optionalFeatureReplacements?: Record<string, boolean>;
  /**
   * Picks made for Proficiency Choices (ADR 0015), keyed by the choice's Proficiency Grant id. Never
   * rewritten into or out of the race, background and class buckets above; released by the reconciler
   * when the grant no longer applies.
   */
  proficiencyPicks?: Record<string, string[]>;
  multiclassProficiencies?: {
    className: string;
    armor?: string[];
    weapons?: string[];
    tools?: string[];
    skills?: string;
  }[];
  classes: CharacterClass[];
  chosenSkills: string[];
  chosenExpertise: string[];
  asiSelections: AsiSelection[];
  originFeats?: AsiSelection[];

  // Combat & Stats
  currentHp: number;
  maxHpOverride: number | null;
  /**
   * The die face a rolled class level rolled, keyed by `className__level`; `maxHp` adds the current
   * Constitution modifier to it. A level without a record uses the fixed average, so saves made
   * before this field existed keep their HP.
   */
  rolledHitPoints?: Record<string, number>;
  tempHp: number;
  conditions: string[];
  /** The ongoing effect the Character concentrates on. No `name` means it was picked by hand, with no spell. */
  concentration?: { name?: string; source?: string; ownerKey?: string; level?: number } | null;
  usedHitDice: Record<string, number>;
  deathSaves: {
    successes: number;
    failures: number;
  };

  // Spells
  knownSpells?: (KnownSpell | LegacyKnownSpell)[];
  preparedSpells?: string[]; // `${name}__${source}__${ownerKey}` (legacy keys migrated on load)
  subclassSpellSwaps?: Record<string, string>;
  ritualBook?: RitualBookEntry[];
  mysticArcanumSpent?: Record<number, boolean>;
  usedSpellSlots: Record<number, number>;
  pactSlotsUsed?: number;
  usedPactSlots?: number; // Legacy alias, preserved for old tabs until their migration.
  sorceryPointsUsed: number;
  chosenMetamagic: string[];

  // Inventory
  items: InventoryItem[];
  pouch: {
    cp: number;
    sp: number;
    ep: number;
    gp: number;
    pp: number;
  };
  useWeightLimit: boolean;

  // Feature resources
  resourceCounters: Record<string, ResourceCounter>;
  favoriteWildShapes?: string[];
  activeWildShape?: ActiveWildShape | null;
  activeInfusions?: { infusionName: string; targetItemId?: string; targetItemName?: string }[];

  // Journal
  description: string;
  backstory: string;
  personalityTraits: string;
  ideals: string;
  bonds: string;
  flaws: string;
  notes: string;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: number;
  /** Set by renames, moves and the moves a parent's deletion makes; absent on older folders (read with folderUpdatedAt). */
  updatedAt?: number;
  /** The folder this one sits in; absent or null reads as top-level. */
  parentId?: string | null;
  collapsed?: boolean;
}
