import { describe, it, expect, vi, afterEach } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { aiReview, setAiMarks, setActiveAiMark, getAiMarkRange, aiMarkCount } from "../ai/extension";

let view: EditorView | null = null;

function makeView(doc: string, onClick?: (id: string) => void): EditorView {
  const parent = document.createElement("div");
  document.body.appendChild(parent);
  view = new EditorView({ state: EditorState.create({ doc, extensions: [aiReview(onClick)] }), parent });
  return view;
}

afterEach(() => {
  view?.destroy();
  view = null;
  document.body.innerHTML = "";
});

const DOC = "The storm had been building since noon.";

describe("AI review underlines", () => {
  it("underlines passages with their severity", () => {
    const v = makeView(DOC);
    v.dispatch({ effects: setAiMarks.of([
      { id: "a", from: 4, to: 9, severity: "high" },
      { id: "b", from: 34, to: 38, severity: "low" },
    ]) });
    expect(aiMarkCount(v.state)).toBe(2);
    const marks = v.contentDOM.querySelectorAll(".cm-ai-issue");
    expect([...marks].map(m => [m.textContent, m.getAttribute("data-ai-issue")])).toEqual([["storm", "a"], ["noon", "b"]]);
    expect(marks[0].classList.contains("cm-ai-high")).toBe(true);
    expect(marks[1].classList.contains("cm-ai-low")).toBe(true);
  });

  it("moves underlines with edits and drops deleted passages", () => {
    const v = makeView(DOC);
    v.dispatch({ effects: setAiMarks.of([{ id: "a", from: 4, to: 9, severity: "medium" }, { id: "b", from: 34, to: 38, severity: "medium" }]) });
    v.dispatch({ changes: { from: 0, insert: "Then " } });
    expect(getAiMarkRange(v.state, "a")).toEqual({ from: 9, to: 14 });
    v.dispatch({ changes: { from: 9, to: 14 } }); // delete "storm"
    expect(getAiMarkRange(v.state, "a")).toBeNull();
    expect(getAiMarkRange(v.state, "b")).not.toBeNull();
  });

  it("replaces and clears the underlines", () => {
    const v = makeView(DOC);
    v.dispatch({ effects: setAiMarks.of([{ id: "a", from: 4, to: 9, severity: "medium" }]) });
    v.dispatch({ effects: setAiMarks.of([{ id: "c", from: 0, to: 3, severity: "medium" }]) });
    expect(getAiMarkRange(v.state, "a")).toBeNull();
    expect(getAiMarkRange(v.state, "c")).toEqual({ from: 0, to: 3 });
    v.dispatch({ effects: setAiMarks.of([]) });
    expect(aiMarkCount(v.state)).toBe(0);
  });

  it("ignores out-of-range and empty marks", () => {
    const v = makeView(DOC);
    v.dispatch({ effects: setAiMarks.of([{ id: "a", from: 5, to: 5, severity: "low" }, { id: "b", from: 30, to: 999, severity: "low" }]) });
    expect(getAiMarkRange(v.state, "a")).toBeNull();
    expect(getAiMarkRange(v.state, "b")).toEqual({ from: 30, to: DOC.length });
  });

  it("highlights the active issue", () => {
    const v = makeView(DOC);
    v.dispatch({ effects: setAiMarks.of([{ id: "a", from: 4, to: 9, severity: "medium" }, { id: "b", from: 34, to: 38, severity: "medium" }]) });
    v.dispatch({ effects: setActiveAiMark.of("b") });
    const active = v.contentDOM.querySelectorAll(".cm-ai-active");
    expect([...active].map(a => a.textContent)).toEqual(["noon"]);
    v.dispatch({ effects: setActiveAiMark.of(null) });
    expect(v.contentDOM.querySelectorAll(".cm-ai-active")).toHaveLength(0);
  });

  it("reports clicks on an underlined passage", () => {
    const onClick = vi.fn();
    const v = makeView(DOC, onClick);
    v.dispatch({ effects: setAiMarks.of([{ id: "a", from: 4, to: 9, severity: "medium" }]) });
    (v.contentDOM.querySelector(".cm-ai-issue") as HTMLElement).click();
    expect(onClick).toHaveBeenCalledWith("a");
    onClick.mockClear();
    (v.contentDOM.querySelector(".cm-line") as HTMLElement).click();
    expect(onClick).not.toHaveBeenCalled();
  });
});
