import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { syntaxHighlighting, defaultHighlightStyle } from "@codemirror/language";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { lineNumbersCompartment, readOnlyCompartment } from "./editor-commands";

/**
 * Editor appearance driven by CSS variables that `applyTheme()` (state/settings) sets
 * on <html>, so theme/font/background changes apply without reconfiguring the view.
 */
export const appearanceTheme = EditorView.theme({
  "&": {
    backgroundColor: "var(--editor-bg)",
    color: "var(--editor-fg)",
    fontSize: "var(--editor-font-size)",
  },
  ".cm-scroller": {
    fontFamily: "var(--editor-font-family)",
    lineHeight: "1.6",
  },
  ".cm-content": {
    caretColor: "var(--editor-cursor)",
    padding: "24px 0",
  },
  ".cm-line": { padding: "0 32px" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--editor-cursor)" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
    backgroundColor: "var(--editor-selection)",
  },
  ".cm-gutters": {
    backgroundColor: "var(--gutter-bg)",
    color: "var(--gutter-fg)",
    border: "none",
  },
  ".cm-activeLineGutter": { backgroundColor: "transparent" },
});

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
      appearanceTheme,
      EditorView.lineWrapping,
    ],
  });

  return new EditorView({
    state,
    parent,
  });
}
