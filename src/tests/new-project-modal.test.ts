import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@tauri-apps/plugin-fs", () => ({
  mkdir: vi.fn(),
  writeTextFile: vi.fn(),
  readTextFile: vi.fn(),
  exists: vi.fn(async () => false),
  rename: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
  save: vi.fn(),
}));

import { mkdir, writeTextFile } from "@tauri-apps/plugin-fs";
import { open } from "@tauri-apps/plugin-dialog";
import { openNewProjectModal } from "../components/new-project-modal";

const q = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const type = (value: string) => {
  const input = q<HTMLInputElement>("#project-title");
  input.value = value;
  input.dispatchEvent(new Event("input"));
};

describe("New Book Project dialog", () => {
  beforeEach(() => {
    vi.mocked(mkdir).mockReset().mockResolvedValue(undefined);
    vi.mocked(writeTextFile).mockReset().mockResolvedValue(undefined);
    vi.mocked(open).mockReset();
  });

  afterEach(() => {
    document.querySelectorAll(".modal-overlay").forEach(el => el.remove());
  });

  it("shows the layout and disables Create until title and location are set", async () => {
    openNewProjectModal({ defaultLocation: null, onCreated: vi.fn() });
    expect(q(".project-layout").textContent).toContain("chapter001.md");
    expect(q(".project-layout").textContent).toContain("ARCHIVE/");
    const create = q<HTMLButtonElement>('[data-action="create"]');
    expect(create.disabled).toBe(true);

    type("My Novel");
    expect(create.disabled).toBe(true);

    vi.mocked(open).mockResolvedValue("/books");
    q<HTMLButtonElement>('[data-action="browse"]').click();
    await vi.waitFor(() => expect(create.disabled).toBe(false));
    expect(q("#project-preview").textContent).toBe("Creates /books/My Novel");
  });

  it("creates the project and reports it", async () => {
    const onCreated = vi.fn();
    openNewProjectModal({ defaultLocation: "/books", onCreated });
    type("My Novel");
    q<HTMLButtonElement>('[data-action="create"]').click();
    await vi.waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(onCreated.mock.calls[0][0]).toEqual({
      ok: true,
      projectDir: "/books/My Novel",
      firstFile: "/books/My Novel/Chapters/chapter001.md",
    });
    expect(document.querySelector(".modal-overlay")).toBeNull();
  });

  it("keeps the dialog open with an error when creation fails", async () => {
    vi.mocked(mkdir).mockRejectedValueOnce(new Error("File exists"));
    const onCreated = vi.fn();
    openNewProjectModal({ defaultLocation: "/books", onCreated });
    type("Existing");
    q<HTMLButtonElement>('[data-action="create"]').click();
    await vi.waitFor(() => expect(q("#project-error").textContent).toContain("already exist"));
    expect(onCreated).not.toHaveBeenCalled();
    expect(document.querySelector(".modal-overlay")).not.toBeNull();
  });

  it("cancel closes without creating anything", () => {
    openNewProjectModal({ defaultLocation: "/books", onCreated: vi.fn() });
    type("Novel");
    q<HTMLButtonElement>('[data-action="cancel"]').click();
    expect(document.querySelector(".modal-overlay")).toBeNull();
    expect(mkdir).not.toHaveBeenCalled();
  });
});
