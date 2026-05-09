import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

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
import { getTabs, closeTab, createTab } from "../state/tabs";

describe("App — Open File", () => {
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
    createTab(null, "");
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
      expect(wc?.textContent).toContain("Words: 5");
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
