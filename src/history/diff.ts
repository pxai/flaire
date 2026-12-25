import { diffLines, diffWordsWithSpace } from "diff";

export interface WordPart {
  text: string;
  /** "removed" exists only in the old text, "added" only in the new one. */
  kind: "same" | "removed" | "added";
}

export type DiffBlock =
  | { type: "same"; text: string }
  | { type: "change"; id: number; oldText: string; newText: string; words: WordPart[]; before: string; after: string };

/**
 * The differences between two versions of a file, paragraph by paragraph (lines), with the
 * changed words inside each changed paragraph.
 */
export function diffText(oldText: string, newText: string): DiffBlock[] {
  const parts = diffLines(oldText, newText);
  const blocks: DiffBlock[] = [];
  let id = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p.added && !p.removed) {
      blocks.push({ type: "same", text: p.value });
      continue;
    }
    // A run of removed and/or added lines is one change
    let oldPart = "";
    let newPart = "";
    while (i < parts.length && (parts[i].added || parts[i].removed)) {
      if (parts[i].removed) oldPart += parts[i].value;
      else newPart += parts[i].value;
      i++;
    }
    i--;
    blocks.push({ type: "change", id: id++, oldText: oldPart, newText: newPart, words: diffWords(oldPart, newPart), before: "", after: "" });
  }
  // Text each side of a change in the new version, used to find where it belongs later on
  const shownText = (b: DiffBlock) => (b.type === "same" ? b.text : b.newText);
  let prefix = "";
  for (const b of blocks) {
    if (b.type === "change") b.before = prefix.slice(-MAX_CONTEXT);
    prefix += shownText(b);
  }
  let suffix = "";
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (b.type === "change") b.after = suffix.slice(0, MAX_CONTEXT);
    suffix = shownText(b) + suffix;
  }
  return blocks;
}

function diffWords(oldText: string, newText: string): WordPart[] {
  if (!oldText) return [{ text: newText, kind: "added" }];
  if (!newText) return [{ text: oldText, kind: "removed" }];
  // Match paragraphs first, so a deleted paragraph isn't word-diffed against an edited one
  const a = splitLines(oldText);
  const b = splitLines(newText);
  const parts: WordPart[] = [];
  for (const op of alignLines(a, b)) {
    if (op.type === "removed") parts.push({ text: a[op.i], kind: "removed" });
    else if (op.type === "added") parts.push({ text: b[op.j], kind: "added" });
    else parts.push(...wordDiff(a[op.i], b[op.j]));
  }
  return merge(parts);
}

function wordDiff(oldText: string, newText: string): WordPart[] {
  if (oldText === newText) return [{ text: oldText, kind: "same" }];
  return diffWordsWithSpace(oldText, newText).map(p => ({
    text: p.value,
    kind: p.added ? "added" : p.removed ? "removed" : "same",
  }));
}

/** Lines with their line breaks kept. */
function splitLines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

const words = (line: string) => line.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];

/** Words two lines have in common, and their word counts. */
function overlap(a: string, b: string): { common: number; a: number; b: number } {
  const wa = words(a);
  const wb = words(b);
  const counts = new Map<string, number>();
  for (const w of wb) counts.set(w, (counts.get(w) ?? 0) + 1);
  let common = 0;
  for (const w of wa) {
    const n = counts.get(w) ?? 0;
    if (n > 0) {
      common++;
      counts.set(w, n - 1);
    }
  }
  return { common, a: wa.length, b: wb.length };
}

/** Share of words two lines have in common (0–1). Blank lines only match blank lines. */
export function similarity(a: string, b: string): number {
  const o = overlap(a, b);
  if (!o.a || !o.b) return !o.a && !o.b ? 1 : 0;
  return o.common / Math.max(o.a, o.b);
}

/** Two versions of the same paragraph: mostly the same words, or one mostly inside the other. */
export function isSameParagraph(a: string, b: string): boolean {
  const o = overlap(a, b);
  if (!o.a || !o.b) return !o.a && !o.b;
  return o.common / Math.max(o.a, o.b) >= 0.5 || (o.common >= 3 && o.common / Math.min(o.a, o.b) >= 0.8);
}

type LineOp = { type: "match"; i: number; j: number } | { type: "removed"; i: number } | { type: "added"; j: number };

/** Pair up similar lines (longest common subsequence where "equal" means similar). */
function alignLines(a: string[], b: string[]): LineOp[] {
  const similar = (i: number, j: number) => isSameParagraph(a[i], b[j]);
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = similar(i, j) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: LineOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (similar(i, j) && dp[i][j] === dp[i + 1][j + 1] + 1) ops.push({ type: "match", i: i++, j: j++ });
    else if (dp[i + 1][j] >= dp[i][j + 1]) ops.push({ type: "removed", i: i++ });
    else ops.push({ type: "added", j: j++ });
  }
  while (i < n) ops.push({ type: "removed", i: i++ });
  while (j < m) ops.push({ type: "added", j: j++ });
  return ops;
}

/** Join neighbouring parts of the same kind. */
function merge(parts: WordPart[]): WordPart[] {
  const out: WordPart[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && last.kind === p.kind) last.text += p.text;
    else if (p.text) out.push({ ...p });
  }
  return out;
}

export function hasChanges(blocks: DiffBlock[]): boolean {
  return blocks.some(b => b.type === "change");
}

/** Context lengths tried, shortest first, until one is found exactly once. */
const CONTEXTS = [80, 200, 400];
const MAX_CONTEXT = 400;

function uniqueIndex(haystack: string, needle: string): number {
  if (!needle) return -1;
  const at = haystack.indexOf(needle);
  return at >= 0 && haystack.indexOf(needle, at + 1) < 0 ? at : -1;
}

/**
 * Put the old text of a change back into `current`, the file as it is now. Works if the text
 * that replaced it, or the text around it, can still be found exactly once.
 * Returns the new text, or null if the place can't be found.
 */
export function putBack(current: string, change: Extract<DiffBlock, { type: "change" }>): string | null {
  const replaced = change.newText.trim() !== "";
  // The text that replaced it is still there, once: swap it back
  if (replaced) {
    const at = uniqueIndex(current, change.newText);
    if (at >= 0) return current.slice(0, at) + change.oldText + current.slice(at + change.newText.length);
    if (current.includes(change.newText)) return null; // more than once: can't tell which
  }
  // Insert it after the text that came before it…
  for (const n of CONTEXTS) {
    const before = change.before.slice(-n);
    if (!before) break;
    const at = uniqueIndex(current, before);
    if (at >= 0) return current.slice(0, at + before.length) + change.oldText + current.slice(at + before.length);
    if (n >= change.before.length) break;
  }
  // …or before the text that came after it
  for (const n of CONTEXTS) {
    const after = change.after.slice(0, n);
    if (!after) break;
    const at = uniqueIndex(current, after);
    if (at >= 0) return current.slice(0, at) + change.oldText + current.slice(at);
    if (n >= change.after.length) break;
  }
  if (!change.before && !change.after && !current.trim()) return change.oldText;
  return null;
}
