import { Compartment, type EditorState, type Extension, type Range } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { tags } from "@lezer/highlight";

/**
 * The page shows how the Markdown looks, not its marks: headings are large, bold is bold,
 * and `#`, `**`, `> ` and link addresses are hidden. Marks come back while the cursor is on
 * them, so they can be edited. Tools → Show Markdown Source turns this off.
 */

export const livePreviewCompartment = new Compartment();

class BulletWidget extends WidgetType {
  eq(): boolean { return true; }
  toDOM(): HTMLElement {
    const span = document.createElement("span");
    span.className = "cm-md-bullet";
    span.textContent = "•";
    return span;
  }
}

class SceneBreakWidget extends WidgetType {
  eq(): boolean { return true; }
  toDOM(): HTMLElement {
    const span = document.createElement("span");
    span.className = "cm-md-scene-break";
    span.setAttribute("aria-label", "* * *");
    span.textContent = "⁂";
    return span;
  }
}

const hide = Decoration.replace({});
const bullet = Decoration.replace({ widget: new BulletWidget() });
const sceneBreak = Decoration.replace({ widget: new SceneBreakWidget() });
const markClass: Record<string, string> = {
  StrongEmphasis: "cm-md-strong",
  Emphasis: "cm-md-em",
  Strikethrough: "cm-md-strike",
  InlineCode: "cm-md-code",
  Link: "cm-md-link",
};
const inlineMarks: Record<string, string> = {
  StrongEmphasis: "EmphasisMark",
  Emphasis: "EmphasisMark",
  Strikethrough: "StrikethroughMark",
  InlineCode: "CodeMark",
};

export function buildDecorations(state: EditorState, visible: readonly { from: number; to: number }[]): DecorationSet {
  const ranges = state.selection.ranges;
  const touches = (from: number, to: number) => ranges.some(r => r.from <= to && r.to >= from);
  const lineTouched = (pos: number) => {
    const line = state.doc.lineAt(pos);
    return touches(line.from, line.to);
  };
  const decorations: Range<Decoration>[] = [];
  const seen = new Set<string>();
  const add = (key: string, range: Range<Decoration>) => {
    if (seen.has(key)) return;
    seen.add(key);
    decorations.push(range);
  };
  /** Hide from…to, plus one following space when `space` (as after `#` or `>`). */
  const hideMark = (from: number, to: number, space = false) => {
    if (space && state.sliceDoc(to, to + 1) === " ") to++;
    if (to > from) add(`h${from}`, hide.range(from, to));
  };

  for (const { from, to } of visible) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (ref) => {
        const { name } = ref;
        const node = ref.node;

        const heading = /^(ATX|Setext)Heading(\d)$/.exec(name);
        if (heading) {
          const level = Math.min(Number(heading[2]), 3);
          const line = state.doc.lineAt(node.from);
          add(`lh${line.from}`, Decoration.line({ class: `cm-md-h cm-md-h${level}` }).range(line.from));
          if (heading[1] === "ATX" && !touches(line.from, line.to)) {
            for (const mark of node.getChildren("HeaderMark")) {
              // Opening `## ` and any closing `##`
              if (mark.from === node.from) hideMark(mark.from, mark.to, true);
              else hideMark(state.sliceDoc(mark.from - 1, mark.from) === " " ? mark.from - 1 : mark.from, mark.to);
            }
          }
          return;
        }

        if (name in markClass) {
          if (node.to > node.from) add(`m${name}${node.from}`, Decoration.mark({ class: markClass[name] }).range(node.from, node.to));
          if (touches(node.from, node.to)) return;
          if (name === "Link") {
            const marks = node.getChildren("LinkMark");
            // [text](address) or [text][ref]: show only the text
            if (marks.length >= 2) {
              hideMark(node.from, marks[0].to);
              hideMark(marks[1].from, node.to);
            }
            return false;
          }
          for (const mark of node.getChildren(inlineMarks[name])) hideMark(mark.from, mark.to);
          return;
        }

        switch (name) {
          case "Blockquote": {
            for (let pos = node.from; pos <= node.to;) {
              const line = state.doc.lineAt(pos);
              add(`lq${line.from}`, Decoration.line({ class: "cm-md-quote" }).range(line.from));
              pos = line.to + 1;
            }
            return;
          }
          case "QuoteMark":
            if (!lineTouched(node.from)) hideMark(node.from, node.to, true);
            return;
          case "ListMark": {
            const text = state.sliceDoc(node.from, node.to);
            if (/^[-*+]$/.test(text) && !lineTouched(node.from)) add(`b${node.from}`, bullet.range(node.from, node.to));
            return;
          }
          case "HorizontalRule": {
            const line = state.doc.lineAt(node.from);
            add(`lb${line.from}`, Decoration.line({ class: "cm-md-break-line" }).range(line.from));
            if (!lineTouched(node.from)) add(`r${node.from}`, sceneBreak.range(node.from, node.to));
            return;
          }
          case "FencedCode":
          case "CodeBlock": {
            for (let pos = node.from; pos <= node.to;) {
              const line = state.doc.lineAt(pos);
              add(`lc${line.from}`, Decoration.line({ class: "cm-md-codeblock" }).range(line.from));
              pos = line.to + 1;
            }
            return false;
          }
        }
      },
    });
  }
  return Decoration.set(decorations, true);
}

const livePreviewPlugin = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) {
    this.decorations = buildDecorations(view.state, view.visibleRanges);
  }
  update(update: ViewUpdate) {
    if (update.docChanged || update.viewportChanged || update.selectionSet
        || syntaxTree(update.state) !== syntaxTree(update.startState)) {
      this.decorations = buildDecorations(update.state, update.view.visibleRanges);
    }
  }
}, { decorations: v => v.decorations });

/**
 * How Markdown looks in both modes. In source view the marks stay visible, in a quieter colour.
 * (Replaces CodeMirror's default style, which underlines headings like links.)
 */
export const bookHighlightStyle = HighlightStyle.define([
  // Colours come from the theme (--md-*, see src/themes); unset, text keeps the page colour
  // Quote first: bold, links and code inside a quote keep their own colour (later rules win)
  { tag: tags.quote, fontStyle: "italic", color: "var(--md-quote, inherit)" },
  { tag: tags.heading, fontWeight: "700", color: "var(--md-heading, inherit)" },
  { tag: tags.strong, fontWeight: "700", color: "var(--md-strong, inherit)" },
  { tag: tags.emphasis, fontStyle: "italic", color: "var(--md-emphasis, inherit)" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.link, color: "var(--md-link, var(--accent-color))", textDecoration: "underline" },
  { tag: tags.url, color: "var(--md-link, var(--accent-color))" },
  { tag: tags.monospace, fontFamily: "'SF Mono', Menlo, Consolas, monospace", fontSize: "0.85em", color: "var(--md-code, inherit)" },
  { tag: [tags.processingInstruction, tags.contentSeparator], opacity: "0.45" },
  { tag: tags.meta, opacity: "0.6" },
]);

export const markdownStyle: Extension = syntaxHighlighting(bookHighlightStyle);

const livePreviewTheme = EditorView.theme({
  ".cm-line.cm-md-h": { lineHeight: "1.3", paddingTop: "0.5em", paddingBottom: "0.2em" },
  ".cm-line.cm-md-h1": { fontSize: "1.6em" },
  ".cm-line.cm-md-h2": { fontSize: "1.35em" },
  ".cm-line.cm-md-h3": { fontSize: "1.15em" },
  // The bar sits beside the text, inside the page margin (lines have 32px of padding)
  ".cm-line.cm-md-quote": {
    backgroundImage: "linear-gradient(color-mix(in srgb, var(--md-quote, var(--editor-fg)) 30%, transparent), color-mix(in srgb, var(--md-quote, var(--editor-fg)) 30%, transparent))",
    backgroundSize: "3px 100%",
    backgroundPosition: "32px 0",
    backgroundRepeat: "no-repeat",
    paddingLeft: "calc(32px + 0.9em)",
    fontStyle: "italic",
  },
  ".cm-md-bullet": { display: "inline-block", width: "1ch", textAlign: "center" },
  ".cm-line.cm-md-break-line": { textAlign: "center" },
  ".cm-md-scene-break": { fontSize: "1.4em", opacity: "0.6" },
  ".cm-md-code": { fontFamily: "'SF Mono', Menlo, Consolas, monospace", fontSize: "0.85em" },
  ".cm-line.cm-md-codeblock": {
    fontFamily: "'SF Mono', Menlo, Consolas, monospace",
    fontSize: "0.85em",
    backgroundColor: "color-mix(in srgb, var(--editor-fg) 5%, transparent)",
  },
});

export function livePreview(on: boolean): Extension {
  return on ? [livePreviewPlugin, livePreviewTheme, EditorView.editorAttributes.of({ class: "cm-md-live" })] : [];
}

/** Switch between the formatted view and the Markdown source. */
export function setLivePreview(view: EditorView, on: boolean): void {
  view.dispatch({ effects: livePreviewCompartment.reconfigure(livePreview(on)) });
}
