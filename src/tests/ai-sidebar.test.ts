import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReviewResult, ReviewInput } from "../ai/review";

let pending: { input: ReviewInput; signal?: AbortSignal; resolve: (r: ReviewResult) => void } | null = null;

vi.mock("../ai/review", async importOriginal => {
  const actual = await importOriginal<typeof import("../ai/review")>();
  return {
    ...actual,
    runReview: (input: ReviewInput, opts: { signal?: AbortSignal } = {}) =>
      new Promise<ReviewResult>(resolve => {
        pending = { input, signal: opts.signal, resolve };
        opts.signal?.addEventListener("abort", () => resolve({ ok: false, error: "Cancelled.", cancelled: true }));
      }),
  };
});

import { renderAiSidebar, refreshAiReview, selectAiIssue, resetAiSidebar, type AiSidebarHost } from "../components/ai-sidebar";
import { resetSettings, setAiUrl, setAiKey } from "../state/settings";
import type { AiMark } from "../ai/extension";

const TEXT = "Mara stood at the top of the the stairs with a oil lamp.";

let container: HTMLElement;
let doc: { tabId: string; content: string; filePath: string | null; title: string };
let host: AiSidebarHost & { marks: AiMark[]; active: string | null; revealed: string[] };

function makeHost() {
  const h = {
    marks: [] as AiMark[],
    active: null as string | null,
    revealed: [] as string[],
    getDocument: () => doc,
    showMarks: (m: AiMark[]) => { h.marks = m; },
    setActiveMark: (id: string | null) => { h.active = id; },
    revealMark: (id: string) => {
      h.revealed.push(id);
      return h.marks.some(m => m.id === id);
    },
    openSettings: vi.fn(),
  };
  return h;
}

const REVIEW: ReviewResult = {
  ok: true,
  review: {
    tool: "grammar",
    providerLabel: "Anthropic (Claude)",
    model: "claude-opus-5-5",
    summary: "Two small slips.",
    issues: [
      { id: "i1", extract: "the the stairs", issue: "Repeated word.", category: "grammar", severity: "low", suggestion: "the stairs" },
      { id: "i2", extract: "a oil lamp", issue: "Use “an” before a vowel sound.", category: "grammar", severity: "medium", suggestion: "an oil lamp" },
      { id: "i3", extract: "a lighthouse keeper", issue: "Unclear who.", category: "character", severity: "high", suggestion: "" },
      { id: "i4", extract: "entire chapter", issue: "Very short.", category: "structure", severity: "medium", suggestion: "Expand." },
    ],
  },
};

const click = (sel: string) => (container.querySelector(sel) as HTMLElement).click();
const flush = () => new Promise(r => setTimeout(r, 0));

beforeEach(() => {
  localStorage.clear();
  resetSettings();
  resetAiSidebar();
  pending = null;
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.appendChild(container);
  doc = { tabId: "t1", content: TEXT, filePath: "/book/Chapters/ch1.md", title: "ch1.md" };
  host = makeHost();
  renderAiSidebar(container, host);
});

describe("AI tools bar", () => {
  it("lists the seven tools and asks to set up a provider", () => {
    expect([...container.querySelectorAll(".ai-tool-btn")].map(b => b.textContent?.trim()))
      .toEqual(["Story", "Character", "Immersion", "Dialogue", "Pacing", "Style", "Grammar"]);
    expect(container.querySelector(".ai-provider")?.textContent).toContain("No AI provider set up");
    click('[data-ai-action="settings"]');
    expect(host.openSettings).toHaveBeenCalled();
  });

  it("shows the detected provider and model", () => {
    setAiUrl("https://api.anthropic.com");
    setAiKey("sk-ant-x");
    refreshAiReview();
    expect(container.querySelector(".ai-provider")?.textContent).toBe("Anthropic (Claude) · claude-opus-5-5");
  });

  it("runs a review, underlines the issues and shows a bubble for each", async () => {
    click('[data-tool="grammar"]');
    expect(pending?.input).toMatchObject({ tool: "grammar", content: TEXT, filePath: "/book/Chapters/ch1.md" });
    expect(container.querySelector(".ai-loading")?.textContent).toContain("Grammar review of ch1.md");
    expect((container.querySelector('[data-tool="story"]') as HTMLButtonElement).disabled).toBe(true);

    pending!.resolve(REVIEW);
    await flush();

    expect(host.marks.map(m => [m.id, TEXT.slice(m.from, m.to), m.severity])).toEqual([
      ["i1", "the the stairs", "low"],
      ["i2", "a oil lamp", "medium"],
    ]);
    expect(container.querySelector(".ai-review-head")?.textContent).toContain("4 issues");
    expect(container.querySelector(".ai-summary")?.textContent).toBe("Two small slips.");
    const cards = container.querySelectorAll(".ai-issue");
    expect(cards).toHaveLength(4);
    expect(cards[0].querySelector(".ai-issue-suggestion")?.textContent).toContain("the stairs");
    expect(cards[2].querySelector(".ai-issue-missing")?.textContent).toBe("Passage not found in the text");
    expect(cards[3].querySelector(".ai-whole")?.textContent).toBe("Whole chapter");
    expect(container.querySelector('[data-tool="grammar"]')?.classList.contains("active")).toBe(true);
  });

  it("links bubbles and underlines both ways", async () => {
    click('[data-tool="grammar"]');
    pending!.resolve(REVIEW);
    await flush();

    click('.ai-issue[data-id="i2"]');
    expect(host.active).toBe("i2");
    expect(host.revealed).toEqual(["i2"]);
    expect(container.querySelector(".ai-issue.active")?.getAttribute("data-id")).toBe("i2");

    selectAiIssue("i1"); // clicked in the editor
    expect(host.active).toBe("i1");
    expect(container.querySelector(".ai-issue.active")?.getAttribute("data-id")).toBe("i1");
  });

  it("dismisses one issue and clears the whole review", async () => {
    click('[data-tool="grammar"]');
    pending!.resolve(REVIEW);
    await flush();

    click('.ai-issue[data-id="i1"] [data-ai-action="dismiss"]');
    expect(container.querySelectorAll(".ai-issue")).toHaveLength(3);
    expect(host.marks.map(m => m.id)).toEqual(["i2"]);
    expect(host.revealed).toEqual([]);

    click('[data-ai-action="clear"]');
    expect(host.marks).toEqual([]);
    expect(container.querySelector(".ai-placeholder")).not.toBeNull();
  });

  it("can be cancelled", async () => {
    click('[data-tool="story"]');
    click('[data-ai-action="cancel"]');
    await flush();
    expect(pending?.signal?.aborted).toBe(true);
    expect(container.querySelector(".ai-loading")).toBeNull();
    expect(container.querySelector(".ai-error")).toBeNull();
  });

  it("shows errors, with a Settings button when setup is needed", async () => {
    click('[data-tool="story"]');
    pending!.resolve({ ok: false, error: "No AI provider is configured.", needsSetup: true });
    await flush();
    expect(container.querySelector(".ai-error")?.textContent).toContain("No AI provider is configured.");
    click('.ai-error [data-ai-action="settings"]');
    expect(host.openSettings).toHaveBeenCalled();
  });

  it("keeps a review per tab and re-locates it after the text changed", async () => {
    click('[data-tool="grammar"]');
    pending!.resolve(REVIEW);
    await flush();

    doc = { tabId: "t2", content: "Another file.", filePath: null, title: "Untitled-1" };
    refreshAiReview(["t1", "t2"]);
    expect(host.marks).toEqual([]);
    expect(container.querySelector(".ai-placeholder")).not.toBeNull();

    doc = { tabId: "t1", content: `Opening line. ${TEXT}`, filePath: "/book/Chapters/ch1.md", title: "ch1.md" };
    refreshAiReview(["t1", "t2"]);
    expect(host.marks.map(m => doc.content.slice(m.from, m.to))).toEqual(["the the stairs", "a oil lamp"]);

    refreshAiReview(["t2"]); // t1 closed
    expect(host.marks).toEqual([]);
  });

  it("applies a review to the tab it was started in", async () => {
    click('[data-tool="grammar"]');
    doc = { tabId: "t2", content: "Another file.", filePath: null, title: "Untitled-1" };
    refreshAiReview(["t1", "t2"]);
    expect(container.querySelector(".ai-loading")?.textContent).toContain("(in another tab)");

    pending!.resolve(REVIEW);
    await flush();
    expect(host.marks).toEqual([]); // not shown on t2

    doc = { tabId: "t1", content: TEXT, filePath: "/book/Chapters/ch1.md", title: "ch1.md" };
    refreshAiReview(["t1", "t2"]);
    expect(host.marks).toHaveLength(2);
  });

  it("marks a bubble whose passage was deleted", async () => {
    click('[data-tool="grammar"]');
    pending!.resolve(REVIEW);
    await flush();
    host.marks = host.marks.filter(m => m.id !== "i1"); // passage edited away in the editor
    click('.ai-issue[data-id="i1"]');
    expect(container.querySelector('.ai-issue[data-id="i1"] .ai-issue-missing')).not.toBeNull();
  });
});
