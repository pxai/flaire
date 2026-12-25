import { EditorView } from "@codemirror/view";
import type { Extension, Transaction } from "@codemirror/state";
import { countWords } from "../utils/wordcount";

export interface Added {
  lines: number;
  words: number;
}

/**
 * What one transaction added: new line breaks, and the growth in words of the lines it touched
 * (so typing a word letter by letter counts it once, and replacing text counts only the gain).
 */
export function addedBy(tr: Transaction): Added {
  let lines = 0;
  let words = 0;
  const before = tr.startState.doc;
  const after = tr.newDoc;
  tr.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    lines += inserted.lines - 1;
    const oldText = before.sliceString(before.lineAt(fromA).from, before.lineAt(toA).to);
    const newText = after.sliceString(after.lineAt(fromB).from, after.lineAt(toB).to);
    words += countWords(newText) - countWords(oldText);
  });
  return { lines, words: Math.max(0, words) };
}

/** Reports the writer's own edits (typing, pasting, deleting), not loading a file or undo. */
export function activityTracker(report: (added: Added) => void): Extension {
  return EditorView.updateListener.of(update => {
    if (!update.docChanged) return;
    const total: Added = { lines: 0, words: 0 };
    let typed = false;
    for (const tr of update.transactions ?? []) {
      if (tr.isUserEvent("input")) {
        typed = true;
        const a = addedBy(tr);
        total.lines += a.lines;
        total.words += a.words;
      } else if (tr.isUserEvent("delete") || tr.isUserEvent("move")) {
        typed = true;
      }
    }
    if (typed) report(total);
  });
}
