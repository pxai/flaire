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
}));

vi.mock("../history/service", () => ({
  recordChange: vi.fn(async () => null),
  findHistoryRoot: vi.fn(async (p: string) => (p === "/b" || p.startsWith("/b/") ? "/b" : null)),
  relativeTo: (root: string, p: string) => p.slice(root.length + 1),
  isHistoryEnabled: () => false,
}));

import { textStats, plainParagraphs } from "../utils/text-stats";
import { navigateTo, expandFolder } from "../state/sidebar";
import { renderSidebar, chapterTextChanged } from "../components/sidebar";
import { resetChapterCounts } from "../state/chapter-counts";
import { bookStats, statsHtml, openStatsModal } from "../components/stats-modal";
import { createTab, closeTab, getTabs } from "../state/tabs";

describe("textStats", () => {
  it("counts characters, words and paragraphs of plain text", () => {
    expect(textStats("One two three.\n\nFour five.")).toEqual({ characters: 24, words: 5, paragraphs: 2 });
  });

  it("is zero for an empty or blank text", () => {
    expect(textStats("")).toEqual({ characters: 0, words: 0, paragraphs: 0 });
    expect(textStats("  \n\n \t")).toEqual({ characters: 0, words: 0, paragraphs: 0 });
  });

  it("joins the lines of a paragraph, and counts a heading as a paragraph of its own", () => {
    expect(textStats("# Chapter One\nIt was\nlate.")).toEqual({ characters: 23, words: 5, paragraphs: 2 });
    expect(plainParagraphs("# Chapter One\nIt was\nlate.")).toEqual(["Chapter One", "It was late."]);
  });

  it("leaves the Markdown marks out", () => {
    const md = [
      "## The *storm* ##",
      "",
      "> A **bold** quote",
      "",
      "- one item",
      "1. two [linked](https://example.com/very/long) words",
      "- [x] done",
      "",
      "![a map](map.png) and `code`",
      "",
      "---",
      "",
      "<!-- a note to self\nover two lines -->",
      "snake_case stays _whole_",
    ].join("\n");
    expect(plainParagraphs(md)).toEqual([
      "The storm",
      "A bold quote",
      "one item two linked words done",
      "a map and code",
      "snake_case stays whole",
    ]);
    expect(textStats(md).words).toBe(18);
  });

  it("doesn't count a dialogue dash on its own as a word", () => {
    expect(textStats("—Hola —dijo Ane—. ¿Vienes?\n\n— Sí.").words).toBe(5);
  });

  it("counts letters, not UTF-16 units, and ignores Windows line breaks", () => {
    expect(textStats("café 🌊\r\n\r\nñ").characters).toBe(7);
    expect(textStats("café 🌊\r\n\r\nñ").paragraphs).toBe(2);
  });
});

function book(): void {
  disk.clear();
  files.clear();
  disk.set("/b", [".flaire/", "Chapters/", "Characters/"]);
  disk.set("/b/.flaire", ["project.json"]);
  files.set("/b/.flaire/project.json", JSON.stringify({ title: "The Lighthouse" }));
  disk.set("/b/Chapters", ["chapter002.md", "chapter001.md", "Drafts/", "cover.png"]);
  files.set("/b/Chapters/chapter001.md", "# The Light\n\nThe keeper climbed the stairs.");
  files.set("/b/Chapters/chapter002.md", "# The Storm\n\nRain.\n\nMore rain fell.");
  disk.set("/b/Chapters/Drafts", ["old.txt"]);
  files.set("/b/Chapters/Drafts/old.txt", "An old draft");
  disk.set("/b/Characters", ["tobin.md"]);
  files.set("/b/Characters/tobin.md", "Tobin is not counted");
  disk.set("/plain", ["notes.md"]);
  files.set("/plain/notes.md", "Just some notes");
}

const count = (root: ParentNode, name: string) =>
  root.querySelector(`.sidebar-entry[data-name="${name}"] .sidebar-count`)?.textContent ?? null;

describe("word counts in the explorer", () => {
  let container: HTMLElement;
  let showStats: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    localStorage.clear();
    book();
    resetChapterCounts();
    for (const tab of getTabs()) closeTab(tab.id);
    container = document.createElement("div");
    document.body.replaceChildren(container);
    showStats = vi.fn();
    renderSidebar(container, () => {}, showStats as () => void);
  });

  it("shows the words of the Chapters folder, its folders and each chapter", async () => {
    await navigateTo("/b");
    await expandFolder("/b/Chapters");
    await vi.waitFor(() => expect(count(container, "Chapters")).toBe("16"));
    expect(count(container, "chapter001.md")).toBe("7");
    expect(count(container, "chapter002.md")).toBe("6");
    expect(count(container, "Drafts")).toBe("3"); // a closed folder still adds up its files…
    await expandFolder("/b/Chapters/Drafts");
    await vi.waitFor(() => expect(count(container, "old.txt")).toBe("3"));
    expect(count(container, "Chapters")).toBe("16");
    // …but only text files, and only in Chapters
    expect(count(container, "cover.png")).toBeNull();
    expect(count(container, "Characters")).toBeNull();
    const label = container.querySelector('.sidebar-entry[data-name="chapter001.md"] .sidebar-count')!;
    expect(label.getAttribute("aria-label")).toBe("7 words");
  });

  it("follows the text as it is typed", async () => {
    await navigateTo("/b");
    await expandFolder("/b/Chapters");
    await vi.waitFor(() => expect(count(container, "Chapters")).toBe("16"));
    chapterTextChanged("/b/Chapters/chapter002.md", "# The Storm\n\nRain, rain and more rain.");
    await vi.waitFor(() => expect(count(container, "chapter002.md")).toBe("7"));
    expect(count(container, "Chapters")).toBe("17");
    // Not a chapter: nothing changes
    chapterTextChanged("/b/Characters/tobin.md", "one two three four five six");
    await new Promise(r => setTimeout(r, 350));
    expect(count(container, "Chapters")).toBe("17");
  });

  it("counts an open tab as it is on screen", async () => {
    createTab("/b/Chapters/chapter001.md", "Only three words");
    await navigateTo("/b");
    await expandFolder("/b/Chapters");
    await vi.waitFor(() => expect(count(container, "chapter001.md")).toBe("3"));
  });

  it("has a stats button by the book's title", async () => {
    await navigateTo("/b");
    const button = await vi.waitFor(() => {
      const b = container.querySelector<HTMLButtonElement>(".sidebar-root .sidebar-stats");
      expect(b).not.toBeNull();
      return b!;
    });
    expect(button.getAttribute("aria-label")).toBe("Book stats");
    button.click();
    expect(showStats).toHaveBeenCalledTimes(1);
  });

  it("shows no counts and no stats button for a folder that isn't a book", async () => {
    await navigateTo("/plain");
    await new Promise(r => setTimeout(r, 250));
    expect(container.querySelector(".sidebar-entry[data-name='notes.md']")).not.toBeNull();
    expect(container.querySelector(".sidebar-count")).toBeNull();
    expect(container.querySelector(".sidebar-stats")).toBeNull();
  });
});

describe("the Stats dialog", () => {
  beforeEach(async () => {
    localStorage.clear();
    book();
    for (const tab of getTabs()) closeTab(tab.id);
    document.body.replaceChildren();
  });

  it("adds up the book and each chapter, in order", async () => {
    await navigateTo("/b");
    const stats = await bookStats();
    expect(stats.title).toBe("The Lighthouse");
    expect(stats.isBook).toBe(true);
    expect(stats.chapters.map(c => [c.title, c.label, c.words, c.paragraphs])).toEqual([
      ["The Light", "Chapters/chapter001.md", 7, 2],
      ["The Storm", "Chapters/chapter002.md", 6, 3],
      ["old", "Chapters/Drafts/old.txt", 3, 1],
    ]);
    expect(stats.total).toEqual({
      words: 16,
      paragraphs: 6,
      characters: stats.chapters.reduce((n, c) => n + c.characters, 0),
    });
  });

  it("shows the totals and a table of chapters", async () => {
    await navigateTo("/b");
    const el = document.createElement("div");
    el.innerHTML = statsHtml(await bookStats());
    expect(el.querySelector("h2")!.textContent).toBe("Stats: The Lighthouse");
    // "The Light" + "The keeper climbed the stairs.", "The Storm" + "Rain." + "More rain fell.", "An old draft"
    expect([...el.querySelectorAll(".stats-value")].map(v => v.textContent)).toEqual(["80", "16", "6"]);
    const rows = [...el.querySelectorAll("tbody tr")].map(r => [...r.querySelectorAll("td")].map(td => td.textContent));
    expect(rows).toEqual([["39", "7", "2"], ["29", "6", "3"], ["12", "3", "1"]]);
    expect([...el.querySelectorAll("tfoot td")].map(td => td.textContent)).toEqual(["80", "16", "6"]);
    expect(el.querySelector("thead th")!.textContent).toBe("Chapter");
    expect(el.querySelector("tbody th .stats-chapter-file")!.textContent).toBe("Chapters/chapter001.md");
  });

  it("counts a plain folder's files, and says when there is nothing to count", async () => {
    await navigateTo("/plain");
    const stats = await bookStats();
    expect(stats.isBook).toBe(false);
    expect(stats.chapters.map(c => c.label)).toEqual(["notes.md"]);
    const el = document.createElement("div");
    el.innerHTML = statsHtml(stats);
    expect(el.querySelector("thead th")!.textContent).toBe("File");

    el.innerHTML = statsHtml({ title: "Untitled", isBook: false, total: { characters: 0, words: 0, paragraphs: 0 }, chapters: [] });
    expect(el.querySelector("table")).toBeNull();
    expect(el.querySelector(".stats-empty")!.textContent).toBe("Nothing to count yet: open a book, a folder or a file first.");
  });

  it("opens from the menu and closes with its button or Escape", async () => {
    await navigateTo("/b");
    // openStatsModal waits for the dialog to close: run it without waiting
    const opening = openStatsModal();
    await vi.waitFor(() => expect(document.querySelector(".stats-modal")).not.toBeNull());
    expect(document.activeElement?.textContent).toBe("Close");
    document.querySelector<HTMLButtonElement>(".stats-modal [data-action=close]")!.click();
    await opening;
    expect(document.querySelector(".stats-modal")).toBeNull();

    const again = openStatsModal();
    await vi.waitFor(() => expect(document.querySelector(".stats-modal")).not.toBeNull());
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await again;
    expect(document.querySelector(".stats-modal")).toBeNull();
  });
});
