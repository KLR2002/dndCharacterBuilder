// Android transport: the system folder and file pickers of expo-file-system.
// A cancelled folder picker throws with the code ERR_PICKER_CANCELLED; that is
// reported as `cancelled: true` (save), never as a failure. A cancelled file
// picker resolves to null (import). The web build uses characterTransfer.web.ts.
import { Directory, File } from "expo-file-system";
import { characterExportFileName } from "./characterExportFileName.ts";

export { characterExportFileName };

export type SaveResult = { ok: true } | { ok: false; cancelled?: true; reason: string };

const PICKER_CANCELLED = "ERR_PICKER_CANCELLED";

function isPickerCancel(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === PICKER_CANCELLED;
}

export async function saveExportFile(text: string, date: Date): Promise<SaveResult> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (isPickerCancel(error)) return { ok: false, cancelled: true, reason: "Cancelled" };
    throw error;
  }
  folder.createFile(characterExportFileName(date), "application/json").write(text);
  return { ok: true };
}

export async function pickImportFile(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ["application/json"] });
  if (picked.canceled) return null;
  return picked.result.text();
}
