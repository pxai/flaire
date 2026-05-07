import { EditorView } from "codemirror";
import { undo, redo } from "@codemirror/commands";
import { openSearchPanel, closeSearchPanel } from "@codemirror/search";

export function setEditorContent(view: EditorView, content: string): void {
  view.dispatch({
    changes: {
      from: 0,
      to: view.state.doc.length,
      insert: content,
    },
  });
}

export function getEditorContent(view: EditorView): string {
  return view.state.doc.toString();
}

export function undoChange(view: EditorView): void {
  undo(view);
}

export function redoChange(view: EditorView): void {
  redo(view);
}

export function cutSelection(view: EditorView): void {
  view.focus();
  document.execCommand("cut");
}

export function copySelection(view: EditorView): void {
  view.focus();
  document.execCommand("copy");
}

export function pasteClipboard(view: EditorView): void {
  view.focus();
  document.execCommand("paste");
}

export function openFind(view: EditorView): void {
  openSearchPanel(view);
}

export function closeFind(view: EditorView): void {
  closeSearchPanel(view);
}
