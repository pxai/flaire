import { Compartment, EditorState, type Extension } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { t, type MessageKey } from ".";

/** CodeMirror's own words (search panel, problems list), in the interface language. */
const CM_PHRASES = [
  "Find", "Replace", "next", "previous", "all", "match case", "regexp", "by word", "replace", "replace all", "close",
  "current match", "replaced $ matches", "replaced match on line $", "on line", "Go to line", "go", "Diagnostics", "No diagnostics",
];

export const phrasesCompartment = new Compartment();

export function editorPhrases(): Extension {
  const phrases = Object.fromEntries(CM_PHRASES.map(p => [p, t(`cm.${p}` as MessageKey)]));
  return EditorState.phrases ? EditorState.phrases.of(phrases) : []; // (absent in some test mocks)
}

/** Use after the interface language changed. */
export function refreshEditorPhrases(view: EditorView): void {
  view.dispatch({ effects: phrasesCompartment.reconfigure(editorPhrases()) });
}
