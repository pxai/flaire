import { readDir, readTextFile, writeTextFile, mkdir } from "@tauri-apps/plugin-fs";
import { BOOK_LAYOUT } from "../utils/book-project";

/**
 * Words the user has told the spell checker to accept.
 * - "My dictionary": stored with the app settings, applies to every file.
 * - Project dictionary: `.flaire/dictionary.txt` in the book's root folder (one word per line),
 *   so it travels with the manuscript and can be edited by hand.
 */

const USER_KEY = "flaire-dictionary";
export const PROJECT_DIR = ".flaire";
export const PROJECT_DICTIONARY = `${PROJECT_DIR}/dictionary.txt`;

const listeners = new Set<() => void>();

export function onDictionaryChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(): void {
  for (const fn of listeners) fn();
}

export function normalizeWords(words: Iterable<string>): string[] {
  const seen = new Map<string, string>();
  for (const raw of words) {
    const w = raw.trim();
    if (!w || w.startsWith("#") || /\s/.test(w)) continue;
    if (!seen.has(w.toLowerCase())) seen.set(w.toLowerCase(), w);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

// ── My dictionary ──

export function getUserWords(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(USER_KEY) ?? "[]");
    return Array.isArray(parsed) ? normalizeWords(parsed.map(String)) : [];
  } catch {
    return [];
  }
}

export function setUserWords(words: Iterable<string>): void {
  localStorage.setItem(USER_KEY, JSON.stringify(normalizeWords(words)));
  notify();
}

export function addUserWord(word: string): void {
  setUserWords([...getUserWords(), word]);
}

// ── Project dictionary ──

const parentOf = (p: string) => p.replace(/\/[^/]*$/, "") || "/";
const nameOf = (p: string) => p.replace(/\/$/, "").split("/").pop() ?? "";
const join = (dir: string, name: string) => `${dir.replace(/\/$/, "")}/${name}`;

const isBookFolder = (name: string) => BOOK_LAYOUT.some((f) => f.name === name);
const rootCache = new Map<string, string>();
const wordsCache = new Map<string, string[]>();

async function hasProjectDir(dir: string): Promise<boolean> {
  try {
    await readDir(join(dir, PROJECT_DIR));
    return true;
  } catch {
    return false;
  }
}

/**
 * The folder whose `.flaire/dictionary.txt` applies to a file: the nearest ancestor that has a
 * `.flaire` folder; otherwise the book folder if the file sits in Chapters/, Characters/, …;
 * otherwise the file's own folder.
 */
export async function findProjectRoot(filePath: string): Promise<string> {
  const startDir = parentOf(filePath);
  const cached = rootCache.get(startDir);
  if (cached) return cached;

  let root: string | null = null;
  for (let dir = startDir, i = 0; i < 12; i++) {
    if (await hasProjectDir(dir)) {
      root = dir;
      break;
    }
    const up = parentOf(dir);
    if (up === dir) break;
    dir = up;
  }
  if (!root) root = isBookFolder(nameOf(startDir)) ? parentOf(startDir) : startDir;

  rootCache.set(startDir, root);
  return root;
}

export async function getProjectWords(root: string): Promise<string[]> {
  const cached = wordsCache.get(root);
  if (cached) return cached;
  let words: string[] = [];
  try {
    words = normalizeWords((await readTextFile(join(root, PROJECT_DICTIONARY))).split(/\r?\n/));
  } catch {
    // no project dictionary yet
  }
  wordsCache.set(root, words);
  return words;
}

export function projectDictionaryContent(words: string[]): string {
  return [
    "# Flaire project dictionary: words the spell checker accepts in this book.",
    "# One word per line. Lines starting with # are ignored.",
    ...normalizeWords(words),
    "",
  ].join("\n");
}

export async function addProjectWord(root: string, word: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const words = normalizeWords([...(await getProjectWords(root)), word]);
  try {
    try {
      await mkdir(join(root, PROJECT_DIR));
    } catch {
      // already exists
    }
    await writeTextFile(join(root, PROJECT_DICTIONARY), projectDictionaryContent(words));
  } catch (e) {
    return { ok: false, error: `Could not update the project dictionary: ${String(e)}` };
  }
  wordsCache.set(root, words);
  // A new .flaire folder may change which root applies to other folders
  rootCache.clear();
  notify();
  return { ok: true };
}

/** Re-read project dictionaries (e.g. after dictionary.txt was edited by hand) and re-check. */
export function reloadDictionaries(): void {
  rootCache.clear();
  wordsCache.clear();
  notify();
}

export function isProjectDictionary(path: string | null): boolean {
  return !!path && path.replace(/\\/g, "/").endsWith(`/${PROJECT_DICTIONARY}`);
}
