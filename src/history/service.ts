import { createGitFs } from "./fs-adapter";
import type { AnyFs, FileChange, HistoryEntry, RepoState } from "./git";
import { PROJECT_DIR } from "../spellcheck/dictionaries";
import { getSettings, getGitCredentials } from "../state/settings";
import { isTauri } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import type { PushOutcome } from "./remote";

// isomorphic-git is loaded only when a book's history is first needed
const loadGit = () => import("./git");
const loadRemote = () => import("./remote");

type FetchLike = (input: string, init?: { method?: string; headers?: Record<string, string>; body?: Uint8Array }) => Promise<Response>;
/** In the app, pushes go through Tauri's HTTP plugin: git servers don't allow browser origins. */
let pushFetch: FetchLike | null = null;
/** Use another fetch for pushes (tests). */
export function setPushFetch(next: FetchLike | null): void {
  pushFetch = next;
}
const fetchForPush = (): FetchLike => pushFetch ?? (isTauri() ? tauriFetch as FetchLike : globalThis.fetch.bind(globalThis) as FetchLike);

let fs: AnyFs = createGitFs();
/** Use another fs (tests use Node's). */
export function setHistoryFs(next: AnyFs): void {
  fs = next;
  rootCache.clear();
}

const norm = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "");
const parentOf = (p: string) => norm(p).replace(/\/[^/]*$/, "") || "/";

/** "2026-12-25 14:03" in local time. */
export function stamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A path relative to the project folder, with forward slashes. */
export function relativeTo(root: string, path: string): string {
  const r = norm(root);
  const p = norm(path);
  return p.startsWith(r + "/") ? p.slice(r.length + 1) : p;
}

const rootCache = new Map<string, string | null>();

async function isDir(path: string): Promise<boolean> {
  try {
    return (await fs.promises.stat(path)).isDirectory();
  } catch {
    return false;
  }
}

/** The book project a path belongs to: the nearest folder with a `.flaire` folder, or null. */
export async function findHistoryRoot(path: string): Promise<string | null> {
  const start = (await isDir(path)) ? norm(path) : parentOf(path);
  if (rootCache.has(start)) return rootCache.get(start)!;
  let root: string | null = null;
  for (let dir = start, i = 0; i < 12; i++) {
    if (await isDir(`${dir}/${PROJECT_DIR}`)) {
      root = dir;
      break;
    }
    const up = parentOf(dir);
    if (up === dir) break;
    dir = up;
  }
  rootCache.set(start, root);
  return root;
}

/** Forget which folders are books (after a folder becomes one). */
export function forgetProjectRoots(): void {
  rootCache.clear();
}

const queues = new Map<string, Promise<unknown>>();

/** Run git work for a project one task at a time; isomorphic-git must not write concurrently. */
function enqueue<T>(root: string, task: () => Promise<T>): Promise<T> {
  const prev = queues.get(root) ?? Promise.resolve();
  const next = prev.then(task, task);
  queues.set(root, next.catch(() => undefined));
  return next;
}

let listeners: Array<(root: string) => void> = [];
export function onHistoryChange(fn: (root: string) => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter(l => l !== fn); };
}
const notify = (root: string) => listeners.forEach(fn => fn(root));

export function isHistoryEnabled(): boolean {
  return getSettings().historyEnabled !== false;
}

export interface RecordResult {
  root: string;
  changes: FileChange[];
}

/**
 * Commit everything that changed in the book `path` belongs to, with a message such as
 * "2026-12-25 14:03 · Saved Chapters/chapter001.md". Starts the history the first time.
 * Does nothing outside book projects, in repositories Flaire doesn't manage, or when turned off.
 */
export async function recordChange(path: string, action: string, { describe = true } = {}): Promise<RecordResult | null> {
  if (!isHistoryEnabled()) return null;
  const root = await findHistoryRoot(path);
  if (!root) return null;
  const what = describe && norm(path) !== norm(root) ? ` ${relativeTo(root, path)}` : "";
  return commitProject(root, `${action}${what}`);
}

/** Commit all changes in a project with the given description. */
export async function commitProject(root: string, description: string): Promise<RecordResult | null> {
  if (!isHistoryEnabled()) return null;
  try {
    const result = await enqueue(root, async () => {
      const git = await loadGit();
      const repo = { fs, dir: root };
      const state = await git.repoState(repo);
      if (state === "external") return null;
      const message = `${stamp()} · ${description}`;
      if (state === "none") {
        await git.initRepo(repo, message);
        return { root, changes: [] };
      }
      const r = await git.commitAll(repo, message);
      return r ? { root, changes: r.changes } : null;
    });
    if (result) notify(root);
    return result;
  } catch (e) {
    console.error("Could not record the change in the book's history:", e);
    return null;
  }
}

/** Start keeping history for a folder: make it a book project if needed, then commit it. */
export async function turnOnHistory(dir: string): Promise<void> {
  const root = norm(dir);
  if (!(await isDir(`${root}/${PROJECT_DIR}`))) await fs.promises.mkdir(`${root}/${PROJECT_DIR}`);
  rootCache.clear();
  await enqueue(root, async () => {
    const git = await loadGit();
    await git.initRepo({ fs, dir: root }, `${stamp()} · Started keeping history`);
  });
  notify(root);
}

export async function getRepoState(root: string): Promise<RepoState> {
  const git = await loadGit();
  return git.repoState({ fs, dir: root });
}

export async function getHistory(root: string, depth = 200): Promise<HistoryEntry[]> {
  const git = await loadGit();
  return enqueue(root, () => git.listHistory({ fs, dir: root }, depth));
}

export async function getChanges(root: string, oid: string): Promise<FileChange[]> {
  const git = await loadGit();
  return enqueue(root, () => git.changesIn({ fs, dir: root }, oid));
}

/** A file's text before and after a commit (null where it didn't exist). */
export async function getVersions(root: string, oid: string, filepath: string): Promise<{ before: string | null; after: string | null }> {
  const git = await loadGit();
  return enqueue(root, async () => {
    const repo = { fs, dir: root };
    const parent = await git.parentOf(repo, oid);
    return {
      before: parent ? await git.readFileAt(repo, parent, filepath) : null,
      after: await git.readFileAt(repo, oid, filepath),
    };
  });
}

/** The address of the project's remote repository, or null. */
export async function getRemote(root: string): Promise<string | null> {
  const remote = await loadRemote();
  return enqueue(root, () => remote.getRemoteUrl({ fs, dir: root }));
}

/** Set (or, with null, remove) the project's remote repository. */
export async function setRemote(root: string, url: string | null): Promise<void> {
  const remote = await loadRemote();
  await enqueue(root, () => remote.setRemoteUrl({ fs, dir: root }, url));
  notify(root);
}

/** Push the project's history to its remote, with the username and token remembered for it. */
export async function pushProject(root: string): Promise<PushOutcome> {
  const remote = await loadRemote();
  const url = await getRemote(root);
  if (!url) return { ok: false, reason: "other", detail: "no remote" };
  return enqueue(root, () => remote.pushRepo({ fs, dir: root }, getGitCredentials(url), fetchForPush()));
}

/**
 * Commit every book project the given paths belong to (open files, the explorer's folder).
 * Used when Flaire closes; gives up after `timeoutMs` so closing never hangs.
 */
export async function recordOnClose(paths: (string | null | undefined)[], timeoutMs = 4000): Promise<void> {
  if (!isHistoryEnabled()) return;
  const work = (async () => {
    const roots = new Set<string>();
    for (const p of paths) {
      if (!p) continue;
      const root = await findHistoryRoot(p);
      if (root) roots.add(root);
    }
    await Promise.all([...roots].map(root => commitProject(root, "Closed Flaire")));
  })();
  await Promise.race([work, new Promise(resolve => setTimeout(resolve, timeoutMs))]);
}
