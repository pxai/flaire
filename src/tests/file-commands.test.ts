import { describe, it, expect, vi } from "vitest";
import { isFileTypeAllowed, loadFile } from "../utils/file-commands";

vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn(),
}));

import { readTextFile } from "@tauri-apps/plugin-fs";

describe("isFileTypeAllowed", () => {
  it("allows .txt files", () => {
    expect(isFileTypeAllowed("document.txt")).toBe(true);
  });

  it("allows .md files", () => {
    expect(isFileTypeAllowed("README.md")).toBe(true);
  });

  it("rejects .pdf files", () => {
    expect(isFileTypeAllowed("report.pdf")).toBe(false);
  });

  it("rejects files without extension", () => {
    expect(isFileTypeAllowed("Makefile")).toBe(false);
  });

  it("is case insensitive", () => {
    expect(isFileTypeAllowed("DOCUMENT.TXT")).toBe(true);
    expect(isFileTypeAllowed("README.MD")).toBe(true);
  });
});

describe("loadFile", () => {
  it("returns error for unsupported file types", async () => {
    const result = await loadFile("image.png");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("Unsupported file type");
    }
  });

  it("returns error when readTextFile fails", async () => {
    vi.mocked(readTextFile).mockRejectedValue(new Error("not found"));
    const result = await loadFile("/missing.md");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("Could not read file");
    }
  });

  it("returns content on success", async () => {
    vi.mocked(readTextFile).mockResolvedValue("hello world");
    const result = await loadFile("/test.md");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.content).toBe("hello world");
      expect(result.path).toBe("/test.md");
    }
  });
});
