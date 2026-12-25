import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const files: Record<string, string> = {};
const dirs = new Set<string>();
const save = vi.fn();
const writeFile = vi.fn();

vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn(async (p: string) => {
    if (!(p in files)) throw new Error("not found");
    return files[p];
  }),
  writeFile: (...args: unknown[]) => writeFile(...args),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: (...args: unknown[]) => save(...args) }));
vi.mock("../utils/directory-commands", () => ({
  listDirectory: vi.fn(async (dir: string) => {
    const prefix = `${dir}/`;
    const names = new Set<string>();
    for (const p of [...Object.keys(files), ...dirs]) {
      if (p.startsWith(prefix)) names.add(p.slice(prefix.length).split("/")[0]);
    }
    return {
      ok: true,
      entries: [...names].map(name => ({ name, path: prefix + name, isDirectory: dirs.has(prefix + name) })),
    };
  }),
}));
vi.mock("../history/service", () => ({
  findHistoryRoot: vi.fn(async (p: string) => (p.startsWith("/books/Lighthouse") ? "/books/Lighthouse" : null)),
}));
vi.mock("../utils/book-project", () => ({
  readProjectInfo: vi.fn(async () => ({ title: "The Lighthouse", created: "2026-01-01" })),
}));
let currentDir: string | null = null;
vi.mock("../state/sidebar", () => ({ getCurrentDir: () => currentDir }));

import { collectBook } from "../export/book";
import { openExportModal } from "../components/export-modal";
import { createTab, getTabs, closeTab, setTabEditorContent } from "../state/tabs";

const q = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const flush = () => new Promise(r => setTimeout(r, 0));

function book() {
  for (const k of Object.keys(files)) delete files[k];
  dirs.clear();
  ["/books/Lighthouse/.flaire", "/books/Lighthouse/Chapters", "/books/Lighthouse/Chapters/Part two", "/books/Lighthouse/Notes"].forEach(d => dirs.add(d));
  files["/books/Lighthouse/Chapters/chapter10.md"] = "# Ten\n\nLast.";
  files["/books/Lighthouse/Chapters/chapter2.md"] = "# Two\n\nThe second chapter.";
  files["/books/Lighthouse/Chapters/chapter1.md"] = "# One\n\nIt began here, one two three.";
  files["/books/Lighthouse/Chapters/Part two/chapter11.md"] = "# Eleven\n\nLater.";
  files["/books/Lighthouse/Chapters/cover.png"] = "binary";
  files["/books/Lighthouse/Chapters/.draft.md"] = "hidden";
  files["/books/Lighthouse/Notes/ideas.md"] = "not a chapter";
}

describe("collecting the book for export", () => {
  beforeEach(() => {
    book();
    currentDir = "/books/Lighthouse";
    getTabs().slice().forEach(t => closeTab(t.id));
  });

  it("takes the text files in Chapters, in natural order, subfolders after", async () => {
    const source = await collectBook();
    expect(source).toMatchObject({ root: "/books/Lighthouse", title: "The Lighthouse", isBook: true });
    expect(source.chapters.map(c => c.label)).toEqual([
      "Chapters/chapter1.md", "Chapters/chapter2.md", "Chapters/chapter10.md", "Chapters/Part two/chapter11.md",
    ]);
  });

  it("uses what's on screen for chapters open in a tab", async () => {
    const id = createTab("/books/Lighthouse/Chapters/chapter2.md", "# Two\n\nThe second chapter.");
    setTabEditorContent(id, "# Two\n\nRewritten, not saved yet.");
    const source = await collectBook();
    expect(source.chapters[1].text).toContain("Rewritten, not saved yet.");
  });

  it("in a plain folder, takes its text files", async () => {
    currentDir = "/books/Lighthouse/Notes";
    files["/books/Lighthouse/Notes/b.txt"] = "Bee";
    const { findHistoryRoot } = await import("../history/service");
    vi.mocked(findHistoryRoot).mockResolvedValueOnce(null);
    const source = await collectBook();
    expect(source).toMatchObject({ root: "/books/Lighthouse/Notes", title: "Notes", isBook: false });
    expect(source.chapters.map(c => c.label)).toEqual(["b.txt", "ideas.md"]);
  });

  it("with no folder open, exports the active tab", async () => {
    currentDir = null;
    createTab(null, "# Loose\n\nUnsaved words.");
    const source = await collectBook();
    expect(source.root).toBeNull();
    expect(source.chapters).toHaveLength(1);
    expect(source.chapters[0].text).toContain("Unsaved words.");
  });
});

describe("the export dialog", () => {
  beforeEach(async () => {
    localStorage.clear();
    book();
    currentDir = "/books/Lighthouse";
    getTabs().slice().forEach(t => closeTab(t.id));
    save.mockReset();
    writeFile.mockReset();
    document.body.classList.remove("demo");
  });
  afterEach(() => document.querySelectorAll(".modal-overlay").forEach(el => el.remove()));

  const open = async (onDone = vi.fn()) => {
    openExportModal(await collectBook(), onDone);
    return onDone;
  };
  const boxes = () => [...document.querySelectorAll<HTMLInputElement>(".export-chapter input")];

  it("lists the chapters with their titles and word counts, all selected", async () => {
    await open();
    expect([...document.querySelectorAll(".export-chapter-title")].map(e => e.textContent)).toEqual(["One", "Two", "Ten", "Eleven"]);
    expect(document.querySelector(".export-chapter-meta")!.textContent).toBe("Chapters/chapter1.md · 7 words");
    expect(boxes().every(b => b.checked)).toBe(true);
    expect(q(".export-summary").textContent).toBe("4 of 4 · 15 words");
    expect(q<HTMLInputElement>("#export-title").value).toBe("The Lighthouse");
  });

  it("All and None select the chapters, and Export needs at least one", async () => {
    await open();
    const exportButton = q<HTMLButtonElement>('.export-modal [data-action="export"]');
    q<HTMLButtonElement>('[data-select="none"]').click();
    expect(boxes().some(b => b.checked)).toBe(false);
    expect(exportButton.disabled).toBe(true);
    expect(q(".export-summary").textContent).toBe("0 of 4 · 0 words");
    q<HTMLButtonElement>('[data-select="all"]').click();
    expect(exportButton.disabled).toBe(false);
  });

  it("offers six formats and shows PDF options only for PDF", async () => {
    await open();
    const formats = [...document.querySelectorAll<HTMLInputElement>('input[name="export-format"]')];
    expect(formats.map(f => f.value)).toEqual(["pdf", "epub", "docx", "html", "rtf", "mobi"]);
    expect(formats[0].checked).toBe(true);
    expect(q(".export-pdf-options").hidden).toBe(false);
    formats[1].click();
    expect(q(".export-pdf-options").hidden).toBe(true);
    expect(q(".export-format:last-child small").textContent).toContain("Send to Kindle only takes EPUB");
  });

  it("saves the chosen chapters in the chosen format and remembers the choices", async () => {
    save.mockResolvedValue("/books/Lighthouse/Out");
    const onDone = await open();
    q<HTMLInputElement>('input[name="export-format"][value="html"]').click();
    q<HTMLInputElement>("#export-author").value = "Ada Writer";
    boxes()[2].click(); // leave out "Ten"
    q<HTMLButtonElement>('.export-modal [data-action="export"]').click();
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());

    expect(save).toHaveBeenCalledWith({
      defaultPath: "/books/Lighthouse/The Lighthouse.html",
      filters: [{ name: "Web page (HTML)", extensions: ["html"] }],
    });
    // The extension is added when the name has none
    expect(writeFile.mock.calls[0][0]).toBe("/books/Lighthouse/Out.html");
    const html = new TextDecoder().decode(writeFile.mock.calls[0][1] as Uint8Array);
    expect(html).toContain('<meta name="author" content="Ada Writer">');
    expect(html).toContain(">Two</h1>");
    expect(html).toContain(">Eleven</h1>");
    expect(html).not.toContain(">Ten</h1>");
    expect(onDone).toHaveBeenCalledWith({ path: "/books/Lighthouse/Out.html", missing: 0 });
    expect(document.querySelector(".export-overlay")).toBeNull();

    // Next time: same format and author, "Ten" still left out
    await open();
    expect(q<HTMLInputElement>('input[name="export-format"][value="html"]').checked).toBe(true);
    expect(q<HTMLInputElement>("#export-author").value).toBe("Ada Writer");
    expect(boxes().map(b => b.checked)).toEqual([true, true, false, true]);
  });

  it("stays open when the save dialog is cancelled", async () => {
    save.mockResolvedValue(null);
    const onDone = await open();
    q<HTMLInputElement>('input[name="export-format"][value="rtf"]').click();
    q<HTMLButtonElement>('.export-modal [data-action="export"]').click();
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    await flush();
    expect(writeFile).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(document.querySelector(".export-overlay")).not.toBeNull();
    expect(q<HTMLButtonElement>('.export-modal [data-action="export"]').disabled).toBe(false);
  });

  it("shows an error when the file can't be written", async () => {
    save.mockResolvedValue("/locked/book.epub");
    writeFile.mockRejectedValue(new Error("permission denied"));
    await open();
    q<HTMLInputElement>('input[name="export-format"][value="epub"]').click();
    q<HTMLButtonElement>('.export-modal [data-action="export"]').click();
    await vi.waitFor(() => expect(q(".export-error").hidden).toBe(false));
    expect(q(".export-error").textContent).toBe("Could not export: permission denied");
  });

  it("downloads the file in the online demo", async () => {
    document.body.classList.add("demo");
    const clicked = vi.fn();
    const createObjectURL = vi.fn(() => "blob:book");
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { clicked(this.download); });
    const onDone = await open();
    expect(q('.export-modal [data-action="export"]').textContent).toBe("Download");
    q<HTMLInputElement>('input[name="export-format"][value="docx"]').click();
    q<HTMLButtonElement>('.export-modal [data-action="export"]').click();
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(save).not.toHaveBeenCalled();
    expect(clicked).toHaveBeenCalledWith("The Lighthouse.docx");
    click.mockRestore();
  });

  it("closes on Escape and Cancel", async () => {
    await open();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.querySelector(".export-overlay")).toBeNull();
    await open();
    q<HTMLButtonElement>('.export-modal [data-action="cancel"]').click();
    expect(document.querySelector(".export-overlay")).toBeNull();
  });
});
