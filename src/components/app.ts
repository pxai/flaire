import { createEditor, type EditorConfig } from "../editor/editor";
import { setEditorContent, getEditorContent } from "../editor/editor-commands";
import { EditorView } from "codemirror";
import { openFileDialog, loadFile, saveFileDialog, writeFile } from "../utils/file-commands";
import { getFilePath, setFilePath, isDirty, markClean, markDirty } from "../state/document";

let editorView: EditorView | null = null;
let wordCountEl: HTMLElement | null = null;
let docTitleEl: HTMLElement | null = null;

function updateWordCount(text: string): void {
  if (!wordCountEl) return;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  wordCountEl.textContent = `Words: ${words}`;
}

function showStatus(message: string, isError: boolean = false): void {
  if (!wordCountEl) return;
  wordCountEl.textContent = message;
  if (isError) {
    wordCountEl.classList.add("error");
  } else {
    wordCountEl.classList.remove("error");
  }
}

function clearStatus(): void {
  if (!wordCountEl) return;
  wordCountEl.classList.remove("error");
}

function updateDocumentTitle(): void {
  if (!docTitleEl) return;
  const path = getFilePath();
  const name = path ? path.split("/").pop() || path : "";
  const marker = isDirty() ? " *" : "";
  docTitleEl.textContent = name + marker;
}

export function createApp(root: HTMLElement): void {
  root.innerHTML = `
    <div class="toolbar">
      <button id="btn-new">New</button>
      <button id="btn-open">Open</button>
      <button id="btn-save">Save</button>
      <button id="btn-save-as">Save As</button>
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
    onChange: () => {
      clearStatus();
      markDirty();
      if (editorView) updateWordCount(getEditorContent(editorView));
      updateDocumentTitle();
    },
  };

  editorView = createEditor(config);
  updateWordCount(getEditorContent(editorView));

  root.querySelector("#btn-open")?.addEventListener("click", handleOpen);
  root.querySelector("#btn-save")?.addEventListener("click", handleSave);
  root.querySelector("#btn-save-as")?.addEventListener("click", handleSaveAs);

  document.addEventListener("keydown", handleKeyboard);
}

function getCurrentPath(): string | null {
  return getFilePath();
}

async function handleOpen(): Promise<void> {
  const path = await openFileDialog();
  if (!path) return;

  const result = await loadFile(path);
  if (!result.ok) {
    showStatus(result.error, true);
    return;
  }

  if (!editorView) return;

  setEditorContent(editorView, result.content);
  setFilePath(result.path);
  updateDocumentTitle();
  updateWordCount(getEditorContent(editorView));
  clearStatus();
}

async function handleSave(): Promise<void> {
  if (!editorView) return;

  const path = getCurrentPath();
  if (!path) {
    await handleSaveAs();
    return;
  }

  const content = getEditorContent(editorView);
  const result = await writeFile(path, content);

  if (!result.ok) {
    showStatus(result.error, true);
    return;
  }

  markClean();
  updateDocumentTitle();
  showStatus("Saved");
}

async function handleSaveAs(): Promise<void> {
  if (!editorView) return;

  const path = await saveFileDialog();
  if (!path) return;

  const content = getEditorContent(editorView);
  const result = await writeFile(path, content);

  if (!result.ok) {
    showStatus(result.error, true);
    return;
  }

  setFilePath(result.path);
  markClean();
  updateDocumentTitle();
  showStatus("Saved");
}

function handleKeyboard(e: KeyboardEvent): void {
  const mod = e.metaKey || e.ctrlKey;

  if (mod && e.key === "s") {
    e.preventDefault();
    if (e.shiftKey) {
      handleSaveAs();
    } else {
      handleSave();
    }
  }
}

export function getEditorView(): EditorView | null {
  return editorView;
}
