import type { Character, Folder } from "../types/character.ts";

// Every question about how folders nest lives here. A folder's parent is the
// saved parentId only while that parent exists and the link does not close a
// cycle; otherwise the folder reads as top-level.

export const MAX_INDENT_LEVEL = 3;

function byIdMap(folders: readonly Folder[]): Map<string, Folder> {
  return new Map(folders.map(folder => [folder.id, folder]));
}

function parentWithin(byId: Map<string, Folder>, folderId: string): string | null {
  const parent = byId.get(folderId)?.parentId ?? null;
  if (parent === null || parent === folderId || !byId.has(parent)) return null;
  const seen = new Set<string>();
  let cursor: string | null = parent;
  while (cursor !== null && byId.has(cursor) && !seen.has(cursor)) {
    if (cursor === folderId) return null;
    seen.add(cursor);
    cursor = byId.get(cursor)?.parentId ?? null;
  }
  return parent;
}

export function folderParentId(folders: readonly Folder[], folderId: string): string | null {
  return parentWithin(byIdMap(folders), folderId);
}

/** The folders directly inside `parentId`; null lists the top level. */
export function childFolders(folders: readonly Folder[], parentId: string | null): Folder[] {
  const byId = byIdMap(folders);
  return folders.filter(folder => parentWithin(byId, folder.id) === parentId);
}

export function isSiblingNameTaken(
  folders: readonly Folder[],
  parentId: string | null,
  name: string,
  excludeId?: string,
): boolean {
  const wanted = name.trim().toLowerCase();
  return childFolders(folders, parentId).some(
    folder => folder.id !== excludeId && folder.name.trim().toLowerCase() === wanted,
  );
}

/** The folder a character sits in, or null (Uncategorized) when its folderId names no folder. */
export function effectiveFolderId(folders: readonly Folder[], character: Pick<Character, "folderId">): string | null {
  if (!character.folderId) return null;
  return folders.some(folder => folder.id === character.folderId) ? character.folderId : null;
}

/** Characters in the folder and in every folder below it. */
export function folderCharacterCount(
  folders: readonly Folder[],
  characters: readonly Character[],
  folderId: string,
): number {
  const byId = byIdMap(folders);
  const inside = new Set<string>([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const folder of folders) {
      if (!inside.has(folder.id) && inside.has(parentWithin(byId, folder.id) ?? "")) {
        inside.add(folder.id);
        grew = true;
      }
    }
  }
  return characters.filter(character => character.folderId !== null && inside.has(character.folderId)).length;
}

/** Depth below the top level, capped at MAX_INDENT_LEVEL. */
export function folderIndentLevel(folders: readonly Folder[], folderId: string): number {
  const byId = byIdMap(folders);
  let depth = 0;
  let cursor = parentWithin(byId, folderId);
  while (cursor !== null && depth <= folders.length) {
    depth += 1;
    cursor = parentWithin(byId, cursor);
  }
  return Math.min(depth, MAX_INDENT_LEVEL);
}
