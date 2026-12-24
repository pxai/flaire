import { describe, it, expect } from "vitest";
import { parseFeedback, locateExtract, isWholeChapter } from "../ai/feedback";

const item = {
  extract: "the the stairs",
  issue: "Repeated word.",
  category: "grammar",
  severity: "low",
  suggestion: "Remove one 'the'.",
};

describe("parseFeedback", () => {
  it("reads the {summary, issues} object", () => {
    const r = parseFeedback(JSON.stringify({ summary: "Solid chapter.", issues: [item] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.feedback.summary).toBe("Solid chapter.");
    expect(r.feedback.items).toEqual([item]);
  });

  it("reads the bare array from AGENT_EDITOR.md's format", () => {
    const r = parseFeedback(JSON.stringify([item]));
    expect(r.ok && r.feedback.items).toHaveLength(1);
  });

  it("finds JSON inside a Markdown fence or surrounding prose", () => {
    const fenced = "Here you go:\n```json\n" + JSON.stringify({ summary: "s", issues: [item] }) + "\n```\nHope it helps.";
    expect(parseFeedback(fenced).ok).toBe(true);
    const prose = "Sure! " + JSON.stringify([item]) + " Done.";
    expect(parseFeedback(prose).ok && (parseFeedback(prose) as { feedback: { items: unknown[] } }).feedback.items).toHaveLength(1);
  });

  it("normalizes unknown categories and severities, and skips empty items", () => {
    const r = parseFeedback(JSON.stringify({
      issues: [
        { extract: "x", issue: "A", category: "Show vs Tell", severity: "HIGH" },
        { extract: "y", issue: "B", category: "worldbuilding", severity: "critical" },
        { extract: "z" },
        "nonsense",
      ],
    }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.feedback.items.map(i => [i.category, i.severity])).toEqual([["show_vs_tell", "high"], ["other", "medium"]]);
    expect(r.feedback.items[0].suggestion).toBe("");
  });

  it("defaults a missing extract to the entire chapter", () => {
    const r = parseFeedback(JSON.stringify([{ issue: "No clear goal." }]));
    expect(r.ok && r.feedback.items[0].extract).toBe("entire chapter");
  });

  it("fails on a reply without JSON", () => {
    const r = parseFeedback("I think the chapter is lovely.");
    expect(r.ok).toBe(false);
  });
});

describe("locateExtract", () => {
  const doc = "# One\n\nMara stood at “the top” of the stairs —\nwaiting.\n\nShe left. Later, she came back to the stairs.";

  it("finds a verbatim extract", () => {
    const r = locateExtract(doc, "Mara stood at");
    expect(r).not.toBeNull();
    expect(doc.slice(r!.from, r!.to)).toBe("Mara stood at");
  });

  it("forgives curly quotes, dashes, line breaks and case", () => {
    const r = locateExtract(doc, 'mara stood at "the top" of the stairs - waiting.');
    expect(r).not.toBeNull();
    expect(doc.slice(r!.from, r!.to)).toBe("Mara stood at “the top” of the stairs —\nwaiting.");
  });

  it("strips quotes the model puts around the extract", () => {
    const r = locateExtract(doc, "“She left.”");
    expect(doc.slice(r!.from, r!.to)).toBe("She left.");
  });

  it("spans a 'start ... end' extract", () => {
    const r = locateExtract(doc, "She left ... to the stairs.");
    expect(doc.slice(r!.from, r!.to)).toBe("She left. Later, she came back to the stairs.");
    const ellipsis = locateExtract(doc, "She left… the stairs");
    expect(doc.slice(ellipsis!.from, ellipsis!.to)).toBe("She left. Later, she came back to the stairs");
  });

  it("falls back to the start when the end isn't found", () => {
    const r = locateExtract(doc, "She left ... in the rain");
    expect(doc.slice(r!.from, r!.to)).toBe("She left");
  });

  it("searches from a position, for repeated phrases", () => {
    const first = locateExtract(doc, "the stairs")!;
    const second = locateExtract(doc, "the stairs", first.to)!;
    expect(second.from).toBeGreaterThan(first.from);
    expect(doc.slice(second.from, second.to)).toBe("the stairs");
  });

  it("returns null for missing passages and for the entire chapter", () => {
    expect(locateExtract(doc, "a lighthouse")).toBeNull();
    expect(locateExtract(doc, "entire chapter")).toBeNull();
    expect(locateExtract(doc, "")).toBeNull();
  });

  it("recognises whole-chapter extracts", () => {
    expect(isWholeChapter("entire chapter")).toBe(true);
    expect(isWholeChapter("The whole chapter.")).toBe(true);
    expect(isWholeChapter("entire")).toBe(false);
  });
});
