import { describe, it, expect } from "vitest";
import { countWords, countCharacters, countLines } from "../utils/wordcount";

describe("countWords", () => {
  it("returns 0 for empty string", () => {
    expect(countWords("")).toBe(0);
  });

  it("returns 0 for whitespace only", () => {
    expect(countWords("   ")).toBe(0);
  });

  it("counts words in a simple sentence", () => {
    expect(countWords("hello world")).toBe(2);
  });

  it("counts words with extra whitespace", () => {
    expect(countWords("  hello   world  ")).toBe(2);
  });

  it("counts words across multiple lines", () => {
    expect(countWords("hello\nworld\nfoo bar")).toBe(4);
  });
});

describe("countCharacters", () => {
  it("returns 0 for empty string", () => {
    expect(countCharacters("")).toBe(0);
  });

  it("counts all characters including spaces", () => {
    expect(countCharacters("hello world")).toBe(11);
  });
});

describe("countLines", () => {
  it("returns 0 for empty string", () => {
    expect(countLines("")).toBe(0);
  });

  it("returns 1 for single line", () => {
    expect(countLines("hello")).toBe(1);
  });

  it("counts multiple lines", () => {
    expect(countLines("line1\nline2\nline3")).toBe(3);
  });
});
