// Native placeholder. Replaced by the platform transport when the native
// file-system adapter lands; the web build uses characterTransfer.web.ts.
import { characterExportFileName } from "./characterExportFileName.ts";

export { characterExportFileName };

export type SaveResult = { ok: true } | { ok: false; reason: string };

const NOT_SUPPORTED = "Not supported on this device yet";

export async function saveExportFile(_text: string, _date: Date): Promise<SaveResult> {
  return { ok: false, reason: NOT_SUPPORTED };
}

export async function pickImportFile(): Promise<string | null> {
  throw new Error(NOT_SUPPORTED);
}
