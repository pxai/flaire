import { open } from "@tauri-apps/plugin-dialog";
import { readTextFile } from "@tauri-apps/plugin-fs";

export type OpenFileResult =
  | { ok: true; content: string; path: string }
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
          name: "Documents",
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

export async function loadFile(path: string): Promise<OpenFileResult> {
  if (!isFileTypeAllowed(path)) {
    return { ok: false, error: `Unsupported file type. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}` };
  }

  try {
    const content = await readTextFile(path);
    return { ok: true, content, path };
  } catch (e) {
    return { ok: false, error: `Could not read file: ${String(e)}` };
  }
}
