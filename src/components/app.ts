import { createEditor, type EditorConfig } from "../editor/editor";
import { setEditorContent } from "../editor/editor-commands";
import { EditorView } from "codemirror";
import { openFileDialog, loadFile } from "../utils/file-commands";
import { getFilePath, setFilePath } from "../state/document";

let editorView: EditorView | null = null;
let wordCountEl: HTMLElement | null = null;
let docTitleEl: HTMLElement | null = null;

function updateWordCount(text: string): void {
  if (!wordCountEl) return;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  wordCountEl.textContent = `Words: ${words}`;
}

function showError(message: string): void {
  if (wordCountEl) {
    wordCountEl.textContent = message;
    wordCountEl.classList.add("error");
  }
}

function clearError(): void {
  if (wordCountEl) {
    wordCountEl.classList.remove("error");
  }
}

function updateDocumentTitle(): void {
  if (!docTitleEl) return;
  const path = getFilePath();
  docTitleEl.textContent = path ? path.split("/").pop() || path : "";
}

export function createApp(root: HTMLElement): void {
  root.innerHTML = `
    <div class="toolbar">
      <button id="btn-new">New</button>
      <button id="btn-open">Open</button>
      <button id="btn-save">Save</button>
      <span class="doc-title" id="doc-title"></span>
      <span class="word-count" id="word-count">Words: 0</span>
    </div>
    <div class="editor-container" id="editor-container"></div>
  `;

  const editorContainer = root.querySelector("#editor-container") as HTMLElement;
  wordCountEl = root.querySelector("#word-count") as HTMLElement;
  docTitleEl = root.querySelector("#doc-title") as HTMLElement;

  const config: EditorConfig = {
    parent: editorContainer,
    initialContent: "# Welcome to Flaire\n\nStart writing your book...\n",
    onChange: (text) => {
      clearError();
      updateWordCount(text);
    },
  };

  editorView = createEditor(config);
  updateWordCount(editorView.state.doc.toString());

  root.querySelector("#btn-open")?.addEventListener("click", handleOpen);
}

async function handleOpen(): Promise<void> {
  const path = await openFileDialog();
  if (!path) return;

  const result = await loadFile(path);
  if (!result.ok) {
    showError(result.error);
    return;
  }

  if (!editorView) return;

  setEditorContent(editorView, result.content);
  setFilePath(result.path);
  updateDocumentTitle();
  clearError();
}

export function getEditorView(): EditorView | null {
  return editorView;
}
