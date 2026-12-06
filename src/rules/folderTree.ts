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

/**
 * The folders after `folderId` is deleted: its direct subfolders move to its parent, a subfolder whose name
 * the parent already has (ignoring case) gets " (2)", " (3)", ... until free, and nothing below it changes.
 * Null when no such folder exists. Characters are moved separately by moveCharactersOutOf, because the
 * provider stores folders and characters apart.
 */
export function planFolderDelete(
  folders: readonly Folder[],
  folderId: string,
): { folders: Folder[]; parentId: string | null } | null {
  if (!folders.some(folder => folder.id === folderId)) return null;
  const parentId = folderParentId(folders, folderId);
  const movedIds = new Set(childFolders(folders, folderId).map(folder => folder.id));
  let next: Folder[] = folders
    .filter(folder => folder.id !== folderId)
    .map(folder => (movedIds.has(folder.id) ? { ...folder, parentId } : folder));
  for (const moved of next.filter(folder => movedIds.has(folder.id))) {
    let name = moved.name;
    for (let suffix = 2; isSiblingNameTaken(next, parentId, name, moved.id); suffix += 1) {
      name = `${moved.name} (${suffix})`;
    }
    if (name !== moved.name) {
      next = next.map(folder => (folder.id === moved.id ? { ...folder, name } : folder));
    }
  }
  return { folders: next, parentId };
}

/** The characters after a folder is deleted: those inside it sit in `parentId` (null for Uncategorized). */
export function moveCharactersOutOf(
  characters: readonly Character[],
  folderId: string,
  parentId: string | null,
): Character[] {
  return characters.map(character => (character.folderId === folderId ? { ...character, folderId: parentId } : character));
}

/**
 * What Home shows for a search. Without a query every folder is shown with its saved state. With a query, only
 * folders holding a matching character (directly or through a subfolder) are shown, expanded; the saved
 * `collapsed` value is left untouched. A folder missing from the map is hidden.
 */
export function visibleFolders(
  folders: readonly Folder[],
  matchingCharacters: readonly Character[],
  query: string,
): Map<string, { expanded: boolean }> {
  if (query.trim() === "") {
    return new Map(folders.map(folder => [folder.id, { expanded: !folder.collapsed }]));
  }
  const byId = byIdMap(folders);
  const shown = new Map<string, { expanded: boolean }>();
  for (const character of matchingCharacters) {
    let cursor = effectiveFolderId(folders, character);
    while (cursor !== null && !shown.has(cursor)) {
      shown.set(cursor, { expanded: true });
      cursor = parentWithin(byId, cursor);
    }
  }
  return shown;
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
