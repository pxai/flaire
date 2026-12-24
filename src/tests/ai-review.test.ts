import { describe, it, expect, vi, beforeEach } from "vitest";

/** What SUMMARY.md contains; null = no such file */
let summaryFile: string | null = null;
const readPaths: string[] = [];
vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: async (path: string) => {
    readPaths.push(path);
    if (summaryFile === null) throw new Error("missing");
    return summaryFile;
  },
}));
vi.mock("../spellcheck/dictionaries", () => ({ findProjectRoot: async () => "/books/Lighthouse" }));

import { runReview, locateIssues, type AiIssue } from "../ai/review";

const SETTINGS = { aiUrl: "https://api.openai.com/v1", aiKey: "k", aiModel: "m" };

function reply(content: string) {
  return vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 }));
}

beforeEach(() => {
  summaryFile = null;
  readPaths.length = 0;
});

describe("runReview", () => {
  it("sends the tool's pass with the book summary and returns parsed issues", async () => {
    summaryFile = "The keeper's daughter must save the light.";
    const fetchMock = reply(JSON.stringify({
      summary: "Strong opening.",
      issues: [{ extract: "a oil lamp", issue: "Article", category: "grammar", severity: "low", suggestion: "an oil lamp" }],
    }));

    const r = await runReview(
      { tool: "grammar", content: "She held a oil lamp.", filePath: "/books/Lighthouse/Chapters/ch1.md", settings: SETTINGS },
      { fetch: fetchMock as unknown as typeof fetch },
    );

    expect(readPaths).toEqual(["/books/Lighthouse/SUMMARY.md"]);
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.messages[1].content).toContain("The keeper's daughter");
    expect(body.messages[1].content).toContain('<chapter file="ch1.md">');
    expect(body.messages[1].content).toContain("PASS 7 — Grammar");

    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.review).toMatchObject({ tool: "grammar", providerLabel: "OpenAI", model: "m", summary: "Strong opening." });
    expect(r.review.issues[0]).toMatchObject({ extract: "a oil lamp", severity: "low" });
    expect(r.review.issues[0].id).toMatch(/^ai-\d+-0$/);
  });

  it("works without a SUMMARY.md or a saved file", async () => {
    const fetchMock = reply("[]");
    const saved = await runReview({ tool: "story", content: "Text", filePath: "/x/ch.md", settings: SETTINGS }, { fetch: fetchMock as unknown as typeof fetch });
    expect(saved.ok && saved.review.issues).toEqual([]);
    const unsaved = await runReview({ tool: "story", content: "Text", filePath: null, settings: SETTINGS }, { fetch: fetchMock as unknown as typeof fetch });
    expect(unsaved.ok).toBe(true);
  });

  it("asks for setup before calling anything", async () => {
    const fetchMock = vi.fn();
    const r = await runReview(
      { tool: "story", content: "Text", filePath: null, settings: { aiUrl: "", aiKey: "", aiModel: "" } },
      { fetch: fetchMock as unknown as typeof fetch },
    );
    expect(r).toMatchObject({ ok: false, needsSetup: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an empty document", async () => {
    const r = await runReview({ tool: "story", content: "  \n", filePath: null, settings: SETTINGS });
    expect(r).toEqual({ ok: false, error: "There is no text to review yet." });
  });

  it("reports an unreadable reply", async () => {
    const r = await runReview(
      { tool: "story", content: "Text", filePath: null, settings: SETTINGS },
      { fetch: reply("Lovely chapter!") as unknown as typeof fetch },
    );
    expect(!r.ok && r.error).toMatch(/expected format/);
  });
});

describe("locateIssues", () => {
  const issue = (id: string, extract: string): AiIssue => ({
    id, extract, issue: "x", category: "prose", severity: "medium", suggestion: "",
  });

  it("places issues in reading order, so a repeated phrase maps to the occurrence after the previous issue", () => {
    const text = "He said no. Then she left. Then he said no.";
    const { marks, missing } = locateIssues(text, [issue("a", "Then she left"), issue("b", "he said no"), issue("c", "nowhere")]);
    expect(marks.map(m => [m.id, m.from])).toEqual([["a", 12], ["b", 32]]);
    expect([...missing]).toEqual(["c"]);
  });

  it("puts several issues about the same extract on the same passage", () => {
    const text = "He said no. Then he said no.";
    const { marks } = locateIssues(text, [issue("a", "Then he said no"), issue("b", "Then he said no")]);
    expect(marks.map(m => m.from)).toEqual([12, 12]);
  });

  it("skips whole-chapter issues without calling them missing", () => {
    const { marks, missing } = locateIssues("Text", [issue("a", "entire chapter")]);
    expect(marks).toEqual([]);
    expect(missing.size).toBe(0);
  });
});
