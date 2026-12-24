import { EditorView } from "codemirror";
import { lineNumbers } from "@codemirror/view";
import { undo, redo } from "@codemirror/commands";
import { openSearchPanel, closeSearchPanel } from "@codemirror/search";
import { Compartment, EditorState } from "@codemirror/state";
import { getSettings, setShowLineNumbers } from "../state/settings";

export const lineNumbersCompartment = new Compartment();
export const readOnlyCompartment = new Compartment();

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

export function getLineColumn(view: EditorView): { line: number; column: number } {
  const pos = view.state.selection.main.head;
  const line = view.state.doc.lineAt(pos);
  return { line: line.number, column: pos - line.from + 1 };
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

export function setReadOnly(view: EditorView, readOnly: boolean): void {
  view.dispatch({
    effects: readOnlyCompartment.reconfigure(
      readOnly ? EditorState.readOnly.of(true) : [],
    ),
  });
  const container = view.dom.closest(".editor-container");
  if (container) container.classList.toggle("read-only", readOnly);
}

/** Line-number gutter extension for the current (persisted) setting. */
export function lineNumbersExtension(visible: boolean = getSettings().showLineNumbers) {
  return visible ? lineNumbers() : [];
}

export function setLineNumbers(view: EditorView, visible: boolean): void {
  setShowLineNumbers(visible);
  view.dispatch({ effects: lineNumbersCompartment.reconfigure(lineNumbersExtension(visible)) });
}

export function toggleLineNumbers(view: EditorView): void {
  setLineNumbers(view, !getSettings().showLineNumbers);
  view.focus();
}
