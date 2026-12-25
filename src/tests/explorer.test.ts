import { describe, it, expect, vi, beforeEach } from "vitest";

/** A small disk: folder path → names inside (folders end with "/") */
const disk = new Map<string, string[]>();
const files = new Map<string, string>();

vi.mock("@tauri-apps/plugin-fs", () => ({
  readDir: vi.fn(async (dir: string) => {
    const names = disk.get(dir);
    if (!names) throw new Error("No such file or directory");
    return names.map(n => ({ name: n.replace(/\/$/, ""), isDirectory: n.endsWith("/"), isFile: !n.endsWith("/"), isSymlink: false }));
  }),
  exists: vi.fn(async (p: string) => disk.has(p) || files.has(p)),
  readTextFile: vi.fn(async (p: string) => {
    if (!files.has(p)) throw new Error("No such file");
    return files.get(p)!;
  }),
  mkdir: vi.fn(),
  rename: vi.fn(async (from: string, to: string) => {
    const parent = (p: string) => p.replace(/\/[^/]+$/, "");
    const name = (p: string) => p.split("/").pop()!;
    const list = disk.get(parent(from))!;
    const i = list.findIndex(n => n.replace(/\/$/, "") === name(from));
    const [entry] = list.splice(i, 1);
    disk.get(parent(to))!.push(entry.endsWith("/") ? name(to) + "/" : name(to));
    if (disk.has(from)) { disk.set(to, disk.get(from)!); disk.delete(from); }
  }),
  remove: vi.fn(),
  writeTextFile: vi.fn(),
}));

vi.mock("../history/service", () => ({
  recordChange: vi.fn(async () => null),
  findHistoryRoot: vi.fn(async () => "/b"),
  relativeTo: (root: string, p: string) => p.slice(root.length + 1),
  isHistoryEnabled: () => false,
}));

import {
  navigateTo, getCurrentDir, getChildren, isExpanded, expandFolder, collapseFolder,
  toggleFolder, revealPath, isInTree, setActiveFile, renameInTree, getActiveFile,
} from "../state/sidebar";
import { renderSidebar, sortEntries, canMove, moveEntry, onEntryMoved } from "../components/sidebar";
import { recordChange } from "../history/service";

function book(): void {
  disk.clear();
  files.clear();
  disk.set("/b", [".flaire/", "SUMMARY.md", "ARCHIVE/", "Chapters/", "Characters/", "Plot/", "Locations/", "Notes/"]);
  disk.set("/b/.flaire", ["project.json"]);
  files.set("/b/.flaire/project.json", JSON.stringify({ title: "The Lighthouse" }));
  disk.set("/b/Chapters", ["chapter010.md", "chapter002.md", "Drafts/"]);
  disk.set("/b/Chapters/Drafts", []);
  disk.set("/b/Characters", ["tobin.md"]);
  disk.set("/b/Plot", []);
  disk.set("/b/Locations", []);
  disk.set("/b/ARCHIVE", []);
  disk.set("/b/Notes", ["cover.png"]);
}

const flush = () => new Promise(r => setTimeout(r, 0));
const names = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>(".sidebar-entry")].map(e => e.dataset.name);

describe("tree state", () => {
  beforeEach(() => {
    localStorage.clear();
    book();
  });

  it("opens folders in place and remembers them for the root", async () => {
    await navigateTo("/b/");
    expect(getCurrentDir()).toBe("/b");
    expect(getChildren("/b/Chapters")).toBeUndefined();
    await expandFolder("/b/Chapters");
    expect(isExpanded("/b/Chapters")).toBe(true);
    expect(getChildren("/b/Chapters")!.map(e => e.name)).toContain("chapter002.md");

    await navigateTo("/b/Characters"); // another root starts collapsed
    expect(isExpanded("/b/Chapters")).toBe(false);
    await navigateTo("/b"); // and coming back restores it
    expect(isExpanded("/b/Chapters")).toBe(true);
    collapseFolder("/b/Chapters");
    await toggleFolder("/b/Plot");
    await navigateTo("/b");
    expect(isExpanded("/b/Chapters")).toBe(false);
    expect(isExpanded("/b/Plot")).toBe(true);
  });

  it("forgets open folders that no longer exist", async () => {
    await navigateTo("/b");
    await expandFolder("/b/Plot");
    disk.delete("/b/Plot");
    await navigateTo("/b");
    expect(isExpanded("/b/Plot")).toBe(false);
  });

  it("reveals a file by opening its folders", async () => {
    await navigateTo("/b");
    expect(await revealPath("/b/Chapters/Drafts/x.md")).toBe(true);
    expect(isExpanded("/b/Chapters")).toBe(true);
    expect(isExpanded("/b/Chapters/Drafts")).toBe(true);
    expect(await revealPath("/elsewhere/x.md")).toBe(false);
    expect(isInTree("/b/Plot/main.md")).toBe(true);
    expect(isInTree("/bee/x.md")).toBe(false);
  });

  it("keeps open folders and the active file after a move", async () => {
    await navigateTo("/b");
    await expandFolder("/b/Chapters");
    await expandFolder("/b/Chapters/Drafts");
    setActiveFile("/b/Chapters/Drafts/a.md");
    renameInTree("/b/Chapters", "/b/Parts");
    expect(isExpanded("/b/Parts/Drafts")).toBe(true);
    expect(getActiveFile()).toBe("/b/Parts/Drafts/a.md");
    setActiveFile(null);
  });
});

describe("sortEntries", () => {
  const e = (name: string, isDirectory = false) => ({ name, isDirectory, path: `/b/${name}` });

  it("puts folders first and sorts numbers naturally", () => {
    expect(sortEntries([e("chapter10.md"), e("b", true), e("chapter2.md"), e("A", true)]).map(x => x.name))
      .toEqual(["A", "b", "chapter2.md", "chapter10.md"]);
  });

  it("lists a book's sections first, in the usual order", () => {
    const top = [e("SUMMARY.md"), e("Notes", true), e("ARCHIVE", true), e("Plot", true), e("chapters", true)];
    expect(sortEntries(top, true).map(x => x.name)).toEqual(["chapters", "Plot", "ARCHIVE", "Notes", "SUMMARY.md"]);
  });
});

describe("canMove", () => {
  it("refuses moves that change nothing or go inside themselves", () => {
    expect(canMove("/b/a.md", "/b/Chapters")).toBe(true);
    expect(canMove("/b/a.md", "/b")).toBe(false);
    expect(canMove("/b/Chapters", "/b/Chapters")).toBe(false);
    expect(canMove("/b/Chapters", "/b/Chapters/Drafts")).toBe(false);
    expect(canMove("/b/Chapters/Drafts", "/b")).toBe(true);
  });
});

describe("explorer", () => {
  let el: HTMLElement;
  const open = vi.fn();

  beforeEach(async () => {
    localStorage.clear();
    book();
    document.body.innerHTML = "";
    el = document.createElement("div");
    document.body.appendChild(el);
    await navigateTo("/b");
    renderSidebar(el, open);
    await flush();
  });

  it("shows the book's title and its sections first, without hidden files", () => {
    expect(el.querySelector(".sidebar-path")!.textContent).toBe("The Lighthouse");
    expect(el.querySelector(".sidebar-root")!.classList.contains("is-book")).toBe(true);
    expect(names(el)).toEqual(["Chapters", "Characters", "Plot", "Locations", "ARCHIVE", "Notes", "SUMMARY.md"]);
  });

  it("opens a folder in place and opens files with a click", async () => {
    el.querySelector<HTMLElement>('[data-name="Chapters"]')!.click();
    await flush();
    expect(names(el)).toEqual(["Chapters", "Drafts", "chapter002.md", "chapter010.md", "Characters", "Plot", "Locations", "ARCHIVE", "Notes", "SUMMARY.md"]);
    const chapter = el.querySelector<HTMLElement>('[data-name="chapter002.md"]')!;
    expect(chapter.getAttribute("aria-level")).toBe("2");
    expect(el.querySelector('[data-name="Chapters"]')!.getAttribute("aria-expanded")).toBe("true");
    chapter.click();
    expect(open).toHaveBeenCalledWith("/b/Chapters/chapter002.md");

    el.querySelector<HTMLElement>('[data-name="Drafts"]')!.click();
    await flush();
    expect(el.querySelector(".sidebar-empty-folder")).not.toBeNull();

    el.querySelector<HTMLElement>('[data-name="Chapters"]')!.click();
    await flush();
    expect(names(el)).not.toContain("chapter002.md");
  });

  it("highlights the file in the active tab", async () => {
    await expandFolder("/b/Characters");
    setActiveFile("/b/Characters/tobin.md");
    expect(el.querySelector('[data-name="tobin.md"]')!.classList.contains("active")).toBe(true);
    setActiveFile(null);
  });

  it("does not open files it can't edit", () => {
    el.querySelector<HTMLElement>('[data-name="Notes"]')!.click();
    return flush().then(() => {
      open.mockClear();
      el.querySelector<HTMLElement>('[data-name="cover.png"]')!.click();
      expect(open).not.toHaveBeenCalled();
    });
  });

  it("moves a file into a folder and tells open tabs", async () => {
    const moved = vi.fn();
    const stop = onEntryMoved(moved);
    expect(await moveEntry("/b/SUMMARY.md", "/b/Plot")).toBe(true);
    stop();
    expect(moved).toHaveBeenCalledWith("/b/SUMMARY.md", "/b/Plot/SUMMARY.md");
    expect(isExpanded("/b/Plot")).toBe(true);
    expect(el.querySelector('[data-path="/b/Plot/SUMMARY.md"]')).not.toBeNull();
    await vi.waitFor(() => expect(recordChange).toHaveBeenCalledWith("/b/Plot/SUMMARY.md", "Moved SUMMARY.md to Plot", { describe: false }));
  });

  it("won't move onto a file with the same name", async () => {
    disk.get("/b/Plot")!.push("SUMMARY.md");
    files.set("/b/Plot/SUMMARY.md", "");
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
    expect(await moveEntry("/b/SUMMARY.md", "/b/Plot")).toBe(false);
    expect(alert).toHaveBeenCalledWith(expect.stringContaining("SUMMARY.md"));
    alert.mockRestore();
  });

  it("creates new files in the selected folder", async () => {
    const { writeTextFile } = await import("@tauri-apps/plugin-fs");
    el.querySelector<HTMLElement>('[data-name="Characters"]')!.click();
    await flush();
    const prompt = vi.spyOn(window, "prompt").mockReturnValue("mara.md");
    el.querySelector<HTMLElement>(".sidebar-new-file")!.click();
    await flush();
    expect(writeTextFile).toHaveBeenCalledWith("/b/Characters/mara.md", "");
    prompt.mockRestore();
  });

  it("shows a plain folder by its name", async () => {
    await navigateTo("/b/Notes");
    await flush();
    expect(el.querySelector(".sidebar-path")!.textContent).toBe("Notes");
    expect(el.querySelector(".sidebar-root")!.classList.contains("is-book")).toBe(false);
  });
});
