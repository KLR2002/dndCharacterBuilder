import type { SpellModel, SpellRoll, ToolsClient } from "../types/models.ts";
import { resolveAllCopies } from "../parser/copy-resolver.ts";
import { renderEntries } from "../parser/entry-renderer.ts";
import { cleanTags } from "../parser/tag-cleaner.ts";
import { SCHOOL_MAP } from "../parser/spell-schools.ts";
import { srdNameOf } from "../parser/srd-name.ts";
import { SPELL_ROLL_OVERRIDES, type SpellRollOverride } from "../overrides/spell-rolls.ts";

/** The spell records of every source in the 5e.tools index, copies resolved, as the raw file gives them. */
export async function fetchResolvedSpells(client: ToolsClient): Promise<any[]> {
  console.log("  → Fetching spell index from data/spells/index.json...");
  const spellIndex = await client.fetchJson<Record<string, string>>("data/spells/index.json");

  const allRawSpells: any[] = [];

  for (const [sourceKey, fileName] of Object.entries(spellIndex)) {
    console.log(`  → Fetching spells for ${sourceKey} (${fileName})...`);
    try {
      const fileData = await client.fetchJson<{ spell?: any[] }>(`data/spells/${fileName}`);
      if (Array.isArray(fileData.spell)) {
        allRawSpells.push(...fileData.spell);
      }
    } catch (err: any) {
      console.warn(`[WARN] Failed to fetch ${fileName}: ${err.message}`);
    }
  }

  return resolveAllCopies(allRawSpells);
}

export async function scrapeSpells(client: ToolsClient): Promise<SpellModel[]> {
  const resolved = await fetchResolvedSpells(client);

  console.log("  → Fetching spell class sources from data/spells/sources.json...");
  let spellSources: Record<string, Record<string, any>> = {};
  try {
    spellSources = await client.fetchJson<Record<string, Record<string, any>>>("data/spells/sources.json");
  } catch (err: any) {
    console.warn(`[WARN] Could not fetch spell sources: ${err.message}`);
  }

  const spells: SpellModel[] = [];
  const seen = new Set<string>();

  for (const raw of resolved) {
    const key = `${raw.name.toLowerCase()}__${(raw.source || "").toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const school = SCHOOL_MAP[raw.school] || raw.school || "Universal";

    // Casting Time
    const castingTime = formatCastingTime(raw.time);

    // Range
    const range = formatRange(raw.range);

    // Components
    const components = formatComponents(raw.components);

    // Duration
    const durationInfo = formatDuration(raw.duration);

    // Ritual
    const ritual = Boolean(raw.meta?.ritual);

    // Classes & Subclasses lookup from sources.json
    const sourceBucket = spellSources[raw.source] || {};
    const spellInfo = sourceBucket[raw.name] || {};

    const classes: string[] = [];
    const classVariants: { name: string; source: string; definedInSource: string }[] = [];

    const addClass = (name: string) => {
      if (!classes.includes(name)) classes.push(name);
    };

    const addVariant = (name: string, source: string, definedInSource: string) => {
      if (
        !classVariants.some(
          (v) => v.name === name && v.definedInSource === definedInSource
        )
      ) {
        classVariants.push({ name, source, definedInSource });
      }
    };

    if (Array.isArray(spellInfo.class)) {
      for (const c of spellInfo.class) {
        if (!c.name) continue;
        const definedIn = c.source || raw.source;
        if (definedIn === raw.source) {
          addClass(c.name);
        } else {
          addVariant(c.name, raw.source, definedIn);
        }
      }
    }

    if (Array.isArray(spellInfo.classVariant)) {
      for (const cv of spellInfo.classVariant) {
        if (!cv.name) continue;
        const definedIn = cv.definedInSource || raw.source;
        if (definedIn === raw.source) {
          addClass(cv.name);
        } else {
          addVariant(cv.name, cv.source || raw.source, definedIn);
        }
      }
    }

    const subclasses: string[] = [];
    if (Array.isArray(spellInfo.subclass)) {
      for (const sc of spellInfo.subclass) {
        if (sc.name) subclasses.push(sc.name);
        else if (sc.subclass?.name) subclasses.push(sc.subclass.name);
      }
    }

    const spellAttack = spellAttackOf(raw);
    const rolls = spellRollsOf(raw);
    const srdName = srdNameOf(raw);

    // Higher Levels description
    let higherLevels: string | null = null;
    if (Array.isArray(raw.entriesHigherLevel)) {
      higherLevels = renderEntries(raw.entriesHigherLevel, "markdown");
    }

    spells.push({
      name: cleanTags(raw.name, "plain"),
      source: raw.source,
      level: raw.level ?? 0,
      school,
      castingTime,
      range,
      components: components.structured,
      componentsString: components.text,
      duration: durationInfo.text,
      concentration: durationInfo.concentration,
      ritual,
      classes: [...new Set(classes)].sort(),
      ...(classVariants.length > 0 ? { classVariants } : {}),
      subclasses: [...new Set(subclasses)].sort(),
      damageTypes: Array.isArray(raw.damageInflict) ? raw.damageInflict : [],
      savingThrows: Array.isArray(raw.savingThrow) ? raw.savingThrow : [],
      description: renderEntries(raw.entries, "markdown"),
      higherLevels,
      ...(spellAttack ? { spellAttack } : {}),
      ...(rolls ? { rolls } : {}),
      ...(srdName ? { srdName } : {}),
      rawEntries: raw.entries,
    });
  }

  // Sort by level then name
  spells.sort((a, b) => {
    if (a.level !== b.level) return a.level - b.level;
    return a.name.localeCompare(b.name);
  });

  return spells;
}

const DAMAGE_TYPES = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
const DAMAGE_TYPE_ALTERNATION = DAMAGE_TYPES.join("|");
const TAG_PATTERN = /\{@(damage|dice|scaledamage|scaledice) ([^}]*)\}/g;
const MODIFIER_AFTER = /^\s*(?:\+|plus)\s+your spellcasting ability modifier/i;
const SPELLCASTING_MOD = /\{\{spellcasting_mod\}\}/g;
/** A sentence about gaining or restoring hit points. A dice tag in a healing spell counts only inside one. */
const HEALING_SENTENCE = /\b(regain\w*|restor\w*|heal\w*|hit points?)\b/i;

/** The dice a raw spell rolls (ADR 0028), or undefined when it rolls none. A reviewed override for the spell replaces them. */
export function spellRollsOf(raw: any, overrides: SpellRollOverride[] = SPELL_ROLL_OVERRIDES): SpellRoll[] | undefined {
  const override = overrides.find((o) => spellKey(o.name, o.source) === spellKey(cleanTags(raw.name, "plain"), raw.source));
  if (override) return override.rolls.length > 0 ? structuredClone(override.rolls) : undefined;

  const rolls = raw.scalingLevelDice ? cantripRolls(raw.scalingLevelDice) : entryRolls(raw);
  applyUpcasts(rolls, raw.entriesHigherLevel);
  return rolls.length > 0 ? rolls : undefined;
}

/** Every string of a text tree, in reading order. */
function textStrings(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") out.push(node);
  else if (Array.isArray(node)) for (const child of node) textStrings(child, out);
  else if (node && typeof node === "object") for (const child of Object.values(node)) textStrings(child, out);
  return out;
}

/** The sentence of one string that holds the span from `start` to `end`. */
function sentenceAround(text: string, start: number, end: number): string {
  const before = text.lastIndexOf(". ", start);
  const after = text.indexOf(". ", end);
  return text.slice(before === -1 ? 0 : before + 2, after === -1 ? text.length : after + 1);
}

function damageTypeWord(word: string): string | undefined {
  const lower = word.toLowerCase();
  return DAMAGE_TYPES.includes(lower) ? lower : undefined;
}

/** The damage type of a roll: the word right after its tag, else the one type the sentence names. */
function damageTypeAt(text: string, index: number, end: number): string | undefined {
  const immediate = /^\s+([A-Za-z]+)\s+damage/.exec(text.slice(end));
  if (immediate) return damageTypeWord(immediate[1]);
  const named = new Set<string>();
  const sentence = sentenceAround(text, index, end);
  for (const match of sentence.matchAll(new RegExp(`\\b(${DAMAGE_TYPE_ALTERNATION})\\s+damage\\b`, "gi"))) {
    named.add(match[1].toLowerCase());
  }
  return named.size === 1 ? [...named][0] : undefined;
}

/** The rolls a spell's own text tags: damage, and healing or temporary HP dice on a spell the source tags as one (HL, THP). */
function entryRolls(raw: any): SpellRoll[] {
  const tags: string[] = Array.isArray(raw.miscTags) ? raw.miscTags : [];
  const healing = tags.includes("HL");
  const tempHp = tags.includes("THP");
  const rolls: SpellRoll[] = [];
  const seen = new Set<string>();

  for (const text of textStrings(raw.entries)) {
    for (const match of text.matchAll(TAG_PATTERN)) {
      const tag = match[1];
      const body = match[2];
      if (tag !== "damage" && tag !== "dice") continue;
      const dice = body.split("|")[0].trim();
      const end = match.index + match[0].length;

      const sentence = sentenceAround(text, match.index, end);
      let kind: SpellRoll["kind"] | undefined;
      if (tag === "damage") kind = "damage";
      else if (healing) {
        if (HEALING_SENTENCE.test(sentence)) kind = tempHp && /temporary/i.test(sentence) ? "tempHp" : "healing";
      } else if (tempHp) kind = "tempHp";
      if (!kind) continue;

      const type = kind === "damage" ? damageTypeAt(text, match.index, end) : undefined;
      const key = `${kind}|${type ?? ""}|${dice}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const roll: SpellRoll = { kind, dice };
      if (type) roll.type = type;
      if (MODIFIER_AFTER.test(text.slice(end))) roll.addModifier = true;
      rolls.push(roll);
    }
  }
  return rolls;
}

/** Cantrip rolls from the source's scaling table: one roll per set, dice by character level. */
function cantripRolls(scaling: any): SpellRoll[] {
  const sets: any[] = Array.isArray(scaling) ? scaling : [scaling];
  const rolls: SpellRoll[] = [];
  for (const set of sets) {
    const cantrip: Record<number, string> = {};
    let addModifier = false;
    for (const [level, text] of Object.entries<string>(set.scaling ?? {})) {
      if (String(text).includes("{{spellcasting_mod}}")) addModifier = true;
      const dice = String(text).replace(/\s*\+\s*\{\{spellcasting_mod\}\}/g, "").replace(SPELLCASTING_MOD, "").trim();
      if (dice) cantrip[Number(level)] = dice;
    }
    const levels = Object.keys(cantrip).map(Number).sort((a, b) => a - b);
    if (levels.length === 0) continue;

    const roll: SpellRoll = { kind: "damage", dice: cantrip[levels[0]] };
    const type = damageTypeFromLabel(String(set.label ?? ""));
    if (type) roll.type = type;
    roll.cantrip = cantrip;
    if (addModifier) roll.addModifier = true;
    rolls.push(roll);
  }
  return rolls;
}

function damageTypeFromLabel(label: string): string | undefined {
  const match = new RegExp(`\\b(${DAMAGE_TYPE_ALTERNATION})\\b`, "i").exec(label);
  return match ? damageTypeWord(match[1]) : undefined;
}

/**
 * Upcast growth from `entriesHigherLevel`. Each tag grows the first roll whose dice it names and that has no growth yet:
 * damage for a scaled damage tag, healing or temporary HP for a scaled dice tag. A tag may name several bases with `;`.
 */
function applyUpcasts(rolls: SpellRoll[], higherLevel: unknown): void {
  for (const text of textStrings(higherLevel)) {
    for (const match of text.matchAll(TAG_PATTERN)) {
      const tag = match[1];
      const body = match[2];
      if (tag !== "scaledamage" && tag !== "scaledice") continue;
      const [bases, range, increase] = body.split("|").map((part) => part.trim());
      if (!bases || !range || !increase) continue;
      const every = stepOf(range);
      if (every === undefined) continue;
      const kinds: SpellRoll["kind"][] = tag === "scaledamage" ? ["damage"] : ["healing", "tempHp"];
      for (const base of bases.split(";").map((part) => part.trim())) {
        const roll = rolls.find((r) => r.dice === base && kinds.includes(r.kind) && !r.perSlot);
        if (roll) roll.perSlot = { dice: increase, every };
      }
    }
  }
}

/** The slot levels between one upcast step and the next: 1 for a range ("3-9"), the gap of a list ("2,4,6,8" gives 2). */
function stepOf(range: string): number | undefined {
  if (range.includes("-")) return 1;
  const levels = range.split(",").map(Number);
  const step = levels.length > 1 ? levels[1] - levels[0] : 1;
  return Number.isInteger(step) && step > 0 ? step : undefined;
}

/** The kinds of attack roll a spell needs as the source names them ("M" melee, "R" ranged, "O" other), or undefined. */
export function spellAttackOf(raw: any): string[] | undefined {
  return Array.isArray(raw.spellAttack) && raw.spellAttack.length > 0 ? raw.spellAttack.map(String) : undefined;
}

/** The key a spell is looked up by: its cleaned name and its source. */
export function spellKey(name: string, source: string): string {
  return `${name}|${source}`;
}

/** The attack-roll kinds of each spell in a raw spells list, keyed by spellKey. A spell that needs no attack roll is absent. */
export function spellAttackMap(rawSpells: any[]): Map<string, string[]> {
  const attacks = new Map<string, string[]>();
  for (const raw of rawSpells) {
    const key = spellKey(cleanTags(raw.name, "plain"), raw.source);
    const kinds = spellAttackOf(raw);
    if (kinds && !attacks.has(key)) attacks.set(key, kinds);
  }
  return attacks;
}

/** The Rolls of each spell in a raw spells list, keyed by spellKey. A spell that rolls nothing is absent. */
export function spellRollMap(rawSpells: any[]): Map<string, SpellRoll[]> {
  const rolls = new Map<string, SpellRoll[]>();
  for (const raw of rawSpells) {
    const key = spellKey(cleanTags(raw.name, "plain"), raw.source);
    const found = spellRollsOf(raw);
    if (found && !rolls.has(key)) rolls.set(key, found);
  }
  return rolls;
}

/**
 * The Rolls of each SRD spell in a raw spells list, keyed by the spellKey of the name the SRD Baseline gives it (its SRD
 * name when the source gives one, else its own) with source SRD. Only the PHB spells the source marks as SRD count.
 */
export function srdSpellRollMap(rawSpells: any[]): Map<string, SpellRoll[]> {
  const rolls = new Map<string, SpellRoll[]>();
  for (const raw of rawSpells) {
    if (raw.source !== "PHB" || !raw.srd) continue;
    const key = spellKey(srdNameOf(raw) ?? cleanTags(raw.name, "plain"), "SRD");
    const found = spellRollsOf(raw);
    if (found && !rolls.has(key)) rolls.set(key, found);
  }
  return rolls;
}

function formatCastingTime(time: any[] | null | undefined): string {
  if (!time || !Array.isArray(time) || time.length === 0) return "1 action";
  const parts: string[] = [];
  for (const t of time) {
    if (!t) continue;
    const num = t.number || 1;
    const unit = t.unit || "action";
    let str = `${num} ${unit}${num > 1 && !unit.endsWith("s") ? "s" : ""}`;
    if (t.condition) {
      str += `, ${cleanTags(t.condition, "plain")}`;
    }
    parts.push(str);
  }
  return parts.join(" or ");
}

function formatRange(range: any): string {
  if (!range || typeof range !== "object") return "Special";

  if (range.type === "point") {
    const dist = range.distance;
    if (!dist) return "Special";
    if (dist.type === "self") return "Self";
    if (dist.type === "touch") return "Touch";
    if (dist.type === "sight") return "Sight";
    if (dist.type === "unlimited") return "Unlimited";
    if (dist.amount != null) return `${dist.amount} ${dist.type || "feet"}`;
    return dist.type || "Special";
  }

  if (range.type === "radius" || range.type === "sphere" || range.type === "cone" || range.type === "line" || range.type === "cube" || range.type === "hemisphere") {
    const dist = range.distance;
    if (dist && dist.amount != null) {
      return `Self (${dist.amount}-${dist.type || "foot"} ${range.type})`;
    }
    return `Self (${range.type})`;
  }

  if (range.type === "special") return "Special";
  return range.type || "Special";
}

function formatComponents(components: any): {
  structured: { verbal: boolean; somatic: boolean; material: boolean | string };
  text: string;
} {
  if (!components || typeof components !== "object") {
    return {
      structured: { verbal: false, somatic: false, material: false },
      text: "None",
    };
  }

  const v = Boolean(components.v);
  const s = Boolean(components.s);
  let m: boolean | string = false;
  let materialText = "";

  if (components.m) {
    if (typeof components.m === "string") {
      m = cleanTags(components.m, "plain");
      materialText = ` (${m})`;
    } else if (typeof components.m === "object") {
      const matStr = components.m.text || "";
      m = cleanTags(matStr, "plain");
      materialText = ` (${m})`;
    } else {
      m = true;
    }
  }

  const parts: string[] = [];
  if (v) parts.push("V");
  if (s) parts.push("S");
  if (m) parts.push(`M${materialText}`);

  return {
    structured: { verbal: v, somatic: s, material: m },
    text: parts.join(", ") || "None",
  };
}

function formatDuration(duration: any[] | null | undefined): {
  text: string;
  concentration: boolean;
} {
  if (!duration || !Array.isArray(duration) || duration.length === 0) {
    return { text: "Instantaneous", concentration: false };
  }

  const d = duration[0];
  if (!d) return { text: "Instantaneous", concentration: false };

  const concentration = Boolean(d.concentration);

  if (d.type === "instant") {
    return { text: "Instantaneous", concentration: false };
  }

  if (d.type === "timed" && d.duration) {
    const amt = d.duration.amount || 1;
    const type = d.duration.type || "minute";
    const unit = amt > 1 && !type.endsWith("s") ? `${type}s` : type;
    const base = `${amt} ${unit}`;
    return {
      text: concentration ? `Concentration, up to ${base}` : base,
      concentration,
    };
  }

  if (d.type === "permanent") {
    if (Array.isArray(d.ends)) {
      return { text: `Until ${d.ends.join(" or ")}`, concentration: false };
    }
    return { text: "Until dispelled", concentration: false };
  }

  if (d.type === "special") {
    return { text: "Special", concentration };
  }

  return { text: d.type || "Special", concentration };
}
