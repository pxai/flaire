import { describe, it, expect } from "vitest";
import { checkName, stemLength, parentOf, baseName, joinPath, isWithin } from "../utils/entry-names";

describe("checkName", () => {
  const siblings = ["chapter001.md", "Notes", "README"];

  it("keeps good names and makes a file without an extension a Markdown file", () => {
    expect(checkName("  Chapter 2  ", { siblings, isDir: false })).toEqual({ ok: true, name: "Chapter 2.md" });
    expect(checkName("plan.txt", { siblings, isDir: false })).toEqual({ ok: true, name: "plan.txt" });
    expect(checkName("Research", { siblings, isDir: true })).toEqual({ ok: true, name: "Research" });
    expect(checkName("v1.2 notes.md", { siblings, isDir: false })).toEqual({ ok: true, name: "v1.2 notes.md" });
  });

  it("refuses empty, hidden and impossible names", () => {
    expect(checkName("   ", { siblings, isDir: false })).toEqual({ ok: false, error: "empty" });
    expect(checkName(".draft.md", { siblings, isDir: false })).toEqual({ ok: false, error: "hidden" });
    for (const bad of ["a/b", "a\\b", "what?", "a:b", "..", "trailing.", "tab\there", "x|y"]) {
      expect(checkName(bad, { siblings, isDir: true })).toEqual({ ok: false, error: "invalid" });
    }
  });

  it("refuses a name that's already there, whatever its case", () => {
    expect(checkName("CHAPTER001.md", { siblings, isDir: false })).toEqual({ ok: false, error: "taken" });
    expect(checkName("chapter001", { siblings, isDir: false })).toEqual({ ok: false, error: "taken" });
    expect(checkName("notes", { siblings, isDir: true })).toEqual({ ok: false, error: "taken" });
  });

  it("lets a rename change only the case, and keeps a file without an extension as it is", () => {
    expect(checkName("Chapter001.md", { siblings, isDir: false, current: "chapter001.md" })).toEqual({ ok: true, name: "Chapter001.md" });
    expect(checkName("LICENSE", { siblings, isDir: false, current: "README" })).toEqual({ ok: true, name: "LICENSE" });
  });
});

describe("path helpers", () => {
  it("select the name without its extension", () => {
    expect(stemLength("chapter001.md", false)).toBe(10);
    expect(stemLength("README", false)).toBe(6);
    expect(stemLength("v1.2", true)).toBe(4);
  });

  it("split and join paths", () => {
    expect(parentOf("/b/Chapters/one.md")).toBe("/b/Chapters");
    expect(parentOf("/b")).toBe("/");
    expect(baseName("/b/Chapters/")).toBe("Chapters");
    expect(joinPath("/b/", "x.md")).toBe("/b/x.md");
    expect(isWithin("/b/Chapters/one.md", "/b/Chapters")).toBe(true);
    expect(isWithin("/b/Chapters2", "/b/Chapters")).toBe(false);
  });
});
