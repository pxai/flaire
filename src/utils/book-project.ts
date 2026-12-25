import { t } from "../i18n";
import { mkdir, writeTextFile } from "@tauri-apps/plugin-fs";
import { PROJECT_DIR, PROJECT_DICTIONARY, projectDictionaryContent } from "../spellcheck/dictionaries";

export interface BookFile {
  name: string;
  content: string;
}

export interface BookFolder {
  name: string;
  files: BookFile[];
}

const chapter = (n: number): BookFile => ({
  name: `chapter${String(n).padStart(3, "0")}.md`,
  content: `# Chapter ${n}\n\n`,
});

const character = (n: number): BookFile => ({
  name: `character${String(n).padStart(2, "0")}.md`,
  content: `# Character ${n}\n\n## Role\n\n## Desire\n\n## Conflict\n\n## Change\n\n## Notes\n`,
});

/** Folders and sample files created for a new book project. Users can rename them freely. */
export const BOOK_LAYOUT: BookFolder[] = [
  { name: "Chapters", files: [chapter(1), chapter(2), chapter(3)] },
  { name: "Characters", files: [character(1), character(2)] },
  {
    name: "Plot",
    files: [
      { name: "main.md", content: "# Main Plot\n\n## Premise\n\n## Stakes\n\n## Beginning\n\n## Middle\n\n## End\n" },
      { name: "subplot01.md", content: "# Subplot 1\n\n## Characters involved\n\n## Conflict\n\n## Resolution\n" },
    ],
  },
  {
    name: "Locations",
    files: [{ name: "location01.md", content: "# Location 1\n\n## Description\n\n## Sensory details\n\n## Significance\n" }],
  },
  { name: "ARCHIVE", files: [] },
];

/** The file opened in the editor once the project is created. */
export const FIRST_FILE = "Chapters/chapter001.md";

/** Turn a book title into a safe folder name. */
export function sanitizeFolderName(title: string): string {
  return title
    // eslint-disable-next-line no-control-regex -- strip control characters from folder names
    .replace(/[/\\:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
}

export function joinPath(...parts: string[]): string {
  return parts
    .map((p, i) => (i === 0 ? p.replace(/\/+$/, "") : p.replace(/^\/+|\/+$/g, "")))
    .filter((p, i) => p !== "" || i === 0)
    .join("/") || "/";
}

export type BookProjectResult =
  | { ok: true; projectDir: string; firstFile: string }
  | { ok: false; error: string };

/**
 * Create `<parentDir>/<title>/` with the book layout. Fails, without touching anything,
 * if the project folder already exists.
 */
export async function createBookProject(parentDir: string, title: string): Promise<BookProjectResult> {
  const folderName = sanitizeFolderName(title);
  if (!folderName) return { ok: false, error: t("project.needTitle") };
  if (!parentDir) return { ok: false, error: t("project.needLocation") };

  const projectDir = joinPath(parentDir, folderName);

  try {
    // Non-recursive: errors if the folder already exists, so we never overwrite a project
    await mkdir(projectDir);
  } catch (e) {
    return { ok: false, error: t("project.createError", { folder: folderName, error: String(e) }) };
  }

  try {
    for (const folder of BOOK_LAYOUT) {
      const dir = joinPath(projectDir, folder.name);
      await mkdir(dir);
      for (const file of folder.files) {
        await writeTextFile(joinPath(dir, file.name), file.content);
      }
    }
    // Marks the book's root folder and holds words the spell checker should accept
    await mkdir(joinPath(projectDir, PROJECT_DIR));
    await writeTextFile(joinPath(projectDir, PROJECT_DICTIONARY), projectDictionaryContent([]));
  } catch (e) {
    return { ok: false, error: t("project.finishError", { error: String(e) }) };
  }

  return { ok: true, projectDir, firstFile: joinPath(projectDir, FIRST_FILE) };
}
