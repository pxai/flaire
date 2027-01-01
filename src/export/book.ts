import { readTextFile } from "@tauri-apps/plugin-fs";
import { getCurrentDir } from "../state/sidebar";
import { getTabs, getActiveTab } from "../state/tabs";
import { listDirectory, type DirEntry } from "../utils/directory-commands";
import { findHistoryRoot } from "../history/service";
import { readProjectInfo } from "../utils/book-project";

/**
 * What File → Export offers: the book's chapters, in order. In a book that's every text file
 * in Chapters (and its subfolders); in a plain folder, its text files; with no folder, the
 * file in the active tab. Files open in a tab are exported as they are on screen, unsaved
 * changes included.
 */

export interface ChapterSource {
  /** null for an unsaved tab */
  path: string | null;
  /** Shown in the dialog: the path inside the book, or the tab's name */
  label: string;
  text: string;
}

export interface BookSource {
  /** The book (or folder) the export belongs to; null for a lone tab */
  root: string | null;
  title: string;
  isBook: boolean;
  chapters: ChapterSource[];
}

const TEXT_FILE = /\.(md|txt)$/i;
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const byName = (a: DirEntry, b: DirEntry) => collator.compare(a.name, b.name);

const dirOf = (path: string) => path.replace(/[\\/][^\\/]*$/, "") || "/";
const nameOf = (path: string) => path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || path;

/** Text files in a folder, sorted naturally (chapter2 before chapter10), subfolders after. */
export async function textFiles(dir: string, deep: boolean): Promise<string[]> {
  const listing = await listDirectory(dir);
  if (!listing.ok) return [];
  const visible = listing.entries.filter(e => !e.name.startsWith("."));
  const files = visible.filter(e => !e.isDirectory && TEXT_FILE.test(e.name)).sort(byName).map(e => e.path);
  if (!deep) return files;
  for (const sub of visible.filter(e => e.isDirectory).sort(byName)) files.push(...(await textFiles(sub.path, true)));
  return files;
}

/** A file as it is on screen if a tab has it open, else as saved. */
export async function readChapter(path: string): Promise<string | null> {
  const open = getTabs().find(t => t.filePath === path);
  if (open) return open.editorContent;
  try {
    return await readTextFile(path);
  } catch {
    return null;
  }
}

export async function collectBook(): Promise<BookSource> {
  const active = getActiveTab();
  const base = getCurrentDir() ?? (active?.filePath ? dirOf(active.filePath) : null);
  const bookRoot = base ? await findHistoryRoot(base) : null;
  const root = bookRoot ?? base;
  const isBook = bookRoot !== null;

  let paths: string[] = [];
  if (root) {
    const listing = await listDirectory(root);
    const chaptersDir = listing.ok ? listing.entries.find(e => e.isDirectory && e.name.toLowerCase() === "chapters") : undefined;
    paths = chaptersDir ? await textFiles(chaptersDir.path, true) : await textFiles(root, false);
  }

  const chapters: ChapterSource[] = [];
  for (const path of paths) {
    const text = await readChapter(path);
    if (text !== null) chapters.push({ path, label: root ? path.slice(root.length).replace(/^[\\/]/, "") : nameOf(path), text });
  }
  // Nothing in the folder: the active tab alone
  if (!chapters.length && active) chapters.push({ path: active.filePath, label: active.title, text: active.editorContent });

  const info = isBook && root ? await readProjectInfo(root) : null;
  const title = info?.title ?? (root ? nameOf(root) : (active?.title ?? "Untitled").replace(/\.[^.]+$/, ""));
  return { root, title, isBook, chapters };
}
