import type { Character, Folder } from "../types/character.ts";

/** The format number a Character Export file is written with. Bumped only for an incompatible Character change. */
export const CHARACTER_EXPORT_FORMAT = 1;

export interface CharacterExportFile {
  format: number;
  exportedAt: string;
  characters: Character[];
  folders: Folder[];
}

export type CharacterExportParse =
  | { ok: true; characters: Character[]; folders: Folder[] }
  | { ok: false; reason: string };

const NOT_AN_EXPORT = "Not a Character Export file";
const TOO_NEW = "Update the app to import this file";

export function buildCharacterExport(
  characters: readonly Character[],
  folders: readonly Folder[],
  now: number,
): CharacterExportFile {
  return {
    format: CHARACTER_EXPORT_FORMAT,
    exportedAt: new Date(now).toISOString(),
    characters: characters.map(c => ({ ...c, avatarUri: null })),
    folders: folders.map(f => ({ ...f })),
  };
}

export function parseCharacterExport(text: string): CharacterExportParse {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: NOT_AN_EXPORT };
  }
  if (!isRecord(data)) return { ok: false, reason: NOT_AN_EXPORT };

  const { format, characters, folders } = data;
  if (typeof format !== "number" || !Number.isInteger(format) || format < 1) {
    return { ok: false, reason: NOT_AN_EXPORT };
  }
  if (format > CHARACTER_EXPORT_FORMAT) return { ok: false, reason: TOO_NEW };
  if (!Array.isArray(characters) || !Array.isArray(folders)) {
    return { ok: false, reason: NOT_AN_EXPORT };
  }

  for (const c of characters) {
    if (!isRecord(c) || typeof c.id !== "string") return { ok: false, reason: NOT_AN_EXPORT };
  }
  for (const f of folders) {
    if (!isRecord(f) || typeof f.id !== "string" || typeof f.name !== "string") {
      return { ok: false, reason: NOT_AN_EXPORT };
    }
  }
  if (hasRepeat(characters) || hasRepeat(folders)) return { ok: false, reason: NOT_AN_EXPORT };

  return {
    ok: true,
    characters: characters as Character[],
    folders: folders as Folder[],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasRepeat(items: readonly unknown[]): boolean {
  const seen = new Set<unknown>();
  for (const item of items) {
    const id = (item as { id: unknown }).id;
    if (seen.has(id)) return true;
    seen.add(id);
  }
  return false;
}
