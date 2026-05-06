import { createEditor, type EditorConfig } from "../editor/editor";
import { EditorView } from "codemirror";

let editorView: EditorView | null = null;
let wordCountEl: HTMLElement | null = null;

function updateWordCount(text: string): void {
  if (!wordCountEl) return;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  wordCountEl.textContent = `Words: ${words}`;
}

export function createApp(root: HTMLElement): void {
  root.innerHTML = `
    <div class="toolbar">
      <button id="btn-new">New</button>
      <button id="btn-open">Open</button>
      <button id="btn-save">Save</button>
      <span class="word-count" id="word-count">Words: 0</span>
    </div>
    <div class="editor-container" id="editor-container"></div>
  `;

  const editorContainer = document.getElementById("editor-container")!;
  wordCountEl = document.getElementById("word-count");

  const config: EditorConfig = {
    parent: editorContainer,
    initialContent: "# Welcome to Flaire\n\nStart writing your book...\n",
    onChange: updateWordCount,
  };

  editorView = createEditor(config);
  updateWordCount(editorView.state.doc.toString());
}

export function getEditorView(): EditorView | null {
  return editorView;
}
