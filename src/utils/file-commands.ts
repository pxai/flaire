import { t } from "../i18n";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";

export type OpenFileResult =
  | { ok: true; content: string; path: string }
  | { ok: false; error: string };

export type SaveFileResult =
  | { ok: true; path: string }
  | { ok: false; error: string };

const ALLOWED_EXTENSIONS = ["txt", "md"];

export function isFileTypeAllowed(path: string): boolean {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return ALLOWED_EXTENSIONS.includes(ext);
}

export async function openFileDialog(): Promise<string | null> {
  try {
    const selected = await open({
      multiple: false,
      filters: [
        {
          name: t("fs.documents"),
          extensions: ALLOWED_EXTENSIONS,
        },
      ],
    });

    if (!selected) return null;
    return typeof selected === "string" ? selected : selected[0] ?? null;
  } catch {
    return null;
  }
}

export async function openFolderDialog(): Promise<string | null> {
  try {
    const selected = await open({
      directory: true,
      multiple: false,
      // Grant access to the whole folder, subfolders included (not only its top level)
      recursive: true,
    });

    if (!selected) return null;
    return typeof selected === "string" ? selected : selected[0] ?? null;
  } catch {
    return null;
  }
}

export async function loadFile(path: string): Promise<OpenFileResult> {
  if (!isFileTypeAllowed(path)) {
    return { ok: false, error: t("fsErr.unsupported", { types: ALLOWED_EXTENSIONS.join(", ") }) };
  }

  try {
    const content = await readTextFile(path);
    return { ok: true, content, path };
  } catch (e) {
    return { ok: false, error: t("fsErr.readFile", { error: String(e) }) };
  }
}

export async function saveFileDialog(): Promise<string | null> {
  try {
    const selected = await save({
      filters: [
        {
          name: t("fs.documents"),
          extensions: ALLOWED_EXTENSIONS,
        },
      ],
    });

    if (!selected) return null;
    return typeof selected === "string" ? selected : selected[0] ?? null;
  } catch {
    return null;
  }
}

export async function writeFile(path: string, content: string): Promise<SaveFileResult> {
  if (!isFileTypeAllowed(path)) {
    return { ok: false, error: t("fsErr.unsupported", { types: ALLOWED_EXTENSIONS.join(", ") }) };
  }

  try {
    await writeTextFile(path, content);
    return { ok: true, path };
  } catch (e) {
    return { ok: false, error: t("fsErr.saveFile", { error: String(e) }) };
  }
}
