import type { ImportSummary } from "./characterExport.ts";

export interface ExportNotice {
  tone: "info" | "error";
  text: string;
}

export function canExport(characterCount: number, folderCount: number): boolean {
  return characterCount + folderCount > 0;
}

/** A cancelled save is silent, so it has no notice. */
export function exportNotice(
  result: { ok: true } | { ok: false; cancelled: true } | { ok: false; reason: string },
): ExportNotice | null {
  if (result.ok) return { tone: "info", text: "Exported." };
  if ("cancelled" in result) return null;
  return { tone: "error", text: result.reason };
}

export function importNotices(
  result: { ok: true; missingBooks: string[] } | { ok: false; reason: string },
): ExportNotice[] {
  if (!result.ok) return [{ tone: "error", text: result.reason }];
  const notices: ExportNotice[] = [{ tone: "info", text: "Imported." }];
  if (result.missingBooks.length > 0) {
    notices.push({ tone: "info", text: `These books are not on this device: ${result.missingBooks.join(", ")}.` });
  }
  return notices;
}

function count(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

export function importCountLines(summary: ImportSummary): string[] {
  const { file, replaceRemoves, add } = summary;
  const tally = (t: { new: number; updated: number; unchanged: number }) =>
    `${t.new} new, ${t.updated} updated, ${t.unchanged} unchanged.`;
  const lines = [
    `This file has ${count(file.characters, "character", "characters")} and ${count(file.folders, "folder", "folders")}.`,
    `Add, characters: ${tally(add.characters)}`,
  ];
  if (file.folders > 0) lines.push(`Add, folders: ${tally(add.folders)}`);
  if (replaceRemoves.characters + replaceRemoves.folders > 0) {
    lines.push(
      `Replace removes ${count(replaceRemoves.characters, "character", "characters")} and ${count(replaceRemoves.folders, "folder", "folders")}.`,
    );
  }
  return lines;
}

export function undoNotice(restored: boolean): ExportNotice {
  return restored ? { tone: "info", text: "Import undone." } : { tone: "error", text: "No import to undo." };
}
