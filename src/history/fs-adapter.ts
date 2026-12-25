import * as tauriFs from "@tauri-apps/plugin-fs";

/** The parts of @tauri-apps/plugin-fs the adapter uses (injectable for tests). */
export interface TauriFsApi {
  readFile(path: string): Promise<Uint8Array>;
  readTextFile(path: string): Promise<string>;
  writeFile(path: string, data: Uint8Array): Promise<void>;
  writeTextFile(path: string, data: string): Promise<void>;
  readDir(path: string): Promise<{ name: string }[]>;
  mkdir(path: string, options?: { recursive?: boolean }): Promise<void>;
  remove(path: string, options?: { recursive?: boolean }): Promise<void>;
  stat(path: string): Promise<TauriFileInfo>;
  lstat(path: string): Promise<TauriFileInfo>;
  exists(path: string): Promise<boolean>;
}

export interface TauriFileInfo {
  isFile: boolean;
  isDirectory: boolean;
  isSymlink: boolean;
  size: number;
  mtime: Date | null;
  birthtime?: Date | null;
  dev?: number | null;
  ino?: number | null;
  mode?: number | null;
  uid?: number | null;
  gid?: number | null;
}

/** Node-style stats, as isomorphic-git expects them. */
export interface GitStats {
  type: "file" | "dir" | "symlink";
  mode: number;
  size: number;
  ino: number;
  uid: number;
  gid: number;
  dev: number;
  mtimeMs: number;
  ctimeMs: number;
  isFile(): boolean;
  isDirectory(): boolean;
  isSymbolicLink(): boolean;
}

type ErrorCode = "ENOENT" | "EEXIST" | "ENOTEMPTY" | "ENOTDIR" | "EISDIR";

export class FsError extends Error {
  constructor(public code: ErrorCode | string, message: string) {
    super(message);
  }
}

const PATTERNS: [ErrorCode, RegExp][] = [
  // Rust io::Error messages (and their raw os error numbers on Unix and Windows)
  ["ENOENT", /no such file|not found|cannot find|os error 2\b|os error 3\b/i],
  ["EEXIST", /already exists|file exists|os error 17\b|os error 183\b/i],
  ["ENOTEMPTY", /not empty|os error 39\b|os error 66\b|os error 145\b/i],
  ["ENOTDIR", /not a directory|os error 20\b|os error 267\b/i],
  ["EISDIR", /is a directory|os error 21\b/i],
];

/** Turn a Tauri error (a plain string) into an error with a Node-style `code`. */
export function toFsError(e: unknown, path: string): FsError {
  if (e instanceof FsError) return e;
  const message = e instanceof Error ? e.message : String(e);
  const match = PATTERNS.find(([, re]) => re.test(message));
  return new FsError(match ? match[0] : "EIO", `${message} (${path})`);
}

const S_IFMT = 0o170000;

export function toGitStats(info: TauriFileInfo): GitStats {
  const type = info.isSymlink ? "symlink" : info.isDirectory ? "dir" : "file";
  const fallback = type === "dir" ? 0o40755 : type === "symlink" ? 0o120000 : 0o100644;
  // Windows has no mode; some platforms give permission bits without the file type
  const mode = info.mode && info.mode & S_IFMT ? info.mode : fallback;
  const mtimeMs = info.mtime ? info.mtime.getTime() : 0;
  return {
    type,
    mode,
    size: info.size,
    ino: info.ino ?? 0,
    uid: info.uid ?? 0,
    gid: info.gid ?? 0,
    dev: info.dev ?? 0,
    mtimeMs,
    ctimeMs: mtimeMs,
    isFile: () => type === "file",
    isDirectory: () => type === "dir",
    isSymbolicLink: () => type === "symlink",
  };
}

/** "/book/." → "/book", "/book/./a" → "/book/a", "/book//a" → "/book/a" (isomorphic-git builds such paths). */
export function cleanPath(path: string): string {
  const cleaned = path.replace(/(?<!^)\/{2,}/g, "/").replace(/\/\.(?=\/|$)/g, "");
  return cleaned || "/";
}

const isUtf8 = (opts: unknown) =>
  opts === "utf8" || (typeof opts === "object" && opts !== null && (opts as { encoding?: string }).encoding === "utf8");

/**
 * A promise-based `fs` for isomorphic-git on top of Tauri's file API. Errors are mapped to the
 * Node codes isomorphic-git relies on (ENOENT, EEXIST, …).
 */
export function createGitFs(api: TauriFsApi = tauriFs as unknown as TauriFsApi) {
  async function run<T>(path: string, op: () => Promise<T>, missingCheck = true): Promise<T> {
    try {
      return await op();
    } catch (e) {
      const err = toFsError(e, path);
      // Messages differ between platforms: if we can't tell, ask whether the path exists
      if (err.code === "EIO" && missingCheck) {
        const there = await api.exists(path).catch(() => true);
        if (!there) throw new FsError("ENOENT", err.message);
      }
      throw err;
    }
  }

  const promises = {
    async readFile(path: string, opts?: unknown): Promise<Uint8Array | string> {
      // isomorphic-git probes the API with readFile() and no path
      if (typeof path !== "string") throw new FsError("EINVAL", "No path given");
      path = cleanPath(path);
      return run<Uint8Array | string>(path, () => (isUtf8(opts) ? api.readTextFile(path) : api.readFile(path)));
    },
    async writeFile(path: string, data: Uint8Array | string): Promise<void> {
      path = cleanPath(path);
      return run(path, () =>
        typeof data === "string" ? api.writeTextFile(path, data) : api.writeFile(path, new Uint8Array(data)));
    },
    async unlink(path: string): Promise<void> {
      path = cleanPath(path);
      return run(path, () => api.remove(path));
    },
    async readdir(path: string): Promise<string[]> {
      path = cleanPath(path);
      return run(path, async () => {
        const info = await api.stat(path);
        if (!info.isDirectory) throw new FsError("ENOTDIR", `Not a directory (${path})`);
        return (await api.readDir(path)).map(e => e.name).filter(Boolean);
      });
    },
    async mkdir(path: string): Promise<void> {
      path = cleanPath(path);
      return run(path, async () => {
        try {
          await api.mkdir(path);
        } catch (e) {
          const err = toFsError(e, path);
          if (err.code === "EIO" && (await api.exists(path).catch(() => false))) throw new FsError("EEXIST", err.message);
          throw err;
        }
      });
    },
    async rmdir(path: string): Promise<void> {
      path = cleanPath(path);
      return run(path, () => api.remove(path));
    },
    async stat(path: string): Promise<GitStats> {
      path = cleanPath(path);
      return run(path, async () => toGitStats(await api.stat(path)));
    },
    async lstat(path: string): Promise<GitStats> {
      path = cleanPath(path);
      return run(path, async () => toGitStats(await api.lstat(path)));
    },
    async readlink(path: string): Promise<string> {
      throw new FsError("ENOENT", `Symbolic links are not supported (${path})`);
    },
    async symlink(_target: string, path: string): Promise<void> {
      throw new FsError("EIO", `Symbolic links are not supported (${path})`);
    },
  };
  return { promises };
}

export type GitFs = ReturnType<typeof createGitFs>;
