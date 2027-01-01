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

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn(),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(() => Promise.resolve(() => {})),
}));

import { createApp } from "../components/app";
import { open } from "@tauri-apps/plugin-dialog";
import { readTextFile } from "@tauri-apps/plugin-fs";

describe("App — Open File", () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = document.createElement("div");
    root.id = "app";
    document.body.appendChild(root);
    vi.clearAllMocks();
  });

  afterEach(() => {
    root.remove();
  });

  it("renders menu bar", () => {
    createApp(root);
    const menu = root.querySelector(".menu-bar");
    expect(menu).not.toBeNull();
    expect(menu?.textContent).toContain("File");
  });

  it("renders editor on load", () => {
    createApp(root);
    expect(root.querySelector(".cm-editor")).not.toBeNull();
  });

  it("shows word count on load", () => {
    createApp(root);
    const wc = root.querySelector("#word-count");
    expect(wc?.textContent).toContain("Words");
  });

  it("loads file content when file is opened", async () => {
    vi.mocked(open).mockResolvedValue("/test/readme.md");
    vi.mocked(readTextFile).mockResolvedValue("# Hello Markdown\n\nContent here.");

    createApp(root);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "o", ctrlKey: true }));

    await vi.waitFor(() => {
      const wc = root.querySelector("#word-count");
      // The heading's # isn't a word
      expect(wc?.textContent).toContain("Characters: 27 · Words: 4 · Paragraphs: 2");
    });
  });

  it("shows error for unsupported file type", async () => {
    createApp(root);

    vi.mocked(open).mockResolvedValue("/test/image.png");

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "o", ctrlKey: true }));

    await vi.waitFor(() => {
      const wc = root.querySelector("#word-count");
      expect(wc?.textContent).toContain("Unsupported file type");
      expect(wc?.classList.contains("error")).toBe(true);
    });
  });

  it("shows error when file read fails", async () => {
    createApp(root);

    vi.mocked(open).mockResolvedValue("/test/missing.md");
    vi.mocked(readTextFile).mockRejectedValue(new Error("not found"));

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "o", ctrlKey: true }));

    await vi.waitFor(() => {
      const wc = root.querySelector("#word-count");
      expect(wc?.textContent).toContain("Could not read file");
      expect(wc?.classList.contains("error")).toBe(true);
    });
  });

  it("shows document title in tab after opening file", async () => {
    vi.mocked(open).mockResolvedValue("/test/chapter1.md");
    vi.mocked(readTextFile).mockResolvedValue("Chapter 1 content");

    createApp(root);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "o", ctrlKey: true }));

    await vi.waitFor(() => {
      const tabTitle = root.querySelector(".tab.active .tab-title");
      expect(tabTitle?.textContent).toBe("chapter1.md");
    });
  });

  it("does nothing when user cancels dialog", async () => {
    vi.mocked(open).mockResolvedValue(null);

    createApp(root);

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "o", ctrlKey: true }));

    await vi.waitFor(() => {
      const wc = root.querySelector("#word-count");
      expect(wc?.textContent).not.toContain("error");
    });
  });
});

describe("App — View menu appearance (US-014)", () => {
  let root: HTMLElement;
  const css = (name: string) => document.documentElement.style.getPropertyValue(name);
  const viewItem = (action: string, path?: string) =>
    root.querySelector(
      `[data-panel="view"] .menu-item[data-action="${action}"]${path !== undefined ? `[data-path="${path}"]` : ""}`,
    ) as HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    const { resetSettings } = await import("../state/settings");
    resetSettings();
    root = document.createElement("div");
    root.id = "app";
    document.body.appendChild(root);
  });

  afterEach(() => {
    root.remove();
  });

  it("starts in the light theme with the default font settings", () => {
    createApp(root);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(css("--editor-font-size")).toBe("24px");
    expect(css("--editor-font-family")).toContain("Libre Baskerville");
    expect(viewItem("toggle-dark-theme").textContent).not.toContain("✓");
  });

  it("toggles dark theme from the View menu and shows a checkmark", () => {
    createApp(root);
    viewItem("toggle-dark-theme").click();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(viewItem("toggle-dark-theme").textContent).toContain("✓");
    expect(JSON.parse(localStorage.getItem("flaire-settings")!).theme).toBe("dark");
  });

  it("View → Themes… opens the gallery; a card applies its theme", () => {
    createApp(root);
    viewItem("open-themes").click();
    document.querySelector<HTMLElement>('.theme-card[data-theme-id="sepia"]')!.click();
    expect(document.documentElement.getAttribute("data-theme-id")).toBe("sepia");
    document.querySelector<HTMLElement>('.themes-modal [data-action="done"]')!.click();
    expect(document.querySelector(".themes-modal")).toBeNull();
  });

  it("changes font size from the View menu", () => {
    createApp(root);
    viewItem("font-increase").click();
    expect(css("--editor-font-size")).toBe("26px");
    viewItem("font-decrease").click();
    viewItem("font-decrease").click();
    expect(css("--editor-font-size")).toBe("22px");
    viewItem("font-reset").click();
    expect(css("--editor-font-size")).toBe("24px");
  });

  it("changes font size with keyboard shortcuts", () => {
    createApp(root);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "=", metaKey: true }));
    expect(parseInt(css("--editor-font-size"), 10)).toBeGreaterThan(24);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "0", metaKey: true }));
    expect(css("--editor-font-size")).toBe("24px");
  });

  it("changes font family from the View menu", () => {
    createApp(root);
    viewItem("set-font-family", "georgia").click();
    expect(css("--editor-font-family")).toContain("Georgia");
    expect(viewItem("set-font-family", "georgia").textContent).toContain("✓");
    viewItem("set-font-family", "").click();
    expect(css("--editor-font-family")).toContain("Libre Baskerville");
  });

  it("changes background color from the View menu and persists it", () => {
    createApp(root);
    viewItem("set-background", "sepia").click();
    expect(css("--editor-bg")).toBe("#f4ecd8");
    expect(viewItem("set-background", "sepia").textContent).toContain("✓");
    expect(JSON.parse(localStorage.getItem("flaire-settings")!).editorBackground).toBe("#f4ecd8");
    viewItem("set-background", "").click();
    expect(css("--editor-bg").toLowerCase()).toBe("#fffff0");
  });

  it("opens a color picker for a custom background", () => {
    createApp(root);
    viewItem("pick-background").click();
    const picker = document.getElementById("custom-background-picker") as HTMLInputElement;
    expect(picker).not.toBeNull();
    picker.value = "#abcdef";
    picker.dispatchEvent(new Event("change"));
    expect(css("--editor-bg")).toBe("#abcdef");
    expect(document.getElementById("custom-background-picker")).toBeNull();
    expect(viewItem("pick-background").textContent).toContain("✓");
  });

  it("line numbers are hidden by default and toggle from the View menu", () => {
    createApp(root);
    expect(viewItem("toggle-line-numbers").textContent).not.toContain("✓");
    viewItem("toggle-line-numbers").click();
    expect(viewItem("toggle-line-numbers").textContent).toContain("✓");
    expect(JSON.parse(localStorage.getItem("flaire-settings")!).showLineNumbers).toBe(true);
    viewItem("toggle-line-numbers").click();
    expect(viewItem("toggle-line-numbers").textContent).not.toContain("✓");
  });

  it("sets the page width from the View menu", () => {
    createApp(root);
    expect(viewItem("set-page-width", "70").textContent).toContain("✓");
    viewItem("set-page-width", "90").click();
    expect(css("--page-width")).toBe("90%");
    expect(viewItem("set-page-width", "90").textContent).toContain("✓");
    viewItem("set-page-width", "100").click();
    expect(viewItem("set-page-width", "100").textContent).toContain("Full Width");
    expect(document.documentElement.hasAttribute("data-full-width")).toBe(true);
  });
});
