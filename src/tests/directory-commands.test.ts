import { describe, it, expect, vi } from "vitest";

vi.mock("@tauri-apps/plugin-fs", () => ({
  readDir: vi.fn(),
  mkdir: vi.fn(),
  rename: vi.fn(),
  remove: vi.fn(),
  writeTextFile: vi.fn(),
}));

import { listDirectory, createFile, createDirectory, renameEntry, deleteEntry } from "../utils/directory-commands";
import { readDir, mkdir, rename, remove, writeTextFile } from "@tauri-apps/plugin-fs";

describe("listDirectory", () => {
  it("returns entries on success", async () => {
    vi.mocked(readDir).mockResolvedValue([
      { name: "docs", isDirectory: true, isFile: false, isSymlink: false },
      { name: "readme.md", isDirectory: false, isFile: true, isSymlink: false },
    ]);

    const result = await listDirectory("/test");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.entries).toHaveLength(2);
      expect(result.entries[0].name).toBe("docs");
      expect(result.entries[0].isDirectory).toBe(true);
      expect(result.entries[1].name).toBe("readme.md");
    }
  });

  it("returns error on failure", async () => {
    vi.mocked(readDir).mockRejectedValue(new Error("permission denied"));
    const result = await listDirectory("/root");
    expect(result.ok).toBe(false);
  });
});

describe("createFile", () => {
  it("creates file successfully", async () => {
    vi.mocked(writeTextFile).mockResolvedValue(undefined);
    const result = await createFile("/test/new.md");
    expect(result.ok).toBe(true);
  });

  it("returns error on failure", async () => {
    vi.mocked(writeTextFile).mockRejectedValue(new Error("disk full"));
    const result = await createFile("/test/new.md");
    expect(result.ok).toBe(false);
  });
});

describe("createDirectory", () => {
  it("creates directory successfully", async () => {
    vi.mocked(mkdir).mockResolvedValue(undefined);
    const result = await createDirectory("/test/newdir");
    expect(result.ok).toBe(true);
  });
});

describe("renameEntry", () => {
  it("renames successfully", async () => {
    vi.mocked(rename).mockResolvedValue(undefined);
    const result = await renameEntry("/old", "/new");
    expect(result.ok).toBe(true);
  });
});

describe("deleteEntry", () => {
  it("deletes successfully", async () => {
    vi.mocked(remove).mockResolvedValue(undefined);
    const result = await deleteEntry("/test/file.md");
    expect(result.ok).toBe(true);
  });
});
