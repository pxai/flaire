import { t } from "../i18n";
import { mkdir, writeTextFile, readTextFile, exists, rename } from "@tauri-apps/plugin-fs";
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
    await markAsBook(projectDir, title.trim());
  } catch (e) {
    return { ok: false, error: t("project.finishError", { error: String(e) }) };
  }

  return { ok: true, projectDir, firstFile: joinPath(projectDir, FIRST_FILE) };
}

/** `.flaire/project.json`: says the folder is a Flaire book, with its title. */
// A literal: reading PROJECT_DIR here would run before dictionaries.ts loads (import cycle)
export const PROJECT_FILE = ".flaire/project.json";

export interface ProjectInfo {
  title: string;
  created: string | null;
}

/** The book sections, in the order the explorer lists them. */
export const BOOK_SECTIONS: string[] = BOOK_LAYOUT.map(f => f.name);

/**
 * Mark `dir` as a Flaire book: the hidden `.flaire` folder (which history and the book's
 * dictionary already look for) with `project.json` and an empty dictionary. Keeps what is there.
 */
export async function markAsBook(dir: string, title: string): Promise<void> {
  const flaire = joinPath(dir, PROJECT_DIR);
  if (!(await exists(flaire))) await mkdir(flaire);
  const info = joinPath(dir, PROJECT_FILE);
  if (!(await exists(info))) {
    const project = { app: "flaire", version: 1, title, created: new Date().toISOString() };
    await writeTextFile(info, JSON.stringify(project, null, 2) + "\n");
  }
  const dictionary = joinPath(dir, PROJECT_DICTIONARY);
  if (!(await exists(dictionary))) await writeTextFile(dictionary, projectDictionaryContent([]));
}

/** The book's title and creation date if `dir` is a Flaire book, else null. */
export async function readProjectInfo(dir: string): Promise<ProjectInfo | null> {
  try {
    if (!(await exists(joinPath(dir, PROJECT_DIR)))) return null;
  } catch {
    return null;
  }
  const fallback = { title: dir.replace(/\/+$/, "").split("/").pop() || dir, created: null };
  try {
    const raw = JSON.parse(await readTextFile(joinPath(dir, PROJECT_FILE)));
    return {
      title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : fallback.title,
      created: typeof raw.created === "string" ? raw.created : null,
    };
  } catch {
    // Books made before project.json existed have only the .flaire folder
    return fallback;
  }
}

const SECTION_HINTS: [string, RegExp][] = [
  ["Chapters", /chap|cap[ií]t|kapitel|chapitre|^ch?\d|^\d+[-_ .]/i],
  ["Characters", /charac|personaj|personnage|figur|cast/i],
  ["Plot", /plot|trama|intrig|handlung|outline|synops|esquema/i],
  ["Locations", /locat|place|setting|lugar|lieu|\bort\b|world/i],
];

/** The book section a loose file probably belongs in, from its name; null = leave it where it is. */
export function suggestSection(fileName: string): string | null {
  if (/^(summary|readme)\.(md|txt)$/i.test(fileName)) return null;
  const stem = fileName.replace(/\.[^.]+$/, "");
  for (const [section, re] of SECTION_HINTS) if (re.test(stem)) return section;
  return null;
}

export interface ConversionPlan {
  /** Book sections to create (existing ones are skipped) */
  folders: string[];
  /** Files to move: a path in the book and the section folder to move it into */
  moves: { from: string; folder: string }[];
}

export type ConversionResult =
  | { ok: true; moved: { from: string; to: string }[] }
  | { ok: false; error: string };

/** A free name in `dir`: `name`, or `name (2)`, `name (3)`… before the extension. */
async function freeName(dir: string, name: string): Promise<string> {
  const dot = name.lastIndexOf(".");
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  let candidate = joinPath(dir, name);
  for (let n = 2; await exists(candidate); n++) candidate = joinPath(dir, `${stem} (${n})${ext}`);
  return candidate;
}

/** Turn an existing folder into a book: add the sections, mark it, and move the chosen files. */
export async function convertToBook(dir: string, plan: ConversionPlan): Promise<ConversionResult> {
  const moved: { from: string; to: string }[] = [];
  try {
    for (const folder of new Set([...plan.folders, ...plan.moves.map(m => m.folder)])) {
      const path = joinPath(dir, folder);
      if (!(await exists(path))) await mkdir(path);
    }
    await markAsBook(dir, dir.replace(/\/+$/, "").split("/").pop() || dir);
    for (const { from, folder } of plan.moves) {
      const to = await freeName(joinPath(dir, folder), from.split("/").pop()!);
      await rename(from, to);
      moved.push({ from, to });
    }
  } catch (e) {
    return { ok: false, error: t("project.convertError", { error: String(e) }) };
  }
  return { ok: true, moved };
}
