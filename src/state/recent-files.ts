const STORAGE_KEY = "flaire-recent-files";
const MAX_FILES = 10;

let recentPaths: string[] = loadFromStorage();
let listeners: Array<() => void> = [];

function loadFromStorage(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(p => typeof p === "string");
    }
  } catch {
    // corrupted storage
  }
  return [];
}

function saveToStorage(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(recentPaths));
}

export function getRecentFiles(): string[] {
  return [...recentPaths];
}

export function addRecentFile(path: string): void {
  recentPaths = recentPaths.filter(p => p !== path);
  recentPaths.unshift(path);
  if (recentPaths.length > MAX_FILES) {
    recentPaths = recentPaths.slice(0, MAX_FILES);
  }
  saveToStorage();
  notify();
}

export function removeRecentFile(path: string): void {
  recentPaths = recentPaths.filter(p => p !== path);
  saveToStorage();
  notify();
}

export function clearRecentFiles(): void {
  recentPaths = [];
  saveToStorage();
  notify();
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
