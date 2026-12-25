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
  mkdir: vi.fn(async (p: string) => {
    disk.get(p.replace(/\/[^/]+$/, ""))!.push(p.split("/").pop()! + "/");
    disk.set(p, []);
  }),
  rename: vi.fn(async (from: string, to: string) => {
    const parent = (p: string) => p.replace(/\/[^/]+$/, "");
    const name = (p: string) => p.split("/").pop()!;
    const list = disk.get(parent(from))!;
    const i = list.findIndex(n => n.replace(/\/$/, "") === name(from));
    const [entry] = list.splice(i, 1);
    disk.get(parent(to))!.push(entry.endsWith("/") ? name(to) + "/" : name(to));
    if (disk.has(from)) { disk.set(to, disk.get(from)!); disk.delete(from); }
  }),
  remove: vi.fn(async (p: string) => {
    const list = disk.get(p.replace(/\/[^/]+$/, ""))!;
    list.splice(list.findIndex(n => n.replace(/\/$/, "") === p.split("/").pop()), 1);
    for (const k of [...disk.keys()]) if (k === p || k.startsWith(p + "/")) disk.delete(k);
    files.delete(p);
  }),
  writeTextFile: vi.fn(async (p: string, text: string) => {
    if (!files.has(p)) disk.get(p.replace(/\/[^/]+$/, ""))!.push(p.split("/").pop()!);
    files.set(p, text);
  }),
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
import { renderSidebar, sortEntries, canMove, moveEntry, onEntryMoved, onEntryDeleted } from "../components/sidebar";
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
    // Through another folder first: a new root forgets the selection and any half-typed name
    await navigateTo("/b/Notes");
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

  it("won't move onto a file with the same name, and says so in Flaire's own dialog", async () => {
    disk.get("/b/Plot")!.push("SUMMARY.md");
    files.set("/b/Plot/SUMMARY.md", "");
    const alert = vi.spyOn(window, "alert");
    expect(await moveEntry("/b/SUMMARY.md", "/b/Plot")).toBe(false);
    expect(alert).not.toHaveBeenCalled();
    expect(document.querySelector(".explorer-message p")!.textContent).toBe("There's already a “SUMMARY.md” in Plot.");
    document.querySelector<HTMLElement>('.explorer-message [data-action="ok"]')!.click();
    expect(document.querySelector(".explorer-message")).toBeNull();
    alert.mockRestore();
  });

  /** Type into the name box and press a key there. */
  async function typeName(text: string, key = "Enter"): Promise<void> {
    const input = el.querySelector<HTMLInputElement>(".sidebar-name-input")!;
    expect(input).not.toBeNull();
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    for (let i = 0; i < 5; i++) await flush();
  }

  it("creates a file by typing its name in the tree, without prompt(), and opens it", async () => {
    const prompt = vi.spyOn(window, "prompt");
    const { writeTextFile } = await import("@tauri-apps/plugin-fs");
    el.querySelector<HTMLElement>('[data-name="Characters"]')!.click();
    await flush();
    el.querySelector<HTMLElement>(".sidebar-new-file")!.click();
    await flush();
    // The box sits at the top of the folder it goes into, and has the keyboard
    const box = el.querySelector<HTMLInputElement>(".sidebar-new-entry .sidebar-name-input")!;
    expect(document.activeElement).toBe(box);
    expect(box.closest(".sidebar-new-entry")!.getAttribute("style")).toContain("--depth:1");
    await typeName("Mara");
    expect(writeTextFile).toHaveBeenCalledWith("/b/Characters/Mara.md", "");
    expect(el.querySelector('[data-path="/b/Characters/Mara.md"]')).not.toBeNull();
    expect(open).toHaveBeenCalledWith("/b/Characters/Mara.md");
    expect(recordChange).toHaveBeenCalledWith("/b/Characters/Mara.md", "Created");
    expect(prompt).not.toHaveBeenCalled();
    prompt.mockRestore();
  });

  it("shows what's wrong with a name and keeps the box until it's fixed", async () => {
    el.querySelector<HTMLElement>(".sidebar-new-file")!.click();
    await flush();
    await typeName("SUMMARY.md");
    expect(el.querySelector(".sidebar-name-error")!.textContent).toBe("There's already a “SUMMARY.md” here.");
    expect(el.querySelector(".sidebar-name-input")!.getAttribute("aria-invalid")).toBe("true");
    await typeName("a/b.md");
    expect(el.querySelector(".sidebar-name-error")!.textContent).toContain("can't contain");
    await typeName(".secret");
    expect(el.querySelector(".sidebar-name-error")!.textContent).toContain("dot");
    // Typing again hides the message
    const input = el.querySelector<HTMLInputElement>(".sidebar-name-input")!;
    input.value = "notes";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(el.querySelector(".sidebar-name-error")).toBeNull();
    await typeName("notes");
    expect(files.has("/b/notes.md")).toBe(true);
    expect(el.querySelector(".sidebar-name-input")).toBeNull();
  });

  it("Escape drops a new folder; Enter makes it", async () => {
    const { mkdir } = await import("@tauri-apps/plugin-fs");
    vi.mocked(mkdir).mockClear();
    el.querySelector<HTMLElement>(".sidebar-new-dir")!.click();
    await flush();
    await typeName("Research", "Escape");
    expect(mkdir).not.toHaveBeenCalled();
    expect(el.querySelector(".sidebar-name-input")).toBeNull();
    el.querySelector<HTMLElement>(".sidebar-new-dir")!.click();
    await flush();
    await typeName("Research");
    expect(mkdir).toHaveBeenCalledWith("/b/Research");
    expect(el.querySelector('.sidebar-dir[data-path="/b/Research"]')).not.toBeNull();
  });

  it("F2 renames in place: the name is selected without its extension", async () => {
    el.querySelector<HTMLElement>('[data-name="Characters"]')!.click();
    await flush();
    const moved = vi.fn();
    const stop = onEntryMoved(moved);
    const row = el.querySelector<HTMLElement>('[data-name="tobin.md"]')!;
    row.dispatchEvent(new KeyboardEvent("keydown", { key: "F2", bubbles: true }));
    await flush();
    const input = el.querySelector<HTMLInputElement>(".renaming .sidebar-name-input")!;
    expect(input.value).toBe("tobin.md");
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
    await typeName("Tobin Hale");
    stop();
    expect(moved).toHaveBeenCalledWith("/b/Characters/tobin.md", "/b/Characters/Tobin Hale.md");
    expect(el.querySelector('[data-path="/b/Characters/Tobin Hale.md"]')).not.toBeNull();
    expect(recordChange).toHaveBeenCalledWith("/b/Characters/Tobin Hale.md", "Renamed tobin.md to");
  });

  it("asks in Flaire's own dialog before deleting, and tells open tabs", async () => {
    const confirm = vi.spyOn(window, "confirm");
    const { remove } = await import("@tauri-apps/plugin-fs");
    const deleted = vi.fn();
    const stop = onEntryDeleted(deleted);
    el.querySelector<HTMLElement>('[data-name="Chapters"] .sidebar-delete')!.click();
    await flush();
    const dialog = document.querySelector(".explorer-confirm")!;
    expect(dialog.querySelector("h2")!.textContent).toBe("Delete folder");
    expect(dialog.querySelector("p")!.textContent).toContain("“Chapters”");
    // Cancel has the keyboard, so Enter can't delete by accident
    expect(document.activeElement).toBe(dialog.querySelector('[data-action="cancel"]'));
    dialog.querySelector<HTMLElement>('[data-action="cancel"]')!.click();
    await flush();
    expect(remove).not.toHaveBeenCalled();

    el.querySelector<HTMLElement>('[data-name="Chapters"] .sidebar-delete')!.click();
    await flush();
    document.querySelector<HTMLElement>('.explorer-confirm [data-action="confirm"]')!.click();
    for (let i = 0; i < 5; i++) await flush();
    stop();
    expect(remove).toHaveBeenCalledWith("/b/Chapters", { recursive: true });
    expect(deleted).toHaveBeenCalledWith("/b/Chapters");
    expect(el.querySelector('[data-name="Chapters"]')).toBeNull();
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("right-click opens the actions; the top row only offers new files and folders", async () => {
    const row = el.querySelector<HTMLElement>('[data-name="SUMMARY.md"]')!;
    row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 20, clientY: 30 }));
    const items = () => [...document.querySelectorAll<HTMLElement>(".explorer-menu-item")].map(i => i.dataset.action);
    expect(items()).toEqual(["new-file", "new-dir", "rename", "move", "delete"]);
    expect(document.activeElement).toBe(document.querySelector(".explorer-menu-item"));
    document.querySelector<HTMLElement>('.explorer-menu-item[data-action="rename"]')!.click();
    await flush();
    expect(document.querySelector(".explorer-menu")).toBeNull();
    expect(el.querySelector<HTMLInputElement>('.renaming .sidebar-name-input')!.value).toBe("SUMMARY.md");
    await typeName("", "Escape");

    el.querySelector<HTMLElement>(".sidebar-root")!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    expect(items()).toEqual(["new-file", "new-dir"]);
    document.querySelector<HTMLElement>('.explorer-menu-item[data-action="new-dir"]')!.click();
    await flush();
    expect(el.querySelector(".sidebar-new-entry .sidebar-name-input")).not.toBeNull();
  });

  it("Move to… lists the book's folders and moves the entry into the one picked", async () => {
    const row = el.querySelector<HTMLElement>('[data-name="Chapters"]')!;
    row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    document.querySelector<HTMLElement>('.explorer-menu-item[data-action="move"]')!.click();
    for (let i = 0; i < 10; i++) await flush();
    const dialog = document.querySelector(".explorer-move")!;
    expect(dialog.querySelector("h2")!.textContent).toBe("Move “Chapters” to");
    const folders = [...dialog.querySelectorAll<HTMLButtonElement>(".explorer-move-folder")];
    // Not into itself or its Drafts folder; its own folder (the top) is shown but can't be picked
    expect(folders.map(f => f.textContent!.trim())).toEqual(["The Lighthouse", "Characters", "Plot", "Locations", "ARCHIVE", "Notes"]);
    expect(folders[0].disabled).toBe(true);
    expect(dialog.querySelector<HTMLButtonElement>('[data-action="move"]')!.disabled).toBe(true);
    folders.find(f => f.dataset.path === "/b/ARCHIVE")!.click();
    dialog.querySelector<HTMLElement>('[data-action="move"]')!.click();
    for (let i = 0; i < 10; i++) await flush();
    expect(disk.has("/b/ARCHIVE/Chapters")).toBe(true);
    expect(el.querySelector('[data-path="/b/ARCHIVE/Chapters"]')).not.toBeNull();
  });

  it("shows a plain folder by its name", async () => {
    await navigateTo("/b/Notes");
    await flush();
    expect(el.querySelector(".sidebar-path")!.textContent).toBe("Notes");
    expect(el.querySelector(".sidebar-root")!.classList.contains("is-book")).toBe(false);
  });
});
