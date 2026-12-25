import { t } from "../i18n";
import { linter, forceLinting, type Diagnostic, type Action } from "@codemirror/lint";
import { hunspellFor, prepareSpeller, usesHunspell } from "./hunspell";
import { Compartment, StateEffect, type Extension } from "@codemirror/state";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { checkText, type Issue } from "./checker";
import { loadDictionary, type SpellLanguage } from "./dictionary";
import {
  getUserWords,
  addUserWord,
  findProjectRoot,
  getProjectWords,
  addProjectWord,
  onDictionaryChange,
} from "./dictionaries";

export interface SpellcheckContext {
  /** Path of the file in the editor (null for an unsaved document) */
  filePath: string | null;
  /** Read-only documents (AI prompt files) are not checked */
  readOnly: boolean;
  language: SpellLanguage;
}

export const spellcheckCompartment = new Compartment();

/** Words the app itself uses that general dictionaries lack. */
export const BUILTIN_WORDS = ["Flaire", "Markdown"];

/** Dispatched to re-check without a document change (dictionary or language changed). */
export const recheckEffect = StateEffect.define<null>();

export function recheckSpelling(view: EditorView): void {
  view.dispatch({ effects: recheckEffect.of(null) });
  // Run now instead of after the usual typing delay
  forceLinting(view);
}

/** Turn checker issues into CodeMirror diagnostics with quick-fix actions. */
export function toDiagnostics(issues: Issue[], projectRoot: string | null): Diagnostic[] {
  return issues.map((issue) => {
    const actions: Action[] = issue.replacements.slice(0, 4).map((replacement) => ({
      name: replacement.trim() || replacement,
      apply: (view, from, to) => {
        view.dispatch({ changes: { from, to, insert: replacement } });
      },
    }));

    if (issue.kind === "spelling") {
      if (projectRoot) {
        actions.push({
          name: t("spell.addToProject"),
          apply: () => { void addProjectWord(projectRoot, issue.actual); },
        });
      }
      actions.push({
        name: t("spell.addToDictionary"),
        apply: () => addUserWord(issue.actual),
      });
    }

    return {
      from: issue.from,
      to: issue.to,
      severity: issue.kind === "spelling" ? "error" : "warning",
      source: issue.kind === "spelling" ? t("spell.spelling") : t("review.grammar"),
      message: issue.message,
      markClass: `cm-spell-${issue.kind}`,
      actions,
    } satisfies Diagnostic;
  });
}

const spellTheme = EditorView.baseTheme({
  ".cm-lintRange-error.cm-spell-spelling": {
    backgroundImage: "none",
    textDecoration: "underline wavy #d9534f",
    textDecorationSkipInk: "none",
    textUnderlineOffset: "4px",
    textDecorationThickness: "1.5px",
  },
  ".cm-lintRange-warning.cm-spell-grammar": {
    backgroundImage: "none",
    textDecoration: "underline wavy #d99a1e",
    textDecorationSkipInk: "none",
    textUnderlineOffset: "4px",
    textDecorationThickness: "1.5px",
  },
  ".cm-tooltip-lint": { fontFamily: "system-ui, -apple-system, sans-serif", fontSize: "13px" },
});

/**
 * Spelling and grammar checking. `getContext` is read on every check, so switching tabs or
 * languages needs no reconfiguration; the checker loads its dictionary on first use.
 */
export function spellcheck(getContext: () => SpellcheckContext): Extension {
  const source = async (view: EditorView): Promise<Diagnostic[]> => {
    const ctx = getContext();
    if (ctx.readOnly) return [];
    const text = view.state.doc.toString();
    const root = ctx.filePath ? await findProjectRoot(ctx.filePath) : null;
    const ignore = [...BUILTIN_WORDS, ...getUserWords(), ...(root ? await getProjectWords(root) : [])];

    if (usesHunspell(ctx.language)) {
      let prepared;
      try {
        prepared = await prepareSpeller(hunspellFor(ctx.language), text, { ignore, language: ctx.language });
      } catch (e) {
        console.error("Spell checking is unavailable:", e);
        return [];
      }
      if (view.state.doc.toString() !== text) return [];
      // Fetch the rest of the suggestions with another check soon
      if (prepared.pending) setTimeout(() => { if (view.state.doc.toString() === text) forceLinting(view); }, 50);
      return toDiagnostics(checkText(text, prepared.speller, { ignore, language: ctx.language }), root);
    }

    const speller = await loadDictionary(ctx.language);
    // The document changed while the dictionary loaded: the linter runs again for the new text.
    if (view.state.doc.toString() !== text) return [];
    return toDiagnostics(checkText(text, speller, { ignore, language: ctx.language }), root);
  };

  return [
    linter(source, {
      delay: 500,
      needsRefresh: (update) => update.transactions.some((tr) => tr.effects.some((e) => e.is(recheckEffect))),
    }),
    spellTheme,
    dictionaryWatcher,
  ];
}

/** Re-check when a word is added to a dictionary (unsubscribes when the check is turned off). */
export const dictionaryWatcher = ViewPlugin.define((view) => {
  const off = onDictionaryChange(() => recheckSpelling(view));
  return { destroy: off };
});
