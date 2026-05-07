import { describe, it, expect, vi } from "vitest";

vi.mock("@tauri-apps/plugin-fs", () => ({
  writeTextFile: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: vi.fn(),
}));

import { writeFile, saveFileDialog } from "../utils/file-commands";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { save } from "@tauri-apps/plugin-dialog";

describe("writeFile", () => {
  it("returns error for unsupported file type", async () => {
    const result = await writeFile("image.png", "content");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("Unsupported file type");
    }
  });

  it("writes content to disk on success", async () => {
    vi.mocked(writeTextFile).mockResolvedValue(undefined);
    const result = await writeFile("/test.md", "hello world");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.path).toBe("/test.md");
    }
    expect(writeTextFile).toHaveBeenCalledWith("/test.md", "hello world");
  });

  it("returns error when write fails", async () => {
    vi.mocked(writeTextFile).mockRejectedValue(new Error("disk full"));
    const result = await writeFile("/test.md", "content");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("Could not save file");
    }
  });
});

describe("saveFileDialog", () => {
  it("returns selected path", async () => {
    vi.mocked(save).mockResolvedValue("/save/here.md");
    const result = await saveFileDialog();
    expect(result).toBe("/save/here.md");
  });

  it("returns null when user cancels", async () => {
    vi.mocked(save).mockResolvedValue(null);
    const result = await saveFileDialog();
    expect(result).toBeNull();
  });

  it("returns null on error", async () => {
    vi.mocked(save).mockRejectedValue(new Error("dialog error"));
    const result = await saveFileDialog();
    expect(result).toBeNull();
  });
});
