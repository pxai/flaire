import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@tauri-apps/plugin-fs", () => ({
  readDir: vi.fn(async () => { throw new Error("not found"); }),
  readTextFile: vi.fn(async () => { throw new Error("not found"); }),
  writeTextFile: vi.fn(async () => {}),
  mkdir: vi.fn(async () => {}),
}));

import { EditorView } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { forEachDiagnostic, type Diagnostic } from "@codemirror/lint";
import { spellcheck, toDiagnostics, type SpellcheckContext } from "../spellcheck/extension";
import { addUserWord, reloadDictionaries } from "../spellcheck/dictionaries";
import { addProjectWord } from "../spellcheck/dictionaries";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import type { Issue } from "../spellcheck/checker";

vi.mock("../spellcheck/dictionaries", async (orig) => {
  const actual = await orig<typeof import("../spellcheck/dictionaries")>();
  return { ...actual, addProjectWord: vi.fn(actual.addProjectWord) };
});

const issue = (over: Partial<Issue> = {}): Issue => ({
  from: 4, to: 11, kind: "spelling", rule: "spelling", message: "Unknown word “terible”",
  actual: "terible", replacements: ["terrible", "terribly"], ...over,
});

describe("toDiagnostics", () => {
  it("maps spelling issues to errors with replacements and dictionary actions", () => {
    const [d] = toDiagnostics([issue()], "/books/Novel");
    expect(d.severity).toBe("error");
    expect(d.source).toBe("Spelling");
    expect(d.markClass).toBe("cm-spell-spelling");
    expect(d.actions!.map(a => a.name)).toEqual(["terrible", "terribly", "Add to project", "Add to my dictionary"]);
  });

  it("omits Add to project for unsaved documents", () => {
    const [d] = toDiagnostics([issue()], null);
    expect(d.actions!.map(a => a.name)).toEqual(["terrible", "terribly", "Add to my dictionary"]);
  });

  it("maps grammar issues to warnings without dictionary actions", () => {
    const [d] = toDiagnostics([issue({ kind: "grammar", rule: "a-an", actual: "a", replacements: ["an"] })], null);
    expect(d.severity).toBe("warning");
    expect(d.actions!.map(a => a.name)).toEqual(["an"]);
  });

  it("actions apply the replacement at the diagnostic's current position", () => {
    const view = new EditorView({ state: EditorState.create({ doc: "The terible day" }), parent: document.body });
    const [d] = toDiagnostics([issue()], null);
    d.actions![0].apply(view, 4, 11);
    expect(view.state.doc.toString()).toBe("The terrible day");
    view.destroy();
  });

  it("Add to project writes to the project dictionary", () => {
    const [d] = toDiagnostics([issue()], "/books/Novel");
    d.actions!.find(a => a.name === "Add to project")!.apply({} as EditorView, 0, 0);
    expect(addProjectWord).toHaveBeenCalledWith("/books/Novel", "terible");
  });
});

describe("spellcheck extension in a real editor", { timeout: 20000 }, () => {
  let view: EditorView;
  let ctx: SpellcheckContext;

  const diagnostics = () => {
    const out: Diagnostic[] = [];
    forEachDiagnostic(view.state, d => out.push(d));
    return out;
  };

  beforeEach(() => {
    localStorage.clear();
    reloadDictionaries();
    ctx = { filePath: "/books/Novel/Chapters/chapter001.md", readOnly: false, language: "en-US" };
  });

  afterEach(() => view?.destroy());

  const mount = (doc: string) => {
    view = new EditorView({
      state: EditorState.create({ doc, extensions: [spellcheck(() => ctx)] }),
      parent: document.body,
    });
  };

  it("underlines misspellings and grammar problems", async () => {
    mount("Elowen opened the the door. It was terible.");
    await vi.waitFor(() => expect(diagnostics().length).toBe(3), { timeout: 10000 });
    expect(diagnostics().map(d => view.state.sliceDoc(d.from, d.to))).toEqual(["Elowen", "the the", "terible"]);
  });

  it("re-checks after a word is added to my dictionary", async () => {
    mount("Elowen waited.");
    await vi.waitFor(() => expect(diagnostics().length).toBe(1), { timeout: 10000 });
    addUserWord("Elowen");
    await vi.waitFor(() => expect(diagnostics().length).toBe(0), { timeout: 10000 });
  });

  it("does not check read-only documents", async () => {
    ctx.readOnly = true;
    mount("Teh terible tpyos.");
    await new Promise(r => setTimeout(r, 900));
    expect(diagnostics()).toEqual([]);
  });

  it("creates the project dictionary file through Add to project", async () => {
    mount("Brannoch rode north.");
    await vi.waitFor(() => expect(diagnostics().length).toBe(1), { timeout: 10000 });
    const add = diagnostics()[0].actions!.find(a => a.name === "Add to project")!;
    add.apply(view, 0, 8);
    await vi.waitFor(() => expect(writeTextFile).toHaveBeenCalledWith(
      "/books/Novel/.flaire/dictionary.txt", expect.stringContaining("Brannoch"),
    ));
    await vi.waitFor(() => expect(diagnostics().length).toBe(0), { timeout: 10000 });
  });
});
