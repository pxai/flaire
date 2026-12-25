import { findHistoryRoot } from "../history/service";

/**
 * The book the explorer's folder (or the file being edited) belongs to, if any. Menus read it
 * synchronously; book-only tools (the task board) are offered only while it's set.
 */

let root: string | null = null;
let listeners: Array<() => void> = [];
let asked = 0;

export function getBookRoot(): string | null {
  return root;
}

/** Find the book for a folder or file; listeners hear only when the answer changes. */
export async function updateBookRoot(path: string | null): Promise<string | null> {
  const ask = ++asked;
  const found = path ? await findHistoryRoot(path) : null;
  if (ask !== asked) return root; // a newer question was asked meanwhile
  if (found !== root) {
    root = found;
    listeners.forEach(fn => fn());
  }
  return root;
}

export function onBookChange(fn: () => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter(l => l !== fn); };
}
