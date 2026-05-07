import { EditorView } from "codemirror";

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
