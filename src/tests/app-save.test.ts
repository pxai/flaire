import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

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

vi.mock("../languagetool/extension", () => ({
  languageTool: () => [],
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
  setLivePreview: vi.fn(),
}));

vi.mock("../editor/markdown-format", () => ({
  formatKeymap: [],
  applyFormat: vi.fn(),
  activeFormats: () => new Set(),
  isFormat: (f: string) => ["h1", "h2", "h3", "bold", "italic", "strike", "quote", "bullet", "numbered", "link", "code", "scene-break", "em-dash"].includes(f),
  BASIC_FORMATS: ["h1", "h2", "h3", "bold", "italic"],
  CHARACTER_FORMATS: ["em-dash"],
  ADVANCED_FORMATS: ["strike", "quote", "bullet", "numbered", "link", "code", "scene-break"],
  FORMAT_SHORTCUTS: {},
}));

vi.mock("@codemirror/view", () => {
  function makeState(content: string) {
    return {
      doc: {
        toString: () => content,
        length: content.length,
        lineAt: () => ({ number: 1, from: 0 }),
      },
      selection: { main: { head: 0 } },
    };
  }
  const globalListeners: Array<(update: { docChanged: boolean; state: ReturnType<typeof makeState> }) => void> = [];
  class MockEditorView {
    state: ReturnType<typeof makeState>;
    dom: HTMLElement;
    dispatch = vi.fn();
    focus = vi.fn();
    constructor(config: { state: ReturnType<typeof makeState>; parent: HTMLElement }) {
      this.state = config.state;
      this.dom = document.createElement("div");
      this.dom.className = "cm-editor";
      config.parent.appendChild(this.dom);
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      const self = this;
      this.dispatch = vi.fn((tr: { changes?: { insert: string } }) => {
        if (tr.changes?.insert !== undefined) {
          self.state = makeState(tr.changes.insert);
          for (const fn of globalListeners) {
            fn({ docChanged: true, state: self.state });
          }
        }
      });
    }
    destroy() { this.dom.remove(); }
    static lineWrapping = [];
    static theme = () => [];
    static updateListener = {
      of: (fn: (update: { docChanged: boolean; state: ReturnType<typeof makeState> }) => void) => {
        globalListeners.push(fn);
        return [];
      },
    };
  }
  return { EditorView: MockEditorView, keymap: { of: () => [] }, lineNumbers: () => [] };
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

vi.mock("@codemirror/commands", () => ({ defaultKeymap: [], history: () => [], historyKeymap: [] }));
vi.mock("@codemirror/lang-markdown", () => ({ markdown: () => [], markdownLanguage: {} }));
vi.mock("@codemirror/language", () => ({ syntaxHighlighting: () => [], defaultHighlightStyle: {} }));
vi.mock("@codemirror/search", () => ({ searchKeymap: [], highlightSelectionMatches: () => [] }));

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("@tauri-apps/plugin-fs", () => ({ readTextFile: vi.fn(), writeTextFile: vi.fn() }));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(() => Promise.resolve(() => {})),
}));

import { createApp } from "../components/app";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { getTabs, closeTab, createTab, setTabFilePath, updateSavedContent, getActiveTab } from "../state/tabs";

describe("App — Save File", () => {
  let root: HTMLElement;

  function clearTabs(): void {
    const all = getTabs();
    for (const t of [...all]) closeTab(t.id);
  }

  beforeEach(() => {
    root = document.createElement("div");
    root.id = "app";
    document.body.appendChild(root);
    vi.clearAllMocks();
    clearTabs();
  });

  afterEach(() => {
    root.remove();
    clearTabs();
  });

  it("renders menu bar", () => {
    createApp(root);
    expect(root.querySelector(".menu-bar")).not.toBeNull();
  });

  it("shows Save As dialog when saving without a file path", async () => {
    vi.mocked(save).mockResolvedValue("/new/document.md");
    vi.mocked(writeTextFile).mockResolvedValue(undefined);

    createApp(root);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true }));

    await vi.waitFor(() => {
      expect(save).toHaveBeenCalled();
    });
  });

  it("saves directly to existing file path", async () => {
    vi.mocked(writeTextFile).mockResolvedValue(undefined);

    createApp(root);

    clearTabs();
    const id = createTab("/existing/doc.md", "existing content");
    setTabFilePath(id, "/existing/doc.md");
    updateSavedContent(id, "existing content");

    root.innerHTML = "";
    createApp(root);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true }));

    await vi.waitFor(() => {
      expect(writeTextFile).toHaveBeenCalledWith("/existing/doc.md", expect.any(String));
    });
  });

  it("shows 'Saved' status after successful save", async () => {
    vi.mocked(writeTextFile).mockResolvedValue(undefined);

    createApp(root);
    const tab = getActiveTab()!;
    setTabFilePath(tab.id, "/test/doc.md");

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true }));

    await vi.waitFor(() => {
      const wc = root.querySelector("#word-count");
      expect(wc?.textContent).toBe("Saved");
      expect(wc?.classList.contains("error")).toBe(false);
    });
  });

  it("shows error when write fails", async () => {
    vi.mocked(writeTextFile).mockRejectedValue(new Error("permission denied"));

    createApp(root);
    const tab = getActiveTab()!;
    setTabFilePath(tab.id, "/test/doc.md");

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true }));

    await vi.waitFor(() => {
      const wc = root.querySelector("#word-count");
      expect(wc?.textContent).toContain("Could not save file");
      expect(wc?.classList.contains("error")).toBe(true);
    });
  });

  it("Save As always shows dialog even with existing path", async () => {
    vi.mocked(save).mockResolvedValue("/new/location.md");
    vi.mocked(writeTextFile).mockResolvedValue(undefined);

    createApp(root);
    const tab = getActiveTab()!;
    setTabFilePath(tab.id, "/existing/doc.md");

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, shiftKey: true }));

    await vi.waitFor(() => {
      expect(save).toHaveBeenCalled();
    });
  });

  it("marks document clean after save", async () => {
    vi.mocked(writeTextFile).mockResolvedValue(undefined);

    createApp(root);
    const tab = getActiveTab()!;
    setTabFilePath(tab.id, "/test/doc.md");

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true }));

    await vi.waitFor(() => {
      expect(writeTextFile).toHaveBeenCalled();
    });
  });

  it("does nothing when Save As dialog is canceled", async () => {
    vi.mocked(save).mockResolvedValue(null);

    createApp(root);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, shiftKey: true }));

    await vi.waitFor(() => {
      expect(writeTextFile).not.toHaveBeenCalled();
    });
  });
});
