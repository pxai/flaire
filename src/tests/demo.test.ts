import { describe, it, expect, beforeEach, vi } from "vitest";
import { MemoryFs } from "../demo/memory-fs";
import { installFakeTauri, seedBook, stepDate } from "../demo";
import { BOOK_DIR, BOOK_FILES, DEMO_ROOT, HISTORY } from "../demo/book";
import { readTextFile, writeTextFile, readDir, mkdir, remove, rename, exists, stat } from "@tauri-apps/plugin-fs";
import { open, save } from "@tauri-apps/plugin-dialog";
import { createGitFs } from "../history/fs-adapter";
import { listHistory, changesIn, readFileAt } from "../history/git";
import { BOOK_LAYOUT } from "../utils/book-project";

describe("memory file system", () => {
  let fs: MemoryFs;
  beforeEach(() => {
    fs = new MemoryFs();
    installFakeTauri(fs);
  });

  it("answers Tauri's fs commands like a disk", async () => {
    await mkdir("/Book/Chapters", { recursive: true });
    await writeTextFile("/Book/Chapters/one.md", "# One\n");
    expect(await readTextFile("/Book/Chapters/one.md")).toBe("# One\n");
    expect(await exists("/Book/Chapters")).toBe(true);
    expect((await stat("/Book/Chapters/one.md")).size).toBe(6);
    expect((await readDir("/Book")).map(e => [e.name, e.isDirectory])).toEqual([["Chapters", true]]);

    await rename("/Book/Chapters", "/Book/Drafts");
    expect(await readTextFile("/Book/Drafts/one.md")).toBe("# One\n");
    await expect(remove("/Book/Drafts")).rejects.toMatch(/not empty/);
    await remove("/Book/Drafts", { recursive: true });
    expect(await exists("/Book/Drafts/one.md")).toBe(false);
  });

  it("fails where a disk would, with Tauri's messages", async () => {
    await expect(writeTextFile("/Nowhere/a.md", "x")).rejects.toMatch(/No such file or directory/);
    await expect(readTextFile("/missing.md")).rejects.toMatch(/No such file or directory/);
    await mkdir("/Book");
    await expect(mkdir("/Book")).rejects.toMatch(/File exists/);
    await writeTextFile("/Book/a.md", "a");
    await expect(readDir("/Book/a.md")).rejects.toMatch(/Not a directory/);
  });

  it("gives each write a newer modification time", async () => {
    await writeTextFile("/a.md", "1");
    const first = (await stat("/a.md")).mtime!.getTime();
    await writeTextFile("/a.md", "2");
    expect((await stat("/a.md")).mtime!.getTime()).toBeGreaterThan(first);
  });

  it("answers dialogs with demo folders and a name prompt", async () => {
    expect(await open({ directory: true, recursive: true })).toBe(DEMO_ROOT);
    const prompt = vi.spyOn(window, "prompt").mockReturnValueOnce("Notes").mockReturnValueOnce("");
    expect(await save({})).toBe(`${BOOK_DIR}/Notes.md`);
    expect(await save({})).toBeNull();
    prompt.mockRestore();
  });
});

describe("demo book", () => {
  let fs: MemoryFs;
  const now = new Date(2026, 11, 25, 12, 0);

  beforeEach(async () => {
    fs = new MemoryFs();
    installFakeTauri(fs);
    await seedBook(fs, now);
  });

  it("has chapters, characters, plot, locations and archive files", () => {
    for (const folder of BOOK_LAYOUT.map(f => f.name)) {
      const files = [...fs.files.keys()].filter(f => f.startsWith(`${BOOK_DIR}/${folder}/`));
      expect(files.length, folder).toBeGreaterThanOrEqual(2);
    }
    for (const [path, text] of Object.entries(BOOK_FILES)) {
      expect(fs.readText(`${BOOK_DIR}/${path}`), path).toBe(text);
    }
    expect(fs.exists(`${BOOK_DIR}/Chapters/prologue.md`)).toBe(false);
  });

  it("comes with a few days of history, dated in the past", async () => {
    const repo = { fs: createGitFs(), dir: BOOK_DIR };
    const log = await listHistory(repo);
    expect(log.map(e => e.summary)).toEqual(HISTORY.map(s => s.action).reverse());
    expect(log[0].message).toBe("2026-12-24 16:48 · Saved Characters/mara.md");
    expect(new Date(log[log.length - 1].time)).toEqual(new Date(2026, 11, 19, 9, 12));
    expect(stepDate(HISTORY[0], now)).toEqual(new Date(2026, 11, 19, 9, 12));

    // The deleted prologue can be recovered from its commit's parent
    const deletion = log.find(e => e.summary === "Deleted Chapters/prologue.md")!;
    expect(await changesIn(repo, deletion.oid)).toEqual([{ path: "Chapters/prologue.md", kind: "deleted" }]);
    const first = log[log.length - 1];
    expect(await readFileAt(repo, first.oid, "Chapters/prologue.md")).toContain("# Prologue");
  });

  it("knows the characters' names", () => {
    const words = fs.readText(`${BOOK_DIR}/.flaire/dictionary.txt`).split("\n");
    for (const name of ["Venn", "Tobin", "Ashe", "Keld", "Harrow"]) expect(words).toContain(name);
  });
});
