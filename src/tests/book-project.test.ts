import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/plugin-fs", () => ({
  mkdir: vi.fn(),
  writeTextFile: vi.fn(),
  readTextFile: vi.fn(),
  exists: vi.fn(),
  rename: vi.fn(),
}));

import { mkdir, writeTextFile, readTextFile, exists, rename } from "@tauri-apps/plugin-fs";
import {
  createBookProject, sanitizeFolderName, joinPath, BOOK_LAYOUT, FIRST_FILE,
  markAsBook, readProjectInfo, suggestSection, convertToBook, PROJECT_FILE,
} from "../utils/book-project";

/** A small in-memory disk behind the mocked plugin-fs */
function fakeDisk(dirs: string[], files: Record<string, string> = {}) {
  const d = new Set(dirs);
  const f = new Map(Object.entries(files));
  vi.mocked(exists).mockReset().mockImplementation(async p => d.has(String(p)) || f.has(String(p)));
  vi.mocked(mkdir).mockReset().mockImplementation(async p => {
    if (d.has(String(p))) throw new Error("File exists");
    d.add(String(p));
  });
  vi.mocked(writeTextFile).mockReset().mockImplementation(async (p, text) => { f.set(String(p), String(text)); });
  vi.mocked(readTextFile).mockReset().mockImplementation(async p => {
    if (!f.has(String(p))) throw new Error("No such file");
    return f.get(String(p))!;
  });
  vi.mocked(rename).mockReset().mockImplementation(async (a, b) => {
    f.set(String(b), f.get(String(a))!);
    f.delete(String(a));
  });
  return { dirs: d, files: f };
}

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
    vi.mocked(exists).mockReset().mockResolvedValue(false);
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
    expect(files).toContain("/books/The Novel/.flaire/project.json");
    expect(files).toHaveLength(10);
    const info = vi.mocked(writeTextFile).mock.calls.find(c => c[0] === "/books/The Novel/.flaire/project.json")!;
    expect(JSON.parse(String(info[1]))).toMatchObject({ app: "flaire", version: 1, title: "The Novel" });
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

describe("markAsBook", () => {
  it("adds .flaire with project.json and a dictionary", async () => {
    const disk = fakeDisk(["/notes"]);
    await markAsBook("/notes", "Notes");
    expect(disk.dirs.has("/notes/.flaire")).toBe(true);
    expect(JSON.parse(disk.files.get(`/notes/${PROJECT_FILE}`)!).title).toBe("Notes");
    expect(disk.files.has("/notes/.flaire/dictionary.txt")).toBe(true);
  });

  it("keeps an existing dictionary and project file", async () => {
    const disk = fakeDisk(["/b", "/b/.flaire"], { "/b/.flaire/dictionary.txt": "Tobin\n" });
    await markAsBook("/b", "B");
    expect(disk.files.get("/b/.flaire/dictionary.txt")).toBe("Tobin\n");
    disk.files.set(`/b/${PROJECT_FILE}`, '{"title":"Kept"}');
    await markAsBook("/b", "Other");
    expect(disk.files.get(`/b/${PROJECT_FILE}`)).toBe('{"title":"Kept"}');
  });
});

describe("readProjectInfo", () => {
  it("is null for a folder that isn't a book", async () => {
    fakeDisk(["/plain"]);
    expect(await readProjectInfo("/plain")).toBeNull();
  });

  it("reads the title from project.json", async () => {
    fakeDisk(["/b", "/b/.flaire"], { [`/b/${PROJECT_FILE}`]: '{"title":"The Lighthouse","created":"2026-01-01"}' });
    expect(await readProjectInfo("/b")).toEqual({ title: "The Lighthouse", created: "2026-01-01" });
  });

  it("falls back to the folder name for older books and broken files", async () => {
    fakeDisk(["/books/Old", "/books/Old/.flaire"]);
    expect(await readProjectInfo("/books/Old")).toEqual({ title: "Old", created: null });
    fakeDisk(["/books/Bad", "/books/Bad/.flaire"], { [`/books/Bad/${PROJECT_FILE}`]: "{nope" });
    expect((await readProjectInfo("/books/Bad"))!.title).toBe("Bad");
  });
});

describe("suggestSection", () => {
  it("guesses a section from the file name", () => {
    expect(suggestSection("chapter-01.md")).toBe("Chapters");
    expect(suggestSection("Capítulo 3.md")).toBe("Chapters");
    expect(suggestSection("01 The Storm.md")).toBe("Chapters");
    expect(suggestSection("characters.md")).toBe("Characters");
    expect(suggestSection("outline.txt")).toBe("Plot");
    expect(suggestSection("places.md")).toBe("Locations");
  });

  it("leaves summaries and unknown files where they are", () => {
    expect(suggestSection("SUMMARY.md")).toBeNull();
    expect(suggestSection("README.md")).toBeNull();
    expect(suggestSection("ideas.md")).toBeNull();
  });
});

describe("convertToBook", () => {
  it("adds the chosen sections and .flaire, and moves the files", async () => {
    const disk = fakeDisk(["/n"], { "/n/ch1.md": "one", "/n/tobin.md": "Tobin" });
    const result = await convertToBook("/n", {
      folders: ["Chapters", "Plot"],
      moves: [{ from: "/n/ch1.md", folder: "Chapters" }, { from: "/n/tobin.md", folder: "Characters" }],
    });
    expect(result).toEqual({ ok: true, moved: [
      { from: "/n/ch1.md", to: "/n/Chapters/ch1.md" },
      { from: "/n/tobin.md", to: "/n/Characters/tobin.md" },
    ] });
    // A section a file goes to is made even if it wasn't ticked
    for (const d of ["/n/Chapters", "/n/Plot", "/n/Characters", "/n/.flaire"]) expect(disk.dirs.has(d)).toBe(true);
    expect(disk.dirs.has("/n/Locations")).toBe(false);
    expect(disk.files.get("/n/Chapters/ch1.md")).toBe("one");
    expect(JSON.parse(disk.files.get(`/n/${PROJECT_FILE}`)!).title).toBe("n");
  });

  it("keeps existing folders and never overwrites a file", async () => {
    const disk = fakeDisk(["/n", "/n/Chapters"], { "/n/a.md": "new", "/n/Chapters/a.md": "old" });
    const result = await convertToBook("/n", { folders: ["Chapters"], moves: [{ from: "/n/a.md", folder: "Chapters" }] });
    expect(result.ok && result.moved[0].to).toBe("/n/Chapters/a (2).md");
    expect(disk.files.get("/n/Chapters/a.md")).toBe("old");
    expect(disk.files.get("/n/Chapters/a (2).md")).toBe("new");
  });

  it("reports a failure", async () => {
    fakeDisk(["/n"]);
    vi.mocked(rename).mockRejectedValueOnce(new Error("denied"));
    const result = await convertToBook("/n", { folders: [], moves: [{ from: "/n/x.md", folder: "Plot" }] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("denied");
  });
});
