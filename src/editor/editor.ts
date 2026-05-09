import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { syntaxHighlighting, defaultHighlightStyle } from "@codemirror/language";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { lineNumbersCompartment, readOnlyCompartment } from "./editor-commands";

export interface EditorConfig {
  parent: HTMLElement;
  initialContent?: string;
  onChange?: (content: string) => void;
}

export function createEditor(config: EditorConfig): EditorView {
  const { parent, initialContent = "", onChange } = config;

  const updateListener = EditorView.updateListener.of((update) => {
    if (update.docChanged && onChange) {
      onChange(update.state.doc.toString());
    }
  });

  const state = EditorState.create({
    doc: initialContent,
    extensions: [
      lineNumbersCompartment.of(lineNumbers()),
      readOnlyCompartment.of([]),
      history(),
      markdown(),
      syntaxHighlighting(defaultHighlightStyle),
      highlightSelectionMatches(),
      keymap.of([
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
      ]),
      updateListener,
      EditorView.lineWrapping,
    ],
  });

  return new EditorView({
    state,
    parent,
  });
}
