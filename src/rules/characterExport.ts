import type { Character, Folder } from "../types/character.ts";
import {
  childFolders,
  effectiveFolderId,
  folderParentId,
  folderUpdatedAt,
  isSiblingNameTaken,
} from "./folderTree.ts";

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
    if (!isRecord(c) || !hasStoredFields(c)) return { ok: false, reason: NOT_AN_EXPORT };
  }
  for (const f of folders) {
    if (!isRecord(f) || !hasStoredFields(f)) return { ok: false, reason: NOT_AN_EXPORT };
  }
  if (hasRepeat(characters) || hasRepeat(folders)) return { ok: false, reason: NOT_AN_EXPORT };

  return {
    ok: true,
    characters: characters as Character[],
    folders: folders as Folder[],
  };
}

export type ImportMode = "replace" | "add";

export interface LibraryState {
  characters: readonly Character[];
  folders: readonly Folder[];
}

/**
 * Replace: new is a file-only id, updated a shared id, removed a device-only id; unchanged stays 0.
 * Add: new, updated and unchanged over the file's copies; removed stays 0, since Add deletes nothing.
 */
export interface ImportTally {
  new: number;
  updated: number;
  unchanged: number;
  removed: number;
}

export interface ImportCounts {
  characters: ImportTally;
  folders: ImportTally;
}

export interface ImportPlan {
  characters: Character[];
  folders: Folder[];
  counts: ImportCounts;
}

export interface ImportSummary {
  file: { characters: number; folders: number };
  replaceRemoves: { characters: number; folders: number };
  add: ImportCounts;
}

export function planImport(current: LibraryState, incoming: LibraryState, mode: ImportMode): ImportPlan {
  return mode === "replace" ? planReplace(current, incoming) : planAdd(current, incoming);
}

/** What the import dialog shows: the file's totals, what Replace removes, and the Add counts. */
export function summarizeImport(current: LibraryState, incoming: LibraryState): ImportSummary {
  const replace = planReplace(current, incoming).counts;
  return {
    file: { characters: incoming.characters.length, folders: incoming.folders.length },
    replaceRemoves: { characters: replace.characters.removed, folders: replace.folders.removed },
    add: planAdd(current, incoming).counts,
  };
}

function planReplace(current: LibraryState, incoming: LibraryState): ImportPlan {
  const localAvatar = new Map(current.characters.map(c => [c.id, c.avatarUri]));
  const folders = incoming.folders.map(f => ({ ...f, collapsed: false }));
  const characters = incoming.characters.map(c => ({
    ...c,
    avatarUri: localAvatar.get(c.id) ?? null,
    folderId: effectiveFolderId(folders, c),
  }));
  return {
    characters,
    folders,
    counts: {
      characters: idTally(current.characters, incoming.characters),
      folders: idTally(current.folders, incoming.folders),
    },
  };
}

function idTally(current: readonly { id: string }[], incoming: readonly { id: string }[]): ImportTally {
  const here = new Set(current.map(item => item.id));
  const there = new Set(incoming.map(item => item.id));
  const shared = incoming.filter(item => here.has(item.id)).length;
  return {
    new: incoming.length - shared,
    updated: shared,
    unchanged: 0,
    removed: current.filter(item => !there.has(item.id)).length,
  };
}

type Verdict = "new" | "updated" | "unchanged";

function planAdd(current: LibraryState, incoming: LibraryState): ImportPlan {
  const folders = new Map<string, Folder>(current.folders.map((f): [string, Folder] => [f.id, { ...f }]));
  const deviceFolderIds = new Set(current.folders.map(f => f.id));
  const folderRemap = new Map<string, string>();
  const folderVerdict = new Map<string, Verdict>();

  for (const incomingFolder of parentsFirst(incoming.folders)) {
    const parentIncoming = folderParentId(incoming.folders, incomingFolder.id);
    const parentId = parentIncoming === null ? null : (folderRemap.get(parentIncoming) ?? null);
    const local = folders.get(incomingFolder.id);

    if (local) {
      if (folderUpdatedAt(incomingFolder) > folderUpdatedAt(local)) {
        const closesCycle = parentId !== null && reaches(folders, parentId, local.id);
        folders.set(local.id, {
          ...local,
          name: incomingFolder.name,
          parentId: closesCycle ? local.parentId : parentId,
          updatedAt: folderUpdatedAt(incomingFolder),
        });
        folderVerdict.set(incomingFolder.id, "updated");
      } else {
        folderVerdict.set(incomingFolder.id, "unchanged");
      }
      folderRemap.set(incomingFolder.id, incomingFolder.id);
      continue;
    }

    const list = [...folders.values()];
    const sameName = childFolders(list, parentId).find(f => sameFolderName(f.name, incomingFolder.name));
    if (sameName) {
      folderRemap.set(incomingFolder.id, sameName.id);
      folderVerdict.set(incomingFolder.id, "unchanged");
      continue;
    }

    folders.set(incomingFolder.id, { ...incomingFolder, parentId, collapsed: false });
    folderRemap.set(incomingFolder.id, incomingFolder.id);
    folderVerdict.set(incomingFolder.id, "new");
  }

  const mergedAway = new Map<string, string>();
  mergeSameNamedSiblings(folders, deviceFolderIds, mergedAway);

  const resultFolders = [...folders.values()];
  const resolveFolder = (id: string | null): string | null => {
    let cursor = id;
    while (cursor !== null && mergedAway.has(cursor)) cursor = mergedAway.get(cursor) ?? null;
    return cursor;
  };

  const localCharacters = new Map(current.characters.map(c => [c.id, c]));
  const winners = new Map<string, Character>();
  for (const c of incoming.characters) {
    const local = localCharacters.get(c.id);
    const folderId = c.folderId === null ? null : (folderRemap.get(c.folderId) ?? null);
    if (!local) {
      winners.set(c.id, { ...c, avatarUri: null, folderId });
    } else if (c.updatedAt > local.updatedAt) {
      winners.set(c.id, { ...c, avatarUri: local.avatarUri, folderId });
    }
  }
  const characters: Character[] = [
    ...current.characters.map(c => winners.get(c.id) ?? c),
    ...incoming.characters.filter(c => !localCharacters.has(c.id)).map(c => winners.get(c.id) ?? c),
  ].map(c => ({ ...c, folderId: effectiveFolderId(resultFolders, { folderId: resolveFolder(c.folderId) }) }));

  const folderTally = { new: 0, updated: 0, unchanged: 0, removed: 0 };
  for (const incomingFolder of incoming.folders) {
    const verdict = folders.has(incomingFolder.id) ? folderVerdict.get(incomingFolder.id) : "unchanged";
    if (verdict === "new") folderTally.new += 1;
    else if (verdict === "updated") folderTally.updated += 1;
    else folderTally.unchanged += 1;
  }
  const characterTally = { new: 0, updated: 0, unchanged: 0, removed: 0 };
  for (const c of incoming.characters) {
    const local = localCharacters.get(c.id);
    if (!local) characterTally.new += 1;
    else if (c.updatedAt > local.updatedAt) characterTally.updated += 1;
    else characterTally.unchanged += 1;
  }

  return {
    characters,
    folders: resultFolders,
    counts: { characters: characterTally, folders: folderTally },
  };
}

function sameFolderName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** True when following parentId upward from `from` reaches `target`, itself included. */
function reaches(folders: ReadonlyMap<string, Folder>, from: string, target: string): boolean {
  const seen = new Set<string>();
  let cursor: string | null = from;
  while (cursor !== null && !seen.has(cursor)) {
    if (cursor === target) return true;
    seen.add(cursor);
    cursor = folders.get(cursor)?.parentId ?? null;
  }
  return false;
}

/** Folders ordered so that every folder comes after its resolved parent within the list. */
function parentsFirst(folders: readonly Folder[]): Folder[] {
  const byId = new Map(folders.map(f => [f.id, f]));
  const placed = new Set<string>();
  const out: Folder[] = [];
  const place = (folder: Folder) => {
    if (placed.has(folder.id)) return;
    placed.add(folder.id);
    const parent = folderParentId(folders, folder.id);
    if (parent !== null) place(byId.get(parent) as Folder);
    out.push(folder);
  };
  folders.forEach(place);
  return out;
}

/**
 * A winning rename can leave two siblings with one name. The survivor is the earlier createdAt, the device's own
 * on a tie; the other folder's subfolders move to the survivor and its id is recorded in mergedAway.
 */
function mergeSameNamedSiblings(
  folders: Map<string, Folder>,
  deviceFolderIds: ReadonlySet<string>,
  mergedAway: Map<string, string>,
): void {
  for (;;) {
    const list = [...folders.values()];
    const pair = findSameNamedPair(list, deviceFolderIds);
    if (!pair) return;
    folders.delete(pair.loser.id);
    mergedAway.set(pair.loser.id, pair.survivor.id);
    for (const [id, folder] of folders) {
      if (folder.parentId === pair.loser.id) folders.set(id, { ...folder, parentId: pair.survivor.id });
    }
  }
}

function findSameNamedPair(
  list: readonly Folder[],
  deviceFolderIds: ReadonlySet<string>,
): { survivor: Folder; loser: Folder } | null {
  for (const folder of list) {
    const parentId = folderParentId(list, folder.id);
    if (!isSiblingNameTaken(list, parentId, folder.name, folder.id)) continue;
    const other = childFolders(list, parentId).find(
      f => f.id !== folder.id && sameFolderName(f.name, folder.name),
    );
    if (!other) continue;
    const folderWins = folder.createdAt !== other.createdAt
      ? folder.createdAt < other.createdAt
      : deviceFolderIds.has(folder.id) || !deviceFolderIds.has(other.id);
    return folderWins ? { survivor: folder, loser: other } : { survivor: other, loser: folder };
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The fields the local store requires of every character and folder (see records() in services/storage.ts). */
function hasStoredFields(item: Record<string, unknown>): boolean {
  return typeof item.id === "string"
    && typeof item.name === "string"
    && typeof item.createdAt === "number"
    && Number.isFinite(item.createdAt);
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
