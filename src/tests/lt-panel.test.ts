import { describe, it, expect, vi, beforeEach } from "vitest";

const addUserWord = vi.fn();
vi.mock("../spellcheck/dictionaries", () => ({ addUserWord: (w: string) => addUserWord(w) }));

import { renderLtPanel, type LtPanelHost } from "../components/lt-panel";
import { setLtState, resetLtStore, isLtIgnored } from "../languagetool/store";
import type { LtIssue } from "../languagetool/checker";

const TEXT = "She saw teh light. It were late.";
const ISSUES: LtIssue[] = [
  { from: 8, to: 11, actual: "teh", kind: "spelling", message: "Possible typo", replacements: ["the", "ten"], ruleId: "MORFOLOGIK", category: "Possible Typo" },
  { from: 22, to: 26, actual: "were", kind: "grammar", message: "Use “was”.", replacements: ["was"], ruleId: "AGREEMENT", category: "Grammar" },
];

let container: HTMLElement;
let text: string;
let host: LtPanelHost & { calls: string[] };

beforeEach(() => {
  resetLtStore();
  addUserWord.mockClear();
  text = TEXT;
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.appendChild(container);
  const calls: string[] = [];
  host = {
    calls,
    getText: () => text,
    reveal: (f, t) => calls.push(`reveal ${f}-${t}`),
    replace: (f, t, s) => calls.push(`replace ${f}-${t} ${s}`),
    turnOn: () => calls.push("on"),
    openSettings: () => calls.push("settings"),
    recheck: () => calls.push("recheck"),
  };
  renderLtPanel(container, host);
});

const click = (sel: string) => (container.querySelector(sel) as HTMLElement).click();

describe("LanguageTool panel", () => {
  it("offers to turn LanguageTool on", () => {
    expect(container.textContent).toContain("LanguageTool is off.");
    click('[data-lt-action="on"]');
    click('[data-lt-action="settings"]');
    expect(host.calls).toEqual(["on", "settings"]);
  });

  it("shows the service, status and counts", () => {
    setLtState({ status: "checking", service: "LanguageTool (free)" });
    expect(container.querySelector(".ai-provider")?.textContent).toBe("LanguageTool (free)");
    expect(container.querySelector(".lt-status")?.textContent).toContain("Checking");
    setLtState({ status: "ready", issues: ISSUES });
    expect(container.querySelector(".lt-status")?.textContent).toBe("2 problems");
    expect([...container.querySelectorAll(".lt-count")].map(c => c.textContent)).toEqual(["1 spelling", "1 grammar"]);
    setLtState({ issues: [] });
    expect(container.querySelector(".lt-status")?.textContent).toBe("No problems found");
  });

  it("lists each problem with its context and fixes", () => {
    setLtState({ status: "ready", service: "x", issues: ISSUES });
    const cards = container.querySelectorAll(".lt-issue");
    expect(cards).toHaveLength(2);
    expect(cards[0].querySelector("mark")?.textContent).toBe("teh");
    expect(cards[0].querySelector(".lt-context")?.textContent).toContain("She saw teh light.");
    expect([...cards[0].querySelectorAll(".lt-fix")].map(b => b.textContent)).toEqual(["the", "ten"]);
    expect(cards[0].querySelector('[data-lt-action="learn"]')).not.toBeNull();
    expect(cards[1].querySelector('[data-lt-action="learn"]')).toBeNull();
  });

  it("jumps to a problem, applies a fix, ignores and learns", () => {
    setLtState({ status: "ready", service: "x", issues: ISSUES });
    click('.lt-issue[data-index="1"]');
    expect(container.querySelector(".lt-issue.active")?.getAttribute("data-index")).toBe("1");
    click('.lt-issue[data-index="0"] .lt-fix');
    click('.lt-issue[data-index="1"] [data-lt-action="ignore"]');
    click('.lt-issue[data-index="0"] [data-lt-action="learn"]');
    expect(host.calls).toEqual(["reveal 22-26", "replace 8-11 the", "recheck"]);
    expect(isLtIgnored(ISSUES[1])).toBe(true);
    expect(addUserWord).toHaveBeenCalledWith("teh");
  });

  it("finds a problem that moved, and skips one whose text is gone", () => {
    setLtState({ status: "ready", service: "x", issues: ISSUES });
    text = `Yes. ${TEXT}`;
    click('.lt-issue[data-index="0"] .lt-fix');
    text = "Completely different.";
    click('.lt-issue[data-index="1"] .lt-fix');
    expect(host.calls).toEqual(["replace 13-16 the"]);
  });

  it("shows errors with a link to Settings", () => {
    setLtState({ status: "error", service: "x", issues: [], error: "LanguageTool rejected the username or API key." });
    expect(container.querySelector(".ai-error")?.textContent).toContain("rejected");
    click('.ai-error [data-lt-action="settings"]');
    expect(host.calls).toEqual(["settings"]);
  });
});
