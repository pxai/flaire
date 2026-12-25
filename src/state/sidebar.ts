import { DirEntry, listDirectory } from "../utils/directory-commands";

/**
 * The explorer shows the opened folder (the root) as a tree. Folders open in place; their
 * contents are read when first opened. Which folders are open is remembered per root.
 */

let isOpen: boolean = false;
let currentDir: string | null = null;
let entries: DirEntry[] = [];
/** Contents of each loaded folder, by path (the root included) */
let children = new Map<string, DirEntry[]>();
let expanded = new Set<string>();
let activeFile: string | null = null;
let listeners: Array<() => void> = [];

export function isSidebarOpen(): boolean {
  return isOpen;
}

export function toggleSidebar(): void {
  isOpen = !isOpen;
  notify();
}

/** The folder shown at the top of the tree. */
export function getCurrentDir(): string | null {
  return currentDir;
}

/** The root folder's own entries. */
export function getEntries(): DirEntry[] {
  return entries;
}

/** A folder's entries if it has been read, else undefined. */
export function getChildren(dir: string): DirEntry[] | undefined {
  return children.get(norm(dir));
}

export function isExpanded(dir: string): boolean {
  return expanded.has(norm(dir));
}

export function getActiveFile(): string | null {
  return activeFile;
}

/** The file in the active tab, highlighted in the tree. */
export function setActiveFile(path: string | null): void {
  if (path === activeFile) return;
  activeFile = path;
  notify();
}

const LAST_FOLDER_KEY = "flaire-last-folder";
const EXPANDED_KEY = "flaire-expanded:";

export function getLastFolder(): string | null {
  return localStorage.getItem(LAST_FOLDER_KEY);
}

export function setLastFolder(path: string): void {
  localStorage.setItem(LAST_FOLDER_KEY, path);
}

export async function loadLastFolder(): Promise<boolean> {
  const last = getLastFolder();
  if (last) {
    await navigateTo(last);
    return currentDir === norm(last);
  }
  return false;
}

function norm(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

function saveExpanded(): void {
  if (!currentDir) return;
  try {
    localStorage.setItem(EXPANDED_KEY + currentDir, JSON.stringify([...expanded]));
  } catch {
    // storage full or blocked: the tree just opens collapsed next time
  }
}

function loadExpanded(root: string): Set<string> {
  try {
    const raw = localStorage.getItem(EXPANDED_KEY + root);
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((p: unknown) => typeof p === "string" && p.startsWith(root + "/")) : []);
  } catch {
    return new Set();
  }
}

async function load(dir: string): Promise<boolean> {
  const result = await listDirectory(dir);
  if (!result.ok) return false;
  children.set(norm(dir), result.entries);
  return true;
}

/** Show `dirPath` as the root of the tree, with the folders that were open last time. */
export async function navigateTo(dirPath: string): Promise<void> {
  const root = norm(dirPath);
  const result = await listDirectory(root);
  if (!result.ok) return;
  if (root !== currentDir) {
    currentDir = root;
    children = new Map();
    expanded = loadExpanded(root);
  }
  children.set(root, result.entries);
  entries = result.entries;
  setLastFolder(root);
  // Read the open folders, parents first; forget the ones that are gone
  for (const dir of [...expanded].sort((a, b) => a.length - b.length)) {
    if (!(await load(dir))) expanded.delete(dir);
  }
  notify();
}

/** Re-read the root and every open folder (after files change on disk). */
export async function refreshCurrentDir(): Promise<void> {
  if (currentDir) await navigateTo(currentDir);
}

export async function expandFolder(dir: string): Promise<void> {
  const path = norm(dir);
  if (!children.has(path) && !(await load(path))) return;
  expanded.add(path);
  saveExpanded();
  notify();
}

export function collapseFolder(dir: string): void {
  if (!expanded.delete(norm(dir))) return;
  saveExpanded();
  notify();
}

export async function toggleFolder(dir: string): Promise<void> {
  if (isExpanded(dir)) collapseFolder(dir);
  else await expandFolder(dir);
}

/** Open the folders between the root and `path`, so the file shows in the tree. */
export async function revealPath(path: string): Promise<boolean> {
  if (!currentDir) return false;
  const target = norm(path);
  if (!target.startsWith(currentDir + "/")) return false;
  const parts = target.slice(currentDir.length + 1).split("/").slice(0, -1);
  let dir = currentDir;
  for (const part of parts) {
    dir = `${dir}/${part}`;
    if (!children.has(dir) && !(await load(dir))) break;
    expanded.add(dir);
  }
  saveExpanded();
  notify();
  return true;
}

/** Whether `path` is the root or inside it. */
export function isInTree(path: string): boolean {
  if (!currentDir) return false;
  const p = norm(path);
  return p === currentDir || p.startsWith(currentDir === "/" ? "/" : currentDir + "/");
}

/** Keep open folders and the highlight in step after a file or folder moves. */
export function renameInTree(from: string, to: string): void {
  const a = norm(from), b = norm(to);
  const move = (p: string) => (p === a ? b : p.startsWith(a + "/") ? b + p.slice(a.length) : p);
  expanded = new Set([...expanded].map(move));
  if (activeFile) activeFile = move(activeFile);
  saveExpanded();
}

export function onChange(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter(l => l !== fn);
  };
}

function notify(): void {
  for (const fn of listeners) {
    fn();
  }
}

export type LeftPane = "explorer" | "changes";
let leftPane: LeftPane = "explorer";

export function getLeftPane(): LeftPane {
  return leftPane;
}

export function setLeftPane(pane: LeftPane): void {
  if (pane === leftPane) return;
  leftPane = pane;
  notify();
}
