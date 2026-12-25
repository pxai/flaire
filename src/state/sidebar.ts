import { DirEntry, listDirectory } from "../utils/directory-commands";

let isOpen: boolean = false;
let currentDir: string | null = null;
let entries: DirEntry[] = [];
let listeners: Array<() => void> = [];

export function isSidebarOpen(): boolean {
  return isOpen;
}

export function toggleSidebar(): void {
  isOpen = !isOpen;
  notify();
}

export function getCurrentDir(): string | null {
  return currentDir;
}

export function getEntries(): DirEntry[] {
  return entries;
}

const LAST_FOLDER_KEY = "flaire-last-folder";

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
    return true;
  }
  return false;
}

export async function navigateTo(dirPath: string): Promise<void> {
  const result = await listDirectory(dirPath);
  if (result.ok) {
    currentDir = dirPath;
    entries = result.entries;
    setLastFolder(dirPath);
    notify();
  }
}

export async function refreshCurrentDir(): Promise<void> {
  if (currentDir) {
    await navigateTo(currentDir);
  }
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
