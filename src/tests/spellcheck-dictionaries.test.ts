import { describe, it, expect, vi, beforeEach } from "vitest";

const fsState = { dirs: new Set<string>(), files: new Map<string, string>() };

vi.mock("@tauri-apps/plugin-fs", () => ({
  readDir: vi.fn(async (p: string) => {
    if (!fsState.dirs.has(p)) throw new Error("not found");
    return [];
  }),
  readTextFile: vi.fn(async (p: string) => {
    if (!fsState.files.has(p)) throw new Error("not found");
    return fsState.files.get(p)!;
  }),
  writeTextFile: vi.fn(async (p: string, c: string) => { fsState.files.set(p, c); }),
  mkdir: vi.fn(async (p: string) => {
    if (fsState.dirs.has(p)) throw new Error("exists");
    fsState.dirs.add(p);
  }),
}));

import {
  getUserWords, addUserWord, setUserWords, normalizeWords,
  findProjectRoot, getProjectWords, addProjectWord, reloadDictionaries,
  onDictionaryChange, isProjectDictionary, projectDictionaryContent,
} from "../spellcheck/dictionaries";

beforeEach(() => {
  localStorage.clear();
  fsState.dirs.clear();
  fsState.files.clear();
  reloadDictionaries();
});

describe("my dictionary", () => {
  it("adds, de-duplicates (case-insensitively) and persists words", () => {
    expect(getUserWords()).toEqual([]);
    addUserWord("Elowen");
    addUserWord("elowen");
    addUserWord("Brannoch");
    expect(getUserWords()).toEqual(["Brannoch", "Elowen"]);
    expect(JSON.parse(localStorage.getItem("flaire-dictionary")!)).toEqual(["Brannoch", "Elowen"]);
  });

  it("setUserWords drops blanks, comments and multi-word lines", () => {
    setUserWords(["  Mara ", "", "# note", "two words", "Kell"]);
    expect(getUserWords()).toEqual(["Kell", "Mara"]);
  });

  it("notifies listeners", () => {
    const fn = vi.fn();
    const off = onDictionaryChange(fn);
    addUserWord("x");
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    addUserWord("y");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("survives corrupted storage", () => {
    localStorage.setItem("flaire-dictionary", "{oops");
    expect(getUserWords()).toEqual([]);
  });
});

describe("project root", () => {
  it("is the nearest ancestor with a .flaire folder", async () => {
    fsState.dirs.add("/books/Novel/.flaire");
    expect(await findProjectRoot("/books/Novel/Chapters/Part 1/chapter001.md")).toBe("/books/Novel");
  });

  it("falls back to the book folder for files in Chapters/, Characters/, …", async () => {
    expect(await findProjectRoot("/books/Novel/Characters/character01.md")).toBe("/books/Novel");
  });

  it("falls back to the file's own folder", async () => {
    expect(await findProjectRoot("/notes/ideas.md")).toBe("/notes");
  });
});

describe("project dictionary", () => {
  it("reads .flaire/dictionary.txt, ignoring comments", async () => {
    fsState.files.set("/books/Novel/.flaire/dictionary.txt", "# header\nElowen\n\nBrannoch\n");
    expect(await getProjectWords("/books/Novel")).toEqual(["Brannoch", "Elowen"]);
  });

  it("creates .flaire/dictionary.txt when adding the first word", async () => {
    const fn = vi.fn();
    onDictionaryChange(fn);
    expect(await addProjectWord("/books/Novel", "Elowen")).toEqual({ ok: true });
    expect(fsState.dirs.has("/books/Novel/.flaire")).toBe(true);
    expect(fsState.files.get("/books/Novel/.flaire/dictionary.txt")).toBe(projectDictionaryContent(["Elowen"]));
    expect(await getProjectWords("/books/Novel")).toEqual(["Elowen"]);
    expect(fn).toHaveBeenCalled();
  });

  it("adds to an existing dictionary", async () => {
    fsState.dirs.add("/books/Novel/.flaire");
    fsState.files.set("/books/Novel/.flaire/dictionary.txt", "Elowen\n");
    await addProjectWord("/books/Novel", "Kell");
    expect(fsState.files.get("/books/Novel/.flaire/dictionary.txt")).toContain("Elowen\nKell\n");
  });

  it("recognizes the dictionary file path", () => {
    expect(isProjectDictionary("/books/Novel/.flaire/dictionary.txt")).toBe(true);
    expect(isProjectDictionary("C:\\books\\Novel\\.flaire\\dictionary.txt")).toBe(true);
    expect(isProjectDictionary("/books/Novel/dictionary.txt")).toBe(false);
    expect(isProjectDictionary(null)).toBe(false);
  });
});

describe("normalizeWords", () => {
  it("sorts case-insensitively and keeps the first spelling", () => {
    expect(normalizeWords(["beta", "Alpha", "BETA"])).toEqual(["Alpha", "beta"]);
  });
});
