import "./buffer-polyfill";
import git from "isomorphic-git";

/** Any fs isomorphic-git accepts: Node's, or the Tauri adapter. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyFs = any;

export interface Repo {
  fs: AnyFs;
  /** The project folder (the work tree). */
  dir: string;
}

export interface HistoryEntry {
  oid: string;
  /** The commit message without its date prefix, e.g. "Saved Chapters/chapter001.md". */
  summary: string;
  message: string;
  /** Milliseconds since the epoch. */
  time: number;
}

export type ChangeKind = "added" | "modified" | "deleted";

export interface FileChange {
  path: string;
  kind: ChangeKind;
}

export const AUTHOR = { name: "Flaire", email: "flaire@localhost" };
/** Marks a repository whose history Flaire keeps automatically. */
export const AUTO_KEY = "flaire.autocommit";

const GITIGNORE = "# Files Flaire does not keep in the book's history\n.DS_Store\nThumbs.db\ndesktop.ini\n*.swp\n*~\n";

export type RepoState = "none" | "auto" | "external";

/** none: no repository; auto: Flaire keeps its history; external: a repository someone else manages. */
export async function repoState({ fs, dir }: Repo): Promise<RepoState> {
  try {
    await fs.promises.stat(`${dir}/.git`);
  } catch {
    return "none";
  }
  const auto = await git.getConfig({ fs, dir, path: AUTO_KEY }).catch(() => undefined);
  return auto === true || auto === "true" ? "auto" : "external";
}

/** Create the repository (if needed), mark it as Flaire's and commit what is there. */
export async function initRepo(repo: Repo, message: string, { timestamp }: { timestamp?: number } = {}): Promise<void> {
  const { fs, dir } = repo;
  if ((await repoState(repo)) === "none") {
    await git.init({ fs, dir, defaultBranch: "main" });
    try {
      await fs.promises.stat(`${dir}/.gitignore`);
    } catch {
      await fs.promises.writeFile(`${dir}/.gitignore`, GITIGNORE, "utf8");
    }
  }
  await git.setConfig({ fs, dir, path: AUTO_KEY, value: "true" });
  await commitAll(repo, message, { allowEmpty: true, timestamp });
}

/**
 * Stage every change in the work tree (new, edited and deleted files) and commit it.
 * Returns the files changed, or null when there was nothing to commit.
 */
export async function commitAll(
  { fs, dir }: Repo,
  message: string,
  { allowEmpty = false, timestamp }: { allowEmpty?: boolean; timestamp?: number } = {},
): Promise<{ oid: string; changes: FileChange[] } | null> {
  const cache = {};
  const matrix = await git.statusMatrix({ fs, dir, cache });
  const changes: FileChange[] = [];
  for (const [filepath, head, workdir, stage] of matrix) {
    if (head === 1 && workdir === 1 && stage === 1) continue;
    if (workdir === 0) {
      if (stage !== 0) await git.remove({ fs, dir, filepath, cache });
      if (head === 1) changes.push({ path: filepath, kind: "deleted" });
    } else {
      await git.add({ fs, dir, filepath, cache });
      if (head === 0) changes.push({ path: filepath, kind: "added" });
      else if (workdir === 2) changes.push({ path: filepath, kind: "modified" });
    }
  }
  const hasHead = await git.resolveRef({ fs, dir, ref: "HEAD" }).then(() => true, () => false);
  if (changes.length === 0 && hasHead && !allowEmpty) return null;
  const author = timestamp === undefined ? AUTHOR : { ...AUTHOR, timestamp: Math.floor(timestamp / 1000) };
  const oid = await git.commit({ fs, dir, message, author, committer: author, cache });
  return { oid, changes };
}

/** Commits, newest first. */
export async function listHistory({ fs, dir }: Repo, depth = 200): Promise<HistoryEntry[]> {
  try {
    const commits = await git.log({ fs, dir, depth });
    return commits.map(c => ({
      oid: c.oid,
      message: c.commit.message.trim(),
      summary: summaryOf(c.commit.message),
      time: c.commit.committer.timestamp * 1000,
    }));
  } catch {
    return []; // no commits yet
  }
}

/** "2026-12-25 14:03 · Saved X" → "Saved X" */
export function summaryOf(message: string): string {
  const first = message.trim().split("\n")[0];
  return first.replace(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}\s*·\s*/, "");
}

/** The files a commit added, changed or deleted compared with its parent. */
export async function changesIn({ fs, dir }: Repo, oid: string): Promise<FileChange[]> {
  const { commit } = await git.readCommit({ fs, dir, oid });
  const parent = commit.parent[0];
  const trees = parent ? [git.TREE({ ref: parent }), git.TREE({ ref: oid })] : [git.TREE({ ref: oid })];
  const result = await git.walk({
    fs,
    dir,
    trees,
    map: async (filepath, entries) => {
      if (filepath === ".") return undefined;
      const [a, b] = parent ? entries : [null, entries[0]];
      const aType = a ? await a.type() : undefined;
      const bType = b ? await b.type() : undefined;
      if (aType === "tree" || bType === "tree") return undefined; // descend
      if (!aType && bType === "blob") return { path: filepath, kind: "added" };
      if (aType === "blob" && !bType) return { path: filepath, kind: "deleted" };
      if (aType === "blob" && bType === "blob" && (await a!.oid()) !== (await b!.oid())) return { path: filepath, kind: "modified" };
      return undefined;
    },
  });
  return (result as (FileChange | undefined)[]).filter((c): c is FileChange => !!c);
}

/** A file's text as it was in a commit, or null if it didn't exist there (or isn't text). */
export async function readFileAt({ fs, dir }: Repo, oid: string, filepath: string): Promise<string | null> {
  try {
    const { blob } = await git.readBlob({ fs, dir, oid, filepath });
    if (blob.includes(0)) return null; // binary
    return new TextDecoder().decode(blob);
  } catch {
    return null;
  }
}

/** The parent of a commit, or null for the first one. */
export async function parentOf({ fs, dir }: Repo, oid: string): Promise<string | null> {
  const { commit } = await git.readCommit({ fs, dir, oid });
  return commit.parent[0] ?? null;
}
