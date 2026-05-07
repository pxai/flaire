import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@codemirror/view", () => {
  function makeState(content: string) {
    return { doc: { toString: () => content, length: content.length } };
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
  return { EditorView: MockEditorView, keymap: { of: () => [] }, lineNumbers: () => [] };
});

vi.mock("@codemirror/state", () => ({
  EditorState: {
    create: (config: Record<string, unknown>) => ({
      doc: config.doc || "",
      toString: () => config.doc || "",
    }),
  },
}));

vi.mock("@codemirror/commands", () => ({ defaultKeymap: [], history: () => [], historyKeymap: [] }));
vi.mock("@codemirror/lang-markdown", () => ({ markdown: () => [] }));
vi.mock("@codemirror/language", () => ({ syntaxHighlighting: () => [], defaultHighlightStyle: {} }));
vi.mock("@codemirror/search", () => ({ searchKeymap: [], highlightSelectionMatches: () => [] }));

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
vi.mock("@tauri-apps/plugin-fs", () => ({ readTextFile: vi.fn(), writeTextFile: vi.fn() }));

import { createApp } from "../components/app";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { isDirty, setFilePath, markClean } from "../state/document";

describe("App — Save File", () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = document.createElement("div");
    root.id = "app";
    document.body.appendChild(root);
    vi.clearAllMocks();
    setFilePath(null);
    markClean();
  });

  afterEach(() => {
    root.remove();
  });

  it("renders Save and Save As buttons", () => {
    createApp(root);
    expect(root.querySelector("#btn-save")?.textContent).toBe("Save");
    expect(root.querySelector("#btn-save-as")?.textContent).toBe("Save As");
  });

  it("shows Save As dialog when saving without a file path", async () => {
    vi.mocked(save).mockResolvedValue("/new/document.md");
    vi.mocked(writeTextFile).mockResolvedValue(undefined);

    createApp(root);

    const saveBtn = root.querySelector("#btn-save") as HTMLElement;
    saveBtn.click();

    await vi.waitFor(() => {
      expect(save).toHaveBeenCalled();
    });
  });

  it("saves directly to existing file path", async () => {
    vi.mocked(writeTextFile).mockResolvedValue(undefined);

    createApp(root);
    setFilePath("/existing/doc.md");

    const saveBtn = root.querySelector("#btn-save") as HTMLElement;
    saveBtn.click();

    await vi.waitFor(() => {
      expect(writeTextFile).toHaveBeenCalledWith("/existing/doc.md", expect.any(String));
    });
  });

  it("shows 'Saved' status after successful save", async () => {
    vi.mocked(writeTextFile).mockResolvedValue(undefined);

    createApp(root);
    setFilePath("/test/doc.md");

    const saveBtn = root.querySelector("#btn-save") as HTMLElement;
    saveBtn.click();

    await vi.waitFor(() => {
      const wc = root.querySelector("#word-count");
      expect(wc?.textContent).toBe("Saved");
      expect(wc?.classList.contains("error")).toBe(false);
    });
  });

  it("shows error when write fails", async () => {
    vi.mocked(writeTextFile).mockRejectedValue(new Error("permission denied"));

    createApp(root);
    setFilePath("/test/doc.md");

    const saveBtn = root.querySelector("#btn-save") as HTMLElement;
    saveBtn.click();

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
    setFilePath("/existing/doc.md");

    const saveAsBtn = root.querySelector("#btn-save-as") as HTMLElement;
    saveAsBtn.click();

    await vi.waitFor(() => {
      expect(save).toHaveBeenCalled();
    });
  });

  it("marks document clean after save", async () => {
    vi.mocked(writeTextFile).mockResolvedValue(undefined);

    createApp(root);
    setFilePath("/test/doc.md");

    const saveBtn = root.querySelector("#btn-save") as HTMLElement;
    saveBtn.click();

    await vi.waitFor(() => {
      expect(isDirty()).toBe(false);
    });
  });

  it("does nothing when Save As dialog is canceled", async () => {
    vi.mocked(save).mockResolvedValue(null);

    createApp(root);

    const saveAsBtn = root.querySelector("#btn-save-as") as HTMLElement;
    saveAsBtn.click();

    await vi.waitFor(() => {
      expect(writeTextFile).not.toHaveBeenCalled();
    });
  });
});
