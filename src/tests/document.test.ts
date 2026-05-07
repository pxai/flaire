import { describe, it, expect } from "vitest";
import { getFilePath, setFilePath, isDirty, markDirty, markClean } from "../state/document";

describe("document state", () => {
  it("starts clean with null path", () => {
    setFilePath(null);
    markClean();
    expect(getFilePath()).toBeNull();
    expect(isDirty()).toBe(false);
  });

  it("tracks file path after setting", () => {
    setFilePath("/test/doc.md");
    expect(getFilePath()).toBe("/test/doc.md");
    expect(isDirty()).toBe(false);
  });

  it("marks dirty", () => {
    markClean();
    markDirty();
    expect(isDirty()).toBe(true);
  });

  it("sets clean", () => {
    markDirty();
    markClean();
    expect(isDirty()).toBe(false);
  });

  it("setFilePath resets dirty to false", () => {
    setFilePath("/test/doc.md");
    expect(isDirty()).toBe(false);
  });
});
