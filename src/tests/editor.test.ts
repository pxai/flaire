import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@codemirror/lint", () => ({
  linter: () => [],
  lintKeymap: [],
  forceLinting: vi.fn(),
  openLintPanel: vi.fn(),
}));

vi.mock("../spellcheck/extension", () => ({
  spellcheckCompartment: { of: (ext: unknown) => ext, reconfigure: (ext: unknown) => ({ type: "reconfigure", value: ext }) },
  spellcheck: () => [],
  recheckSpelling: vi.fn(),
}));

vi.mock("../ai/extension", () => ({
  aiReview: () => [],
  setAiMarks: { of: (v: unknown) => ({ type: "aiMarks", value: v }) },
  setActiveAiMark: { of: (v: unknown) => ({ type: "aiActive", value: v }) },
  getAiMarkRange: () => null,
}));

vi.mock("../editor/live-preview", () => ({
  livePreviewCompartment: { of: (ext: unknown) => ext },
  livePreview: () => [],
  markdownStyle: [],
}));

vi.mock("../editor/markdown-format", () => ({ formatKeymap: [] }));

vi.mock("@codemirror/view", () => {
  class MockEditorView {
    state: unknown;
    dom: HTMLElement;
    constructor(config: { state: unknown; parent: HTMLElement }) {
      this.state = config.state;
      this.dom = document.createElement("div");
      this.dom.className = "cm-editor";
      config.parent.appendChild(this.dom);
    }
    destroy() {
      this.dom.remove();
    }
    static lineWrapping = [];
    static theme = () => [];
    static updateListener = { of: () => [] };
  }

  return {
    EditorView: MockEditorView,
    keymap: { of: () => [] },
    lineNumbers: () => [],
  };
});

vi.mock("@codemirror/state", () => ({
  EditorState: {
    create: (config: Record<string, unknown>) => {
      const content = (config.doc as string) || "";
      return {
        doc: {
          toString: () => content,
          length: content.length,
          lineAt: () => ({ number: 1, from: 0 }),
        },
        selection: { main: { head: 0 } },
      };
    },
  },
  Compartment: class {
    of(ext: unknown) { return ext; }
    reconfigure(ext: unknown) { return { type: "reconfigure", value: ext }; }
  },
}));

vi.mock("@codemirror/commands", () => ({
  defaultKeymap: [],
  history: () => [],
  historyKeymap: [],
}));

vi.mock("@codemirror/lang-markdown", () => ({
  markdown: () => [],
  markdownLanguage: {},
}));

vi.mock("@codemirror/language", () => ({
  syntaxHighlighting: () => [],
  defaultHighlightStyle: {},
}));

vi.mock("@codemirror/search", () => ({
  searchKeymap: [],
  highlightSelectionMatches: () => [],
}));

import { createEditor } from "../editor/editor";

describe("createEditor", () => {
  let parent: HTMLElement;

  beforeEach(() => {
    parent = document.createElement("div");
    document.body.appendChild(parent);
  });

  it("creates an editor instance in the parent element", () => {
    const view = createEditor({ parent });
    expect(view).toBeDefined();
    expect(parent.querySelector(".cm-editor")).not.toBeNull();
  });

  it("sets initial content", () => {
    createEditor({ parent, initialContent: "Hello" });
    expect(parent.querySelector(".cm-editor")).not.toBeNull();
  });

  it("accepts an onChange callback", () => {
    const onChange = vi.fn();
    createEditor({ parent, onChange });
    // Editor creates successfully with callback
    expect(parent.querySelector(".cm-editor")).not.toBeNull();
  });
});
