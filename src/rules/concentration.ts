import type { Character } from "../types/character.ts";

export type ConcentrationRecord = NonNullable<Character["concentration"]>;

const CONCENTRATION = "Concentration";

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

export function isConcentrationName(name: string): boolean {
  return name.toLowerCase() === CONCENTRATION.toLowerCase();
}

/** The patch a picker row or an active-condition removal applies: Concentration starts or ends the field, any other name toggles `conditions`. */
export function conditionToggle(character: Character, name: string): Partial<Character> {
  if (isConcentrationName(name)) {
    return { concentration: isConcentrating(character) ? endConcentration() : startConcentration() };
  }
  const current = character.conditions || [];
  return {
    conditions: current.includes(name) ? current.filter(c => c !== name) : [...current, name],
  };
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
