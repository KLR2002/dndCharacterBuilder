import type { Character } from "../types/character.ts";

export type ConcentrationRecord = NonNullable<Character["concentration"]>;

const CONCENTRATION = "Concentration";

/** Adding any of these conditions ends a held concentration (SRD). */
const ENDING_CONDITIONS = ["Incapacitated", "Paralyzed", "Petrified", "Stunned", "Unconscious"];

export function startConcentration(spell?: ConcentrationRecord): ConcentrationRecord {
  return spell ? { ...spell } : {};
}

export function endConcentration(): null {
  return null;
}

export function isConcentrating(character: Pick<Character, "concentration">): boolean {
  return !!character.concentration;
}

export function concentrationLabel(concentration: ConcentrationRecord): string {
  return concentration.name ? `${CONCENTRATION} (${concentration.name})` : CONCENTRATION;
}

/**
 * The held concentration a cast would replace, or null when the cast leaves it alone. Only a concentration spell
 * replaces one, whatever it is: a spell that is not a concentration spell never touches the record.
 */
export function replacedConcentration(
  character: Pick<Character, "concentration">,
  spell: { details?: { concentration: boolean } },
): ConcentrationRecord | null {
  if (!spell.details?.concentration || !isConcentrating(character)) return null;
  return character.concentration ?? null;
}

export function stopConcentrationQuestion(held: ConcentrationRecord): string {
  return held.name ? `Stop concentrating on ${held.name}?` : "Stop concentrating?";
}

export function isConcentrationName(name: string): boolean {
  return name.toLowerCase() === CONCENTRATION.toLowerCase();
}

function isEndingCondition(name: string): boolean {
  return ENDING_CONDITIONS.some(ending => ending.toLowerCase() === name.toLowerCase());
}

/** The patch a picker row or an active-condition removal applies: Concentration starts or ends the field, any other name toggles `conditions`. Adding an incapacitating condition ends a held concentration; removing one does nothing. */
export function conditionToggle(character: Character, name: string): Partial<Character> {
  if (isConcentrationName(name)) {
    return { concentration: isConcentrating(character) ? endConcentration() : startConcentration() };
  }
  const current = character.conditions || [];
  if (current.includes(name)) return { conditions: current.filter(c => c !== name) };
  return {
    conditions: [...current, name],
    ...(isEndingCondition(name) ? { concentration: endConcentration() } : {}),
  };
}

/**
 * The concentration change for an HP action, given the character's patch. Damage or a set that writes
 * current HP 0 ends it. Temp HP and healing never do. A patch with no `currentHp` (only the Wild Shape
 * changed) does not end it either.
 */
export function concentrationAfterHp(
  character: Pick<Character, "concentration">,
  kind: "damage" | "heal" | "set" | "temp",
  patch: { currentHp?: number },
): Partial<Pick<Character, "concentration">> {
  if (!isConcentrating(character)) return {};
  if (kind !== "damage" && kind !== "set") return {};
  if (patch.currentHp !== 0) return {};
  return { concentration: endConcentration() };
}

/** The conditions a sheet lists: a held concentration counts once, and a stray Concentration entry in `conditions` is not counted. */
export function activeConditionCount(character: Pick<Character, "conditions" | "concentration">): number {
  const conditions = (character.conditions || []).filter(name => !isConcentrationName(name));
  return conditions.length + (isConcentrating(character) ? 1 : 0);
}

/** Moves a legacy Concentration condition into the field. A held concentration keeps its spell. */
export function migrateLegacyConcentration(character: Pick<Character, "conditions" | "concentration">): Partial<Character> {
  const conditions = character.conditions;
  if (!Array.isArray(conditions) || !conditions.some(isConcentrationName)) return {};
  return {
    conditions: conditions.filter(name => !isConcentrationName(name)),
    concentration: character.concentration ?? startConcentration(),
  };
}
