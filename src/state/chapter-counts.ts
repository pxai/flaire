import { textFiles, readChapter } from "../export/book";
import { textStats } from "../utils/text-stats";
import { isWithin } from "../utils/entry-names";

/**
 * Words in each chapter of the open book, for the explorer: every text file in Chapters
 * (and its subfolders), as on screen when a tab has it open. A folder's count is the sum
 * of the files inside it.
 */

let chaptersDir: string | null = null;
let counts = new Map<string, number>();
let loading = 0;

/** Read the chapters again; true if a count changed. */
export async function loadChapterCounts(dir: string | null): Promise<boolean> {
  const run = ++loading;
  const next = new Map<string, number>();
  if (dir) {
    for (const path of await textFiles(dir, true)) {
      const text = await readChapter(path);
      if (text !== null) next.set(path, textStats(text).words);
    }
  }
  if (run !== loading) return false; // a newer load is under way
  const changed = dir !== chaptersDir || next.size !== counts.size || [...next].some(([p, n]) => counts.get(p) !== n);
  chaptersDir = dir;
  counts = next;
  return changed;
}

/** A chapter's text changed in the editor; true if its count changed. */
export function noteChapterText(path: string, text: string): boolean {
  if (!chaptersDir || !isWithin(path, chaptersDir) || !counts.has(path)) return false;
  const words = textStats(text).words;
  if (counts.get(path) === words) return false;
  counts.set(path, words);
  return true;
}

/** Words in a chapter file or a folder of chapters; null outside Chapters. */
export function wordsIn(path: string, isDir: boolean): number | null {
  if (!chaptersDir || !isWithin(path, chaptersDir)) return null;
  if (!isDir) return counts.get(path) ?? null;
  let total = 0;
  for (const [p, n] of counts) if (isWithin(p, path)) total += n;
  return total;
}

export function getChaptersDir(): string | null {
  return chaptersDir;
}

/** For tests */
export function resetChapterCounts(): void {
  chaptersDir = null;
  counts = new Map();
  loading++;
}
