/**
 * An in-memory file system answering Tauri's fs plugin commands, for the online demo.
 * Behaves like a disk where it matters: writing into a missing folder fails, mtimes change
 * on every write, and errors carry the same messages Tauri gives.
 */
export class MemoryFs {
  readonly files = new Map<string, Uint8Array>();
  readonly dirs = new Set<string>(["/"]);
  private mtimes = new Map<string, number>();
  private clock = Date.now();

  static clean(path: string): string {
    const p = path.replace(/\\/g, "/").replace(/\/{2,}/g, "/").replace(/\/\.(?=\/|$)/g, "").replace(/\/+$/, "");
    return p || "/";
  }

  static parent(path: string): string {
    return MemoryFs.clean(path).replace(/\/[^/]*$/, "") || "/";
  }

  private missing(path: string): never {
    throw `No such file or directory (os error 2): ${path}`;
  }

  exists(path: string): boolean {
    const p = MemoryFs.clean(path);
    return this.files.has(p) || this.dirs.has(p);
  }

  mkdir(path: string, recursive = false): void {
    const p = MemoryFs.clean(path);
    if (recursive) {
      for (let d = p; !this.dirs.has(d); d = MemoryFs.parent(d)) {
        if (this.files.has(d)) throw `File exists (os error 17): ${d}`;
        this.dirs.add(d);
      }
      return;
    }
    if (this.exists(p)) throw `File exists (os error 17): ${p}`;
    if (!this.dirs.has(MemoryFs.parent(p))) this.missing(p);
    this.dirs.add(p);
  }

  write(path: string, data: Uint8Array | string): void {
    const p = MemoryFs.clean(path);
    if (this.dirs.has(p)) throw `Is a directory (os error 21): ${p}`;
    if (!this.dirs.has(MemoryFs.parent(p))) this.missing(p);
    this.files.set(p, typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data));
    this.mtimes.set(p, (this.clock += 1000));
  }

  /** Write a file, creating its folders. */
  put(path: string, text: string): void {
    this.mkdir(MemoryFs.parent(path), true);
    this.write(path, text);
  }

  read(path: string): Uint8Array {
    const p = MemoryFs.clean(path);
    const data = this.files.get(p);
    if (!data) {
      if (this.dirs.has(p)) throw `Is a directory (os error 21): ${p}`;
      this.missing(p);
    }
    return data;
  }

  readText(path: string): string {
    return new TextDecoder().decode(this.read(path));
  }

  readDir(path: string): { name: string; isDirectory: boolean; isFile: boolean; isSymlink: boolean }[] {
    const p = MemoryFs.clean(path);
    if (!this.dirs.has(p)) {
      if (this.files.has(p)) throw `Not a directory (os error 20): ${p}`;
      this.missing(p);
    }
    const prefix = p === "/" ? "/" : p + "/";
    const out = new Map<string, boolean>();
    for (const d of this.dirs) if (d !== p && d.startsWith(prefix) && !d.slice(prefix.length).includes("/")) out.set(d.slice(prefix.length), true);
    for (const f of this.files.keys()) if (f.startsWith(prefix) && !f.slice(prefix.length).includes("/")) out.set(f.slice(prefix.length), false);
    return [...out].sort(([a], [b]) => a.localeCompare(b))
      .map(([name, isDirectory]) => ({ name, isDirectory, isFile: !isDirectory, isSymlink: false }));
  }

  stat(path: string) {
    const p = MemoryFs.clean(path);
    const isDirectory = this.dirs.has(p);
    if (!isDirectory && !this.files.has(p)) this.missing(p);
    return {
      isFile: !isDirectory, isDirectory, isSymlink: false,
      size: isDirectory ? 0 : this.files.get(p)!.length,
      mtime: isDirectory ? null : this.mtimes.get(p) ?? null, atime: null, birthtime: null,
      readonly: false, fileAttributes: null, dev: 1, ino: 0, mode: isDirectory ? 0o40755 : 0o100644,
      nlink: 1, uid: 0, gid: 0, rdev: 0, blksize: 0, blocks: 0,
    };
  }

  remove(path: string, recursive = false): void {
    const p = MemoryFs.clean(path);
    if (this.files.delete(p)) {
      this.mtimes.delete(p);
      return;
    }
    if (!this.dirs.has(p)) this.missing(p);
    const inside = (x: string) => x.startsWith(p + "/");
    const children = [...this.files.keys(), ...this.dirs].filter(inside);
    if (children.length && !recursive) throw `Directory not empty (os error 66): ${p}`;
    for (const c of children) {
      this.files.delete(c);
      this.dirs.delete(c);
    }
    this.dirs.delete(p);
  }

  rename(from: string, to: string): void {
    const a = MemoryFs.clean(from);
    const b = MemoryFs.clean(to);
    if (!this.dirs.has(MemoryFs.parent(b))) this.missing(b);
    if (this.files.has(a)) {
      this.write(b, this.files.get(a)!);
      this.files.delete(a);
      return;
    }
    if (!this.dirs.has(a)) this.missing(a);
    const move = (x: string) => (x === a || x.startsWith(a + "/") ? b + x.slice(a.length) : x);
    for (const d of [...this.dirs]) if (move(d) !== d) { this.dirs.delete(d); this.dirs.add(move(d)); }
    for (const [f, v] of [...this.files]) if (move(f) !== f) { this.files.delete(f); this.files.set(move(f), v); }
  }

  /** Answer a `plugin:fs|…` command the way Tauri's fs plugin would. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handle(command: string, args: any, options?: { headers?: Record<string, string> }): unknown {
    const headerPath = () => decodeURIComponent(options?.headers?.path ?? "");
    // A copy as a typed array: Tauri's API accepts it in every realm (an ArrayBuffer fails its instanceof check in tests)
    const buffer = (data: Uint8Array) => data.slice();
    switch (command) {
      case "read_text_file":
      case "read_file":
        return buffer(this.read(args.path));
      case "write_text_file":
      case "write_file":
        this.write(headerPath(), args as Uint8Array);
        return null;
      case "read_dir":
        return this.readDir(args.path);
      case "mkdir":
        this.mkdir(args.path, !!args.options?.recursive);
        return null;
      case "remove":
        this.remove(args.path, !!args.options?.recursive);
        return null;
      case "rename":
        this.rename(args.oldPath, args.newPath);
        return null;
      case "exists":
        return this.exists(args.path);
      case "stat":
      case "lstat":
        return this.stat(args.path);
      default:
        throw `The online demo can't do ${command}`;
    }
  }
}
