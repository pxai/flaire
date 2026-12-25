import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../utils/book-project", async (orig) => ({
  ...(await orig<typeof import("../utils/book-project")>()),
  convertToBook: vi.fn(async () => ({ ok: true, moved: [{ from: "/n/ch1.md", to: "/n/Chapters/ch1.md" }] })),
}));
vi.mock("@tauri-apps/plugin-fs", () => ({}));

import { openConvertModal, isPlainFolder } from "../components/convert-modal";
import { convertToBook } from "../utils/book-project";

const entries = [
  { name: "ch1.md", isDirectory: false, path: "/n/ch1.md" },
  { name: "ideas.md", isDirectory: false, path: "/n/ideas.md" },
  { name: "cover.png", isDirectory: false, path: "/n/cover.png" },
  { name: ".hidden.md", isDirectory: false, path: "/n/.hidden.md" },
  { name: "plot", isDirectory: true, path: "/n/plot" },
];
const q = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

describe("Make a folder a book", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    localStorage.clear();
    vi.mocked(convertToBook).mockClear();
  });

  it("lists the sections and the text files, with a guess for each", () => {
    void openConvertModal("/n", entries);
    expect(q("#convert-title").textContent).toContain("“n”");
    const sections = [...document.querySelectorAll<HTMLInputElement>("[data-section]")];
    expect(sections.map(s => s.dataset.section)).toEqual(["Chapters", "Characters", "Plot", "Locations", "ARCHIVE"]);
    // An existing "plot" folder is used as it is
    expect(sections[2].disabled).toBe(true);
    const selects = [...document.querySelectorAll<HTMLSelectElement>("[data-file]")];
    expect(selects.map(s => s.dataset.file)).toEqual(["/n/ch1.md", "/n/ideas.md"]);
    expect(selects.map(s => s.value)).toEqual(["Chapters", ""]);
    expect([...selects[0].options].map(o => o.value)).toContain("plot");
  });

  it("converts with the chosen folders and moves", async () => {
    const result = openConvertModal("/n", entries);
    q<HTMLInputElement>('[data-section="ARCHIVE"]').checked = false;
    q<HTMLSelectElement>('[data-file="/n/ideas.md"]').value = "plot";
    q<HTMLButtonElement>('[data-action="convert"]').click();
    expect(await result).toEqual({ kind: "converted", moved: [{ from: "/n/ch1.md", to: "/n/Chapters/ch1.md" }] });
    expect(convertToBook).toHaveBeenCalledWith("/n", {
      folders: ["Chapters", "Characters", "Locations"],
      moves: [{ from: "/n/ch1.md", folder: "Chapters" }, { from: "/n/ideas.md", folder: "plot" }],
    });
    expect(document.querySelector(".convert-modal")).toBeNull();
  });

  it("keeps the dialog open with the error when converting fails", async () => {
    vi.mocked(convertToBook).mockResolvedValueOnce({ ok: false, error: "Could not: denied" });
    void openConvertModal("/n", entries);
    q<HTMLButtonElement>('[data-action="convert"]').click();
    await vi.waitFor(() => expect(q(".convert-error").hidden).toBe(false));
    expect(q(".convert-error").textContent).toBe("Could not: denied");
    expect(q<HTMLButtonElement>('[data-action="convert"]').disabled).toBe(false);
  });

  it("remembers a folder opened as a plain folder; Esc doesn't", async () => {
    let result = openConvertModal("/n", entries);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(await result).toEqual({ kind: "plain" });
    expect(isPlainFolder("/n")).toBe(false);

    result = openConvertModal("/n", entries);
    q<HTMLButtonElement>('[data-action="plain"]').click();
    expect(await result).toEqual({ kind: "plain" });
    expect(isPlainFolder("/n")).toBe(true);
    expect(convertToBook).not.toHaveBeenCalled();
  });

  it("says so when there are no text files", () => {
    void openConvertModal("/n", [entries[4]]);
    expect(document.querySelector("[data-file]")).toBeNull();
    expect(q(".convert-modal").textContent).toContain("no text files");
  });
});
