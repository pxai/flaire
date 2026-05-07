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

export async function navigateTo(dirPath: string): Promise<void> {
  const result = await listDirectory(dirPath);
  if (result.ok) {
    currentDir = dirPath;
    entries = result.entries;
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
