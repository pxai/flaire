import { StateEffect, StateField, type EditorState, type Range } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import type { AiSeverity } from "./feedback";

/** An AI review issue tied to a passage of the document. */
export interface AiMark {
  id: string;
  from: number;
  to: number;
  severity: AiSeverity;
}

/** Replace all AI underlines (an empty list clears them). */
export const setAiMarks = StateEffect.define<AiMark[]>();
/** Emphasise one underline, matching the bubble selected in the AI tools bar. */
export const setActiveAiMark = StateEffect.define<string | null>();

interface MarkSpec {
  id: string;
  severity: AiSeverity;
}

interface AiMarksState {
  decorations: DecorationSet;
  active: string | null;
}

function markDecoration(spec: MarkSpec, active: boolean): Decoration {
  return Decoration.mark({
    class: `cm-ai-issue cm-ai-${spec.severity}${active ? " cm-ai-active" : ""}`,
    attributes: { "data-ai-issue": spec.id },
    aiIssue: spec,
    inclusiveStart: false,
    inclusiveEnd: false,
  });
}

function build(marks: { from: number; to: number; spec: MarkSpec }[], active: string | null, docLength: number): DecorationSet {
  const ranges: Range<Decoration>[] = [];
  for (const m of marks) {
    const from = Math.max(0, Math.min(m.from, docLength));
    const to = Math.max(from, Math.min(m.to, docLength));
    if (to > from) ranges.push(markDecoration(m.spec, m.spec.id === active).range(from, to));
  }
  return Decoration.set(ranges, true);
}

function current(set: DecorationSet): { from: number; to: number; spec: MarkSpec }[] {
  const out: { from: number; to: number; spec: MarkSpec }[] = [];
  set.between(0, Number.MAX_SAFE_INTEGER, (from, to, deco) => {
    out.push({ from, to, spec: deco.spec.aiIssue as MarkSpec });
  });
  return out;
}

export const aiMarksField = StateField.define<AiMarksState>({
  create: () => ({ decorations: Decoration.none, active: null }),
  update(value, tr) {
    let { decorations, active } = value;
    decorations = decorations.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(setAiMarks)) {
        active = null;
        decorations = build(
          e.value.map(m => ({ from: m.from, to: m.to, spec: { id: m.id, severity: m.severity } })),
          null,
          tr.state.doc.length,
        );
      } else if (e.is(setActiveAiMark)) {
        active = e.value;
        decorations = build(current(decorations), active, tr.state.doc.length);
      }
    }
    return { decorations, active };
  },
  provide: f => EditorView.decorations.from(f, v => v.decorations),
});

/** Where an issue's passage is now, after any edits; null if it was deleted. */
export function getAiMarkRange(state: EditorState, id: string): { from: number; to: number } | null {
  const field = state.field(aiMarksField, false);
  if (!field) return null;
  let found: { from: number; to: number } | null = null;
  field.decorations.between(0, state.doc.length, (from, to, deco) => {
    if ((deco.spec.aiIssue as MarkSpec).id === id) {
      found = { from, to };
      return false;
    }
  });
  return found;
}

export function aiMarkCount(state: EditorState): number {
  return state.field(aiMarksField, false)?.decorations.size ?? 0;
}

const aiTheme = EditorView.baseTheme({
  ".cm-ai-issue": {
    textDecoration: "underline",
    textDecorationThickness: "2px",
    textUnderlineOffset: "4px",
    textDecorationSkipInk: "none",
    cursor: "pointer",
  },
  ".cm-ai-high": { textDecorationColor: "rgba(142, 68, 173, 0.95)" },
  ".cm-ai-medium": { textDecorationColor: "rgba(142, 68, 173, 0.6)" },
  ".cm-ai-low": { textDecorationColor: "rgba(142, 68, 173, 0.35)", textDecorationStyle: "dashed" },
  ".cm-ai-active": { backgroundColor: "rgba(142, 68, 173, 0.14)", borderRadius: "2px" },
});

/**
 * AI review underlines. `onClick` gets the issue id when the author clicks an underlined
 * passage (the innermost one when passages overlap).
 */
export function aiReview(onClick?: (id: string) => void) {
  return [
    aiMarksField,
    aiTheme,
    EditorView.domEventHandlers({
      click(event) {
        if (!onClick) return false;
        const target = event.target as HTMLElement | null;
        const el = target?.closest?.("[data-ai-issue]");
        const id = el?.getAttribute("data-ai-issue");
        if (!id) return false;
        onClick(id);
        return false; // keep normal cursor placement
      },
    }),
  ];
}
