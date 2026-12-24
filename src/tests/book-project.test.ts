import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/plugin-fs", () => ({
  mkdir: vi.fn(),
  writeTextFile: vi.fn(),
}));

import { mkdir, writeTextFile } from "@tauri-apps/plugin-fs";
import { createBookProject, sanitizeFolderName, joinPath, BOOK_LAYOUT, FIRST_FILE } from "../utils/book-project";

describe("book project layout", () => {
  it("has the US-016 folders and sample files", () => {
    const byName = Object.fromEntries(BOOK_LAYOUT.map(f => [f.name, f.files.map(x => x.name)]));
    expect(Object.keys(byName)).toEqual(["Chapters", "Characters", "Plot", "Locations", "ARCHIVE"]);
    expect(byName.Chapters).toEqual(["chapter001.md", "chapter002.md", "chapter003.md"]);
    expect(byName.Characters).toEqual(["character01.md", "character02.md"]);
    expect(byName.Plot).toEqual(["main.md", "subplot01.md"]);
    expect(byName.Locations).toEqual(["location01.md"]);
    expect(byName.ARCHIVE).toEqual([]);
  });

  it("sample files start with a heading", () => {
    for (const f of BOOK_LAYOUT.flatMap(x => x.files)) expect(f.content).toMatch(/^# /);
  });
});

describe("sanitizeFolderName", () => {
  it("removes characters not allowed in folder names", () => {
    expect(sanitizeFolderName('  My: Book/Part "1"?  ')).toBe("My Book Part 1");
    expect(sanitizeFolderName("..hidden")).toBe("hidden");
    expect(sanitizeFolderName("   ")).toBe("");
  });
});

describe("joinPath", () => {
  it("joins with single slashes", () => {
    expect(joinPath("/books/", "Novel", "Chapters/")).toBe("/books/Novel/Chapters");
    expect(joinPath("/", "Novel")).toBe("/Novel");
    expect(joinPath("C:/Users/me", "Novel")).toBe("C:/Users/me/Novel");
  });
});

describe("createBookProject", () => {
  beforeEach(() => {
    vi.mocked(mkdir).mockReset().mockResolvedValue(undefined);
    vi.mocked(writeTextFile).mockReset().mockResolvedValue(undefined);
  });

  it("creates the project folder, subfolders and sample files", async () => {
    const result = await createBookProject("/books", "The Novel");
    expect(result).toEqual({
      ok: true,
      projectDir: "/books/The Novel",
      firstFile: `/books/The Novel/${FIRST_FILE}`,
    });
    const dirs = vi.mocked(mkdir).mock.calls.map(c => c[0]);
    expect(dirs).toEqual([
      "/books/The Novel",
      "/books/The Novel/Chapters",
      "/books/The Novel/Characters",
      "/books/The Novel/Plot",
      "/books/The Novel/Locations",
      "/books/The Novel/ARCHIVE",
      "/books/The Novel/.flaire",
    ]);
    const files = vi.mocked(writeTextFile).mock.calls.map(c => c[0]);
    expect(files).toContain("/books/The Novel/Chapters/chapter001.md");
    expect(files).toContain("/books/The Novel/Plot/main.md");
    expect(files).toContain("/books/The Novel/Locations/location01.md");
    expect(files).toContain("/books/The Novel/.flaire/dictionary.txt");
    expect(files).toHaveLength(9);
  });

  it("does not write anything if the project folder already exists", async () => {
    vi.mocked(mkdir).mockRejectedValueOnce(new Error("File exists"));
    const result = await createBookProject("/books", "Existing");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("already exist");
    expect(mkdir).toHaveBeenCalledTimes(1);
    expect(writeTextFile).not.toHaveBeenCalled();
  });

  it("reports failures while creating files", async () => {
    vi.mocked(writeTextFile).mockRejectedValueOnce(new Error("disk full"));
    const result = await createBookProject("/books", "Novel");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("disk full");
  });

  it("validates title and location", async () => {
    expect((await createBookProject("/books", " / ")).ok).toBe(false);
    expect((await createBookProject("", "Novel")).ok).toBe(false);
    expect(mkdir).not.toHaveBeenCalled();
  });
});
