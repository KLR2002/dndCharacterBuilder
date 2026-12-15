import type { Character } from "../types/character.ts";
import type { Compendium } from "../services/compendium.ts";
import { migrateCharacter } from "./migrateCharacter.ts";
import { migrateSavedPicks } from "./savedPicksMigration.ts";

/** The upgrade a character gets when it is loaded from storage or imported from a file. */
export function upgradeLoadedCharacter(raw: unknown, compendium: Compendium, activeBooks: string[]): Character {
  const races = compendium.for().races();
  const classes = compendium.for().classes();
  return migrateSavedPicks(migrateCharacter(raw, races, classes, activeBooks), compendium, activeBooks);
}
