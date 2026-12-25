import { t } from "../i18n";
import { readDir, mkdir, rename, remove } from "@tauri-apps/plugin-fs";
import { writeTextFile } from "@tauri-apps/plugin-fs";

export interface DirEntry {
  name: string;
  isDirectory: boolean;
  path: string;
}

export type DirResult =
  | { ok: true; entries: DirEntry[] }
  | { ok: false; error: string };

export type SimpleResult =
  | { ok: true }
  | { ok: false; error: string };

export async function listDirectory(dirPath: string): Promise<DirResult> {
  try {
    const entries = await readDir(dirPath);
    const result: DirEntry[] = entries.map(e => ({
      name: e.name ?? "",
      isDirectory: e.isDirectory ?? false,
      path: e.name ? `${dirPath.replace(/\/$/, "")}/${e.name}` : dirPath,
    }));
    return { ok: true, entries: result };
  } catch (e) {
    return { ok: false, error: t("fsErr.readDir", { error: String(e) }) };
  }
}

export async function createFile(filePath: string): Promise<SimpleResult> {
  try {
    await writeTextFile(filePath, "");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: t("fsErr.createFile", { error: String(e) }) };
  }
}

export async function createDirectory(dirPath: string): Promise<SimpleResult> {
  try {
    await mkdir(dirPath);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: t("fsErr.createDir", { error: String(e) }) };
  }
}

export async function renameEntry(oldPath: string, newPath: string): Promise<SimpleResult> {
  try {
    await rename(oldPath, newPath);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: t("fsErr.rename", { error: String(e) }) };
  }
}

export async function deleteEntry(entryPath: string): Promise<SimpleResult> {
  try {
    await remove(entryPath, { recursive: true });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: t("fsErr.delete", { error: String(e) }) };
  }
}
