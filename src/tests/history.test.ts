import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createGitFs, toFsError, toGitStats, type TauriFsApi } from "../history/fs-adapter";
import {
  setHistoryFs, recordChange, commitProject, findHistoryRoot, getHistory, getChanges, getVersions, recordOnClose,
  turnOnHistory, getRepoState, stamp, relativeTo, onHistoryChange,
} from "../history/service";
import { diffText, putBack, similarity, isSameParagraph } from "../history/diff";
import { shortSummary } from "../components/changes-panel";
import { setHistoryEnabled } from "../state/settings";

describe("Tauri fs adapter", () => {
  it("maps Tauri's error messages to Node error codes", () => {
    expect(toFsError("No such file or directory (os error 2)", "/a").code).toBe("ENOENT");
    expect(toFsError("The system cannot find the path specified. (os error 3)", "/a").code).toBe("ENOENT");
    expect(toFsError("File exists (os error 17)", "/a").code).toBe("EEXIST");
    expect(toFsError("Cannot create a file when that file already exists. (os error 183)", "/a").code).toBe("EEXIST");
    expect(toFsError("Directory not empty (os error 66)", "/a").code).toBe("ENOTEMPTY");
    expect(toFsError("Not a directory (os error 20)", "/a").code).toBe("ENOTDIR");
    expect(toFsError("forbidden path: /a", "/a").code).toBe("EIO");
  });

  it("turns Tauri file info into Node-style stats", () => {
    const s = toGitStats({ isFile: true, isDirectory: false, isSymlink: false, size: 12, mtime: new Date(5000), mode: 0o100644, ino: 7 });
    expect(s.isFile()).toBe(true);
    expect(s.isDirectory()).toBe(false);
    expect([s.size, s.mtimeMs, s.ctimeMs, s.ino, s.mode]).toEqual([12, 5000, 5000, 7, 0o100644]);
    // Windows: no mode or inode
    const w = toGitStats({ isFile: false, isDirectory: true, isSymlink: false, size: 0, mtime: null, mode: null });
    expect(w.mode).toBe(0o40755);
    expect(w.ino).toBe(0);
  });

  function fakeApi(over: Partial<TauriFsApi> = {}): TauriFsApi {
    const fail = async () => { throw "No such file or directory (os error 2)"; };
    return {
      readFile: fail, readTextFile: fail, writeFile: fail, writeTextFile: fail, readDir: fail, mkdir: fail,
      remove: fail, stat: fail, lstat: fail, exists: async () => false, ...over,
    } as TauriFsApi;
  }

  it("reads text or bytes depending on the encoding asked for", async () => {
    const { promises } = createGitFs(fakeApi({
      readTextFile: async () => "text",
      readFile: async () => new Uint8Array([1, 2]),
    }));
    expect(await promises.readFile("/a", { encoding: "utf8" })).toBe("text");
    expect(await promises.readFile("/a", "utf8")).toBe("text");
    expect(await promises.readFile("/a")).toEqual(new Uint8Array([1, 2]));
    await expect(promises.readFile(undefined as unknown as string)).rejects.toMatchObject({ code: "EINVAL" });
  });

  it("asks whether a path exists when the message is unfamiliar", async () => {
    const odd = async () => { throw "Das System kann die Datei nicht finden"; };
    const { promises } = createGitFs(fakeApi({ stat: odd, exists: async () => false }));
    await expect(promises.stat("/missing")).rejects.toMatchObject({ code: "ENOENT" });
    const there = createGitFs(fakeApi({ mkdir: async () => { throw "odd"; }, exists: async () => true }));
    await expect(there.promises.mkdir("/dir")).rejects.toMatchObject({ code: "EEXIST" });
  });

  it("refuses to list a file as a folder", async () => {
    const { promises } = createGitFs(fakeApi({
      stat: async () => ({ isFile: true, isDirectory: false, isSymlink: false, size: 1, mtime: null }),
    }));
    await expect(promises.readdir("/file.md")).rejects.toMatchObject({ code: "ENOTDIR" });
  });
});

describe("history service", () => {
  let base: string;
  let book: string;
  const write = (p: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(book, p)), { recursive: true });
    fs.writeFileSync(path.join(book, p), text);
  };

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), "flaire-history-"));
    book = path.join(base, "My Novel");
    fs.mkdirSync(path.join(book, ".flaire"), { recursive: true });
    write("Chapters/chapter001.md", "# Chapter 1\n");
    setHistoryFs(fs);
    setHistoryEnabled(true);
  });
  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  it("finds the book a file belongs to, and nothing outside books", async () => {
    expect(await findHistoryRoot(path.join(book, "Chapters/chapter001.md"))).toBe(book);
    expect(await findHistoryRoot(path.join(book, "Chapters"))).toBe(book);
    fs.mkdirSync(path.join(base, "Loose"));
    expect(await findHistoryRoot(path.join(base, "Loose/notes.md"))).toBeNull();
  });

  it("starts the history on the first save, then records each change with date and time", async () => {
    const seen: string[] = [];
    onHistoryChange(root => seen.push(root));
    await recordChange(path.join(book, "Chapters/chapter001.md"), "Saved");
    expect(await getRepoState(book)).toBe("auto");

    write("Chapters/chapter001.md", "# Chapter 1\n\nThe storm came.\n");
    const r = await recordChange(path.join(book, "Chapters/chapter001.md"), "Saved");
    expect(r?.changes).toEqual([{ path: "Chapters/chapter001.md", kind: "modified" }]);
    expect(await recordChange(path.join(book, "Chapters/chapter001.md"), "Saved")).toBeNull(); // nothing new

    const log = await getHistory(book);
    expect(log.map(e => e.summary)).toEqual(["Saved Chapters/chapter001.md", "Saved Chapters/chapter001.md"]);
    expect(log[0].message).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2} · Saved Chapters\/chapter001\.md$/);
    expect(seen).toEqual([book, book]);

    const v = await getVersions(book, log[0].oid, "Chapters/chapter001.md");
    expect(v).toEqual({ before: "# Chapter 1\n", after: "# Chapter 1\n\nThe storm came.\n" });
  });

  it("records renames and deletions, so deleted files can be read back", async () => {
    write("Chapters/chapter002.md", "# Two\n");
    await commitProject(book, "Started the book");
    fs.renameSync(path.join(book, "Chapters/chapter002.md"), path.join(book, "Chapters/storm.md"));
    await recordChange(path.join(book, "Chapters/storm.md"), "Renamed chapter002.md to");
    fs.rmSync(path.join(book, "Chapters/storm.md"));
    await recordChange(path.join(book, "Chapters/storm.md"), "Deleted");

    const [deleted, renamed] = await getHistory(book);
    expect(renamed.summary).toBe("Renamed chapter002.md to Chapters/storm.md");
    expect(await getChanges(book, renamed.oid)).toEqual(expect.arrayContaining([
      { path: "Chapters/chapter002.md", kind: "deleted" },
      { path: "Chapters/storm.md", kind: "added" },
    ]));
    expect(deleted.summary).toBe("Deleted Chapters/storm.md");
    expect(await getVersions(book, deleted.oid, "Chapters/storm.md")).toEqual({ before: "# Two\n", after: null });
  });

  it("commits one change at a time even when saves overlap", async () => {
    await commitProject(book, "start");
    const saves = [1, 2, 3].map(async n => {
      write(`Chapters/c${n}.md`, `# ${n}\n`);
      return recordChange(path.join(book, `Chapters/c${n}.md`), "Saved");
    });
    await Promise.all(saves);
    const log = await getHistory(book);
    expect(log.length).toBeGreaterThanOrEqual(2);
    expect(fs.readdirSync(path.join(book, "Chapters")).sort()).toEqual(["c1.md", "c2.md", "c3.md", "chapter001.md"]);
    // Everything ended up committed
    expect(await commitProject(book, "check")).toBeNull();
  });

  it("does nothing when turned off or outside a book", async () => {
    setHistoryEnabled(false);
    expect(await recordChange(path.join(book, "Chapters/chapter001.md"), "Saved")).toBeNull();
    expect(fs.existsSync(path.join(book, ".git"))).toBe(false);
    setHistoryEnabled(true);
    fs.mkdirSync(path.join(base, "Loose"));
    fs.writeFileSync(path.join(base, "Loose/a.md"), "a");
    expect(await recordChange(path.join(base, "Loose/a.md"), "Saved")).toBeNull();
  });

  it("can start history for any folder", async () => {
    const loose = path.join(base, "Loose");
    fs.mkdirSync(loose);
    fs.writeFileSync(path.join(loose, "a.md"), "a");
    await turnOnHistory(loose);
    expect(fs.existsSync(path.join(loose, ".flaire"))).toBe(true);
    expect((await getHistory(loose))[0].summary).toBe("Started keeping history");
  });

  it("records every open book when Flaire closes", async () => {
    await commitProject(book, "start");
    write("Plot/main.md", "# Plot\n");
    await recordOnClose([path.join(book, "Chapters/chapter001.md"), path.join(book, "Chapters"), null]);
    const [last] = await getHistory(book);
    expect(last.summary).toBe("Closed Flaire");
    expect(await getChanges(book, last.oid)).toEqual([{ path: "Plot/main.md", kind: "added" }]);
  });

  it("gives up rather than keep Flaire from closing", async () => {
    vi.useFakeTimers();
    try {
      const done = vi.fn();
      const never = new Promise<never>(() => {});
      setHistoryFs({ promises: { stat: () => never } });
      void recordOnClose([path.join(book, "x.md")], 1000).then(done);
      await vi.advanceTimersByTimeAsync(1001);
      expect(done).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("formats dates and paths", () => {
    expect(stamp(new Date(2026, 11, 5, 9, 7))).toBe("2026-12-05 09:07");
    expect(relativeTo("/b/My Novel", "/b/My Novel/Chapters/a.md")).toBe("Chapters/a.md");
    expect(relativeTo("C:\\Books\\Novel", "C:\\Books\\Novel\\Plot\\main.md")).toBe("Plot/main.md");
  });
});

describe("diff and put back", () => {
  const OLD = "# Chapter 1\n\nThe storm came at noon.\n\nMara climbed the stairs.\n\nShe was afraid.\n\nThe door banged.\n";
  const NEW = "# Chapter 1\n\nThe storm came at dusk.\n\nMara climbed the stairs.\n\nThe door banged.\n";

  it("shows changed paragraphs with the changed words", () => {
    const blocks = diffText(OLD, NEW);
    const changes = blocks.filter(b => b.type === "change");
    expect(changes).toHaveLength(2);
    const [edit, removal] = changes as Extract<typeof blocks[number], { type: "change" }>[];
    expect(edit.words.filter(w => w.kind === "removed").map(w => w.text)).toEqual(["noon"]);
    expect(edit.words.filter(w => w.kind === "added").map(w => w.text)).toEqual(["dusk"]);
    expect(removal.oldText).toBe("She was afraid.\n\n");
    expect(removal.newText).toBe("");
  });

  it("matches paragraphs before comparing words, so rewrites stay readable", () => {
    const before = "She was afraid. If the light went out tonight, every ship would be lost.\n\nBelow, the door banged once, then again.\n";
    const after = "Below, the door banged once, then again. Somebody was down there.\n";
    const [change] = diffText(before, after).filter(b => b.type === "change") as Extract<ReturnType<typeof diffText>[number], { type: "change" }>[];
    expect(change.words).toEqual([
      { text: "She was afraid. If the light went out tonight, every ship would be lost.\n\n", kind: "removed" },
      { text: "Below, the door banged once, then again.", kind: "same" },
      { text: " Somebody was down there.", kind: "added" },
      { text: "\n", kind: "same" },
    ]);
    expect(similarity("The storm came at noon.", "The storm came at dusk.")).toBe(0.8);
    expect(similarity("\n", "Text\n")).toBe(0);
    expect(isSameParagraph("Below, the door banged once.", "Below, the door banged once, then again. Somebody was down there, and they knew her name.")).toBe(true);
    expect(isSameParagraph("Yes.", "Yes, she said, and left the room in a hurry.")).toBe(false);
  });

  it("shortens paths in the list of changes", () => {
    expect(shortSummary("Saved Chapters/chapter001.md")).toBe("Saved chapter001.md");
    expect(shortSummary("Renamed chapter002.md to Chapters/storm.md")).toBe("Renamed chapter002.md to storm.md");
    expect(shortSummary("Closed Flaire")).toBe("Closed Flaire");
  });

  it("puts a removed paragraph back where it was", () => {
    const removal = diffText(OLD, NEW).filter(b => b.type === "change")[1] as Extract<ReturnType<typeof diffText>[number], { type: "change" }>;
    expect(putBack(NEW, removal)).toBe(OLD.replace("noon", "dusk"));
    // Still works after other edits elsewhere in the file
    const later = NEW.replace("# Chapter 1", "# The Storm") + "\nA new ending.\n";
    expect(putBack(later, removal)).toContain("Mara climbed the stairs.\n\nShe was afraid.\n\nThe door banged.");
  });

  it("swaps replaced text back, and refuses when the place is gone or ambiguous", () => {
    const edit = diffText(OLD, NEW).find(b => b.type === "change") as Extract<ReturnType<typeof diffText>[number], { type: "change" }>;
    expect(putBack(NEW, edit)).toContain("The storm came at noon.");
    expect(putBack("Nothing like it.\n", edit)).toBeNull();
    const twice = "The storm came at dusk.\n\nThe storm came at dusk.\n";
    expect(putBack(twice, edit)).toBeNull();
  });
});
