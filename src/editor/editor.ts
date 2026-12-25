import { phrasesCompartment, editorPhrases } from "../i18n/phrases";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { livePreviewCompartment, livePreview, markdownStyle } from "./live-preview";
import { formatKeymap } from "./markdown-format";
import { getSettings } from "../state/settings";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { lintKeymap } from "@codemirror/lint";
import { lineNumbersCompartment, lineNumbersExtension, readOnlyCompartment } from "./editor-commands";
import { spellcheckCompartment, spellcheck, type SpellcheckContext } from "../spellcheck/extension";
import { aiReview } from "../ai/extension";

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
  "&.cm-focused": { outline: "none" },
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
  /** Enable spelling/grammar checking with this context provider */
  spellcheck?: { enabled: boolean; context: () => SpellcheckContext };
  /** Spelling/grammar checker to start with; overrides `spellcheck` */
  checker?: Extension;
  /** Called with the issue id when an AI-review underline is clicked */
  onAiIssueClick?: (id: string) => void;
  /** More extensions, such as the activity tracker */
  extensions?: Extension[];
}

export function createEditor(config: EditorConfig): EditorView {
  const { parent, initialContent = "", onChange, spellcheck: spell, onAiIssueClick, checker } = config;

  const updateListener = EditorView.updateListener.of((update) => {
    if (update.docChanged && onChange) {
      onChange(update.state.doc.toString());
    }
  });

  const state = EditorState.create({
    doc: initialContent,
    extensions: [
      lineNumbersCompartment.of(lineNumbersExtension()),
      readOnlyCompartment.of([]),
      spellcheckCompartment.of(checker ?? (spell?.enabled ? spellcheck(spell.context) : [])),
      aiReview(onAiIssueClick),
      history(),
      // GitHub-flavoured: adds ~~strikethrough~~ and task lists
      markdown({ base: markdownLanguage }),
      markdownStyle,
      livePreviewCompartment.of(livePreview(!getSettings().markdownSource)),
      formatKeymap,
      highlightSelectionMatches(),
      keymap.of([
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
        ...lintKeymap, // ⇧⌘M problems list, F8 next problem
      ]),
      updateListener,
      appearanceTheme,
      EditorView.lineWrapping,
      phrasesCompartment.of(editorPhrases()),
      config.extensions ?? [],
    ],
  });

  const view = new EditorView({
    state,
    parent,
  });
  focusOnPageClick(view);
  return view;
}

/**
 * The page can be taller than the text. A click on that empty part of the page lands on the
 * editor/scroller element rather than the content; focus and place the cursor there.
 */
export function focusOnPageClick(view: EditorView): void {
  view.dom.addEventListener("mousedown", (e: MouseEvent) => {
    if (e.target !== view.dom && e.target !== view.scrollDOM) return;
    e.preventDefault();
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY }) ?? view.state.doc.length;
    view.focus();
    view.dispatch({ selection: { anchor: pos } });
  });
}
