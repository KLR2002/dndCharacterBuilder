import type { Character, Folder } from "../types/character.ts";
import type { Compendium } from "./compendium.ts";
import type { ImportBackup } from "./storage.ts";
import { missingBooks } from "../rules/builderTransitions.ts";
import { parseCharacterExport, planImport, type ImportMode, type LibraryState } from "../rules/characterExport.ts";
import { upgradeLoadedCharacter } from "../rules/loadedCharacterUpgrade.ts";

const UPGRADE_FAILED = "Import failed. Nothing was changed.";

export interface ImportDeps {
  saveBackup: (backup: ImportBackup) => Promise<void>;
}

export interface RunImportInput {
  text: string;
  mode: ImportMode;
  current: LibraryState;
  activeBooks: string[];
  compendium: Compendium;
  now: number;
  deps: ImportDeps;
}

export type RunImportResult =
  | { ok: true; characters: Character[]; folders: Folder[]; missingBooks: string[] }
  | { ok: false; reason: string };

/**
 * Parses and upgrades a file, saves the library it replaces as the backup, and plans the import. Returns the
 * planned library for the caller to apply; nothing is applied here.
 */
export async function runImport(input: RunImportInput): Promise<RunImportResult> {
  const parsed = parseCharacterExport(input.text);
  if (!parsed.ok) return { ok: false, reason: parsed.reason };

  let incoming: Character[];
  try {
    incoming = parsed.characters.map(c => upgradeLoadedCharacter(c, input.compendium, input.activeBooks));
  } catch {
    return { ok: false, reason: UPGRADE_FAILED };
  }

  await input.deps.saveBackup({
    characters: [...input.current.characters],
    folders: [...input.current.folders],
    importedAt: input.now,
  });

  const plan = planImport(input.current, { characters: incoming, folders: parsed.folders }, input.mode);
  return {
    ok: true,
    characters: plan.characters,
    folders: plan.folders,
    missingBooks: missingBooks(incoming, input.activeBooks, input.compendium),
  };
}
