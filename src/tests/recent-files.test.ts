import { describe, it, expect, beforeEach } from "vitest";
import { getRecentFiles, addRecentFile, removeRecentFile, clearRecentFiles } from "../state/recent-files";

describe("recent files", () => {
  beforeEach(() => {
    clearRecentFiles();
  });

  it("starts empty", () => {
    expect(getRecentFiles()).toEqual([]);
  });

  it("adds files and keeps most recent first", () => {
    addRecentFile("/a/test.md");
    addRecentFile("/b/doc.txt");

    expect(getRecentFiles()).toEqual(["/b/doc.txt", "/a/test.md"]);
  });

  it("deduplicates when same file is added again", () => {
    addRecentFile("/a/test.md");
    addRecentFile("/b/doc.txt");
    addRecentFile("/a/test.md");

    expect(getRecentFiles()).toEqual(["/a/test.md", "/b/doc.txt"]);
  });

  it("removes a file", () => {
    addRecentFile("/a/test.md");
    addRecentFile("/b/doc.txt");

    removeRecentFile("/a/test.md");

    expect(getRecentFiles()).toEqual(["/b/doc.txt"]);
  });

  it("caps at max files", () => {
    for (let i = 0; i < 15; i++) {
      addRecentFile(`/file-${i}.md`);
    }

    expect(getRecentFiles().length).toBeLessThanOrEqual(10);
  });

  it("persists in localStorage", () => {
    addRecentFile("/test/save.md");

    // Simulate reload by reading from localStorage
    const stored = localStorage.getItem("flaire-recent-files");
    expect(stored).not.toBeNull();
    expect(JSON.parse(stored!)).toContain("/test/save.md");
  });
});
