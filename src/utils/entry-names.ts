/**
 * Names for new and renamed files and folders in the explorer. A name is checked before
 * anything touches the disk, so the writer sees what's wrong while still typing.
 */

export type NameCheck =
  | { ok: true; name: string }
  | { ok: false; error: "empty" | "invalid" | "hidden" | "taken" };

/** Characters no file name may hold on macOS, Windows or Linux. */
const FORBIDDEN = /[/\\:*?"<>|]/;
// eslint-disable-next-line no-control-regex -- control characters are exactly what's refused
const CONTROL = /[\u0000-\u001f]/;

export interface NameContext {
  /** Names already in the folder */
  siblings: string[];
  isDir: boolean;
  /** The entry's current name, when renaming: it doesn't clash with itself */
  current?: string;
}

/**
 * Check a typed name. Spaces around it are dropped, and a file without an extension
 * becomes a Markdown file ("Chapter 3" → "Chapter 3.md").
 */
export function checkName(typed: string, { siblings, isDir, current }: NameContext): NameCheck {
  let name = typed.trim();
  if (!name) return { ok: false, error: "empty" };
  if (FORBIDDEN.test(name) || CONTROL.test(name) || name === "." || name === ".." || /[. ]$/.test(name)) return { ok: false, error: "invalid" };
  if (name.startsWith(".")) return { ok: false, error: "hidden" };
  if (!isDir && !hasExtension(name) && !(current && !hasExtension(current))) name += ".md";
  const lower = name.toLowerCase();
  // Disks on macOS and Windows ignore case: "notes.md" and "Notes.md" are the same file.
  // Renaming to a different case of the same name is fine.
  const clash = siblings.some(s => s.toLowerCase() === lower && s !== current);
  if (clash) return { ok: false, error: "taken" };
  return { ok: true, name };
}

export function hasExtension(name: string): boolean {
  return /\.[^.\s]+$/.test(name) && !name.startsWith(".");
}

/** The part of a name to select when renaming: "chapter001" of "chapter001.md". */
export function stemLength(name: string, isDir: boolean): number {
  if (isDir) return name.length;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? dot : name.length;
}

export const parentOf = (path: string): string => path.replace(/\/[^/]+\/?$/, "") || "/";
export const baseName = (path: string): string => path.replace(/\/+$/, "").split("/").pop() || path;
export const joinPath = (dir: string, name: string): string => `${dir.replace(/\/+$/, "")}/${name}`;

/** Whether `path` is `dir` or inside it. */
export const isWithin = (path: string, dir: string): boolean => path === dir || path.startsWith(dir.replace(/\/+$/, "") + "/");
