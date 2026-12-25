import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { renderChangesPanel, setChangesVisible, refreshChanges, resetChangesPanel, type ChangesHost } from "../components/changes-panel";
import { setHistoryFs, commitProject, recordChange } from "../history/service";
import { setHistoryEnabled } from "../state/settings";

let base: string;
let book: string;
let el: HTMLElement;
let folder: string | null;
let editorText: Record<string, string>;
let host: ChangesHost & { messages: string[]; recovered: [string, string][] };

const write = (p: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(book, p)), { recursive: true });
  fs.writeFileSync(path.join(book, p), text);
};
const flush = async () => {
  await refreshChanges();
  await new Promise(r => setTimeout(r, 0));
};
/** Wait until the panel shows something (git work is async). */
async function until(check: () => unknown, ms = 3000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) throw new Error("timed out: " + el.textContent);
    await new Promise(r => setTimeout(r, 10));
  }
}
const click = (sel: string, root: ParentNode = document) => (root.querySelector(sel) as HTMLElement).click();

beforeEach(async () => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), "flaire-panel-"));
  book = path.join(base, "My Novel");
  fs.mkdirSync(path.join(book, ".flaire"), { recursive: true });
  setHistoryFs(fs);
  setHistoryEnabled(true);
  resetChangesPanel();
  document.body.innerHTML = "";
  el = document.createElement("div");
  document.body.appendChild(el);
  folder = book;
  editorText = {};
  host = {
    messages: [],
    recovered: [],
    getFolder: () => folder,
    applyText: async (p, transform) => {
      const current = editorText[p] ?? fs.readFileSync(p, "utf8");
      const next = transform(current);
      if (next === null) return false;
      editorText[p] = next;
      return true;
    },
    recoverFile: async (p, text) => {
      host.recovered.push([p, text]);
      return p;
    },
    openSettings: () => host.messages.push("settings"),
    notify: m => host.messages.push(m),
  };
  renderChangesPanel(el, host);
});

afterEach(() => {
  document.querySelector(".diff-overlay")?.remove();
  fs.rmSync(base, { recursive: true, force: true });
});

describe("Changes panel", () => {
  it("lists changes newest first, grouped by day, and updates after each save", async () => {
    write("Chapters/chapter001.md", "# Chapter 1\n");
    await commitProject(book, "Started the book");
    setChangesVisible(true);
    await until(() => el.querySelector(".change-entry"));
    expect(el.querySelector(".changes-day")?.textContent).toBe("Today");
    expect(el.querySelector(".changes-project-name")?.textContent).toBe("My Novel · 1 version");
    expect(el.querySelector(".change-head")?.getAttribute("title")).toMatch(/· Started the book$/);

    write("Chapters/chapter001.md", "# Chapter 1\n\nThe storm came.\n");
    await recordChange(path.join(book, "Chapters/chapter001.md"), "Saved");
    await until(() => el.querySelectorAll(".change-entry").length === 2);
    expect([...el.querySelectorAll(".change-summary")].map(s => s.textContent)).toEqual([
      "Saved chapter001.md", "Started the book",
    ]);
    expect(el.querySelector(".change-time")?.textContent).toMatch(/^\d\d:\d\d$/);
  });

  it("shows the files a change touched, and their differences", async () => {
    write("Chapters/chapter001.md", "# Chapter 1\n\nThe storm came at noon.\n\nShe was afraid.\n\nThe door banged.\n");
    await commitProject(book, "Started the book");
    write("Chapters/chapter001.md", "# Chapter 1\n\nThe storm came at dusk.\n\nThe door banged.\n");
    write("Plot/main.md", "# Plot\n");
    await recordChange(path.join(book, "Chapters/chapter001.md"), "Saved");
    setChangesVisible(true);
    await until(() => el.querySelector(".change-entry"));

    click(".change-entry .change-head", el);
    await until(() => el.querySelector(".change-file"));
    expect([...el.querySelectorAll(".change-file")].map(f => [f.getAttribute("data-kind"), f.getAttribute("data-path")])).toEqual([
      ["modified", "Chapters/chapter001.md"],
      ["added", "Plot/main.md"],
    ]);

    click('.change-file[data-path="Chapters/chapter001.md"] .change-file-open', el);
    await until(() => document.querySelector(".diff-overlay"));
    const viewer = document.querySelector(".diff-modal")!;
    expect(viewer.querySelector("h2")?.textContent).toBe("Chapters/chapter001.md");
    expect(viewer.querySelector(".diff-subtitle")?.textContent).toMatch(/^Saved Chapters\/chapter001\.md · Today, \d\d:\d\d$/);
    expect([...viewer.querySelectorAll("del")].map(d => d.textContent)).toEqual(["noon", "She was afraid.\n\n"]);
    expect([...viewer.querySelectorAll("ins")].map(d => d.textContent)).toEqual(["dusk"]);

    // Put the deleted paragraph back into the file
    const chapter = path.join(book, "Chapters/chapter001.md");
    const removal = [...viewer.querySelectorAll(".diff-change")][1];
    click('[data-diff-action="put-back"]', removal);
    await until(() => editorText[chapter]);
    expect(editorText[chapter]).toBe("# Chapter 1\n\nThe storm came at dusk.\n\nShe was afraid.\n\nThe door banged.\n");
    expect(host.messages[host.messages.length - 1]).toMatch(/Put the text back into chapter001\.md/);

    // Or restore the whole earlier version
    click('.diff-actions [data-diff-action="run"]', viewer);
    await until(() => editorText[chapter].includes("noon"));
    expect(editorText[chapter]).toBe("# Chapter 1\n\nThe storm came at noon.\n\nShe was afraid.\n\nThe door banged.\n");

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.querySelector(".diff-overlay")).toBeNull();
  });

  it("recovers deleted files", async () => {
    write("Chapters/chapter002.md", "# Two\n\nLost words.\n");
    await commitProject(book, "Started the book");
    fs.rmSync(path.join(book, "Chapters/chapter002.md"));
    await recordChange(path.join(book, "Chapters/chapter002.md"), "Deleted");
    setChangesVisible(true);
    await until(() => el.querySelector(".change-entry"));
    expect(el.querySelector(".change-summary")?.textContent).toBe("Deleted chapter002.md");
    click(".change-head", el);
    await until(() => el.querySelector(".change-recover"));
    click(".change-recover", el);
    await until(() => host.recovered.length);
    expect(host.recovered).toEqual([[`${book}/Chapters/chapter002.md`, "# Two\n\nLost words.\n"]]);
    expect(host.messages[host.messages.length - 1]).toBe("Recovered chapter002.md");
  });

  it("explains when there is no history, and can start one", async () => {
    folder = null;
    setChangesVisible(true);
    await flush();
    expect(el.textContent).toContain("Open a book project");

    folder = path.join(base, "Loose");
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, "notes.md"), "notes");
    await flush();
    expect(el.textContent).toContain("isn't a book project");
    click('[data-changes-action="turn-on"]', el);
    await until(() => el.querySelector(".change-entry"));
    expect(el.querySelector(".change-summary")?.textContent).toBe("Started keeping history");

    folder = book;
    await flush();
    expect(el.textContent).toContain("No history yet");
  });

  it("points to Settings when history is turned off", async () => {
    setHistoryEnabled(false);
    setChangesVisible(true);
    await flush();
    expect(el.textContent).toContain("History is turned off.");
    click('[data-changes-action="settings"]', el);
    expect(host.messages).toEqual(["settings"]);
  });

  it("does not read the history while hidden", async () => {
    const getFolder = vi.spyOn(host, "getFolder");
    await refreshChanges();
    expect(getFolder).not.toHaveBeenCalled();
  });
});
