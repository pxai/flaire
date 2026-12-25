import { t } from "../i18n";
import { linter, type Diagnostic, type Action } from "@codemirror/lint";
import { EditorView } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import { defaultFetch } from "../ai/client";
import {
  getUserWords,
  addUserWord,
  findProjectRoot,
  getProjectWords,
  addProjectWord,
} from "../spellcheck/dictionaries";
import { BUILTIN_WORDS, recheckEffect, dictionaryWatcher } from "../spellcheck/extension";
import { checkDocument, LtCache, type LtIssue } from "./checker";
import { resolveLtEndpoint, type LtConfig } from "./client";
import { setLtState, isLtIgnored } from "./store";

export interface LanguageToolContext {
  filePath: string | null;
  readOnly: boolean;
  config: LtConfig;
}

/** Shared by all tabs: paragraphs already checked are not sent again. */
const cache = new LtCache();

export function clearLanguageToolCache(): void {
  cache.clear();
}

/** Drop problems the author has accepted: dictionary words and ignored rules. */
export function filterIssues(issues: LtIssue[], words: string[]): LtIssue[] {
  const known = new Set(words.map(w => w.toLowerCase()));
  return issues.filter(i => {
    if (isLtIgnored(i)) return false;
    if (i.kind === "spelling" && known.has(i.actual.toLowerCase().replace(/[’']s$/, ""))) return false;
    return true;
  });
}

export function toLtDiagnostics(issues: LtIssue[], projectRoot: string | null): Diagnostic[] {
  return issues.map(issue => {
    const actions: Action[] = issue.replacements.slice(0, 4).map(value => ({
      name: value.trim() || value,
      apply: (view, from, to) => view.dispatch({ changes: { from, to, insert: value } }),
    }));
    if (issue.kind === "spelling") {
      if (projectRoot) actions.push({ name: t("spell.addToProject"), apply: () => void addProjectWord(projectRoot, issue.actual) });
      actions.push({ name: t("spell.addToDictionary"), apply: () => addUserWord(issue.actual) });
    }
    return {
      from: issue.from,
      to: issue.to,
      severity: issue.kind === "spelling" ? "error" : issue.kind === "grammar" ? "warning" : "info",
      source: `LanguageTool${issue.category ? ` · ${issue.category}` : ""}`,
      message: issue.message,
      markClass: `cm-lt-${issue.kind}`,
      actions,
    } satisfies Diagnostic;
  });
}

const ltTheme = EditorView.baseTheme({
  ".cm-lintRange.cm-lt-spelling, .cm-lintRange.cm-lt-grammar, .cm-lintRange.cm-lt-style": {
    backgroundImage: "none",
    textDecorationSkipInk: "none",
    textUnderlineOffset: "4px",
    textDecorationThickness: "1.5px",
  },
  ".cm-lintRange.cm-lt-spelling": { textDecoration: "underline wavy #d9534f" },
  ".cm-lintRange.cm-lt-grammar": { textDecoration: "underline wavy #d99a1e" },
  ".cm-lintRange.cm-lt-style": { textDecoration: "underline dotted #3d8fd1" },
  ".cm-tooltip-lint": { fontFamily: "system-ui, -apple-system, sans-serif", fontSize: "13px" },
});

/**
 * Check the document with LanguageTool while the author writes. Results go to the editor
 * (underlines, quick fixes, Problems list) and to the LanguageTool panel via the store.
 */
export function languageTool(getContext: () => LanguageToolContext): Extension {
  let controller: AbortController | null = null;

  const source = async (view: EditorView): Promise<Diagnostic[]> => {
    const ctx = getContext();
    const service = resolveLtEndpoint(ctx.config).label;
    if (ctx.readOnly) {
      setLtState({ status: "idle", service, issues: [], error: null });
      return [];
    }
    const text = view.state.doc.toString();
    controller?.abort();
    controller = new AbortController();
    setLtState({ status: "checking", service, error: null });

    const [result, root] = await Promise.all([
      checkDocument(text, ctx.config, { fetch: defaultFetch(), cache, signal: controller.signal }),
      ctx.filePath ? findProjectRoot(ctx.filePath) : Promise.resolve(null),
    ]);
    if (!result.ok && result.cancelled) return [];
    const words = [...BUILTIN_WORDS, ...getUserWords(), ...(root ? await getProjectWords(root) : [])];
    const issues = filterIssues(result.issues, words);
    // Stale: the text changed while we waited; the linter runs again for the new text.
    if (view.state.doc.toString() !== text) return toLtDiagnostics(issues, root);
    setLtState({
      status: result.ok ? "ready" : "error",
      service,
      issues,
      error: result.ok ? null : result.error,
    });
    return toLtDiagnostics(issues, root);
  };

  return [
    linter(source, {
      delay: 1200,
      needsRefresh: update => update.transactions.some(tr => tr.effects.some(e => e.is(recheckEffect))),
    }),
    ltTheme,
    dictionaryWatcher,
  ];
}
