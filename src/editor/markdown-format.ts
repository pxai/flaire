import { EditorSelection, Prec, type EditorState, type SelectionRange, type StateCommand, type ChangeSpec } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import type { SyntaxNode } from "@lezer/common";

/**
 * Formatting for the format bar, Tools and shortcuts. Everything is plain Markdown:
 * a command adds or removes the marks (`**`, `#`, `> `…) around the selection.
 */
export type InlineFormat = "bold" | "italic" | "strike" | "code";
export type BlockFormat = "h1" | "h2" | "h3" | "quote" | "bullet" | "numbered";
export type Format = InlineFormat | BlockFormat | "link" | "scene-break" | "em-dash";

export const BASIC_FORMATS: Format[] = ["h1", "h2", "h3", "bold", "italic"];
/** Characters a keyboard doesn't have, always on the bar: the em dash that opens dialogue. */
export const CHARACTER_FORMATS: Format[] = ["em-dash"];
export const ADVANCED_FORMATS: Format[] = ["strike", "quote", "bullet", "numbered", "link", "code", "scene-break"];

const INLINE: Record<InlineFormat, { node: string; mark: string }> = {
  bold: { node: "StrongEmphasis", mark: "**" },
  italic: { node: "Emphasis", mark: "*" },
  strike: { node: "Strikethrough", mark: "~~" },
  code: { node: "InlineCode", mark: "`" },
};

const NODE_FORMATS: Record<string, Format> = {
  StrongEmphasis: "bold",
  Emphasis: "italic",
  Strikethrough: "strike",
  InlineCode: "code",
  Link: "link",
  ATXHeading1: "h1",
  ATXHeading2: "h2",
  ATXHeading3: "h3",
  SetextHeading1: "h1",
  SetextHeading2: "h2",
  Blockquote: "quote",
  BulletList: "bullet",
  OrderedList: "numbered",
};

function tree(state: EditorState) {
  return ensureSyntaxTree(state, state.doc.length, 200) ?? syntaxTree(state);
}

/** The innermost node called `name` that contains from…to. */
function enclosing(state: EditorState, from: number, to: number, name: string): SyntaxNode | null {
  for (const side of [1, -1] as const) {
    for (let node: SyntaxNode | null = tree(state).resolveInner(side === 1 ? from : to, side); node; node = node.parent) {
      if (node.name === name && node.from <= from && node.to >= to) return node;
    }
  }
  return null;
}

/** Formats in effect at the main cursor, for the format bar's pressed buttons. */
export function activeFormats(state: EditorState): Set<Format> {
  const active = new Set<Format>();
  const { from, to } = state.selection.main;
  for (const [pos, side] of [[from, 1], [to, -1]] as const) {
    for (let node: SyntaxNode | null = tree(state).resolveInner(pos, side); node; node = node.parent) {
      const format = NODE_FORMATS[node.name];
      if (format && node.from <= from && node.to >= to) active.add(format);
    }
  }
  return active;
}

/** Selection without the spaces at its ends: `** word **` is not bold in Markdown. */
function trimmed(state: EditorState, range: SelectionRange): { from: number; to: number } {
  let { from, to } = range;
  while (from < to && /\s/.test(state.sliceDoc(from, from + 1))) from++;
  while (to > from && /\s/.test(state.sliceDoc(to - 1, to))) to--;
  return { from, to };
}

/** The selection, or the word at the cursor, or nothing (an empty range at the cursor). */
function target(state: EditorState, range: SelectionRange): { from: number; to: number } {
  if (!range.empty) return trimmed(state, range);
  const word = state.wordAt(range.head);
  return word ?? { from: range.head, to: range.head };
}

function toggleInline(format: InlineFormat): StateCommand {
  const { node: name, mark } = INLINE[format];
  return ({ state, dispatch }) => {
    const tr = state.changeByRange(range => {
      const node = enclosing(state, range.from, range.to, name);
      if (node) {
        // Remove the marks at both ends
        const open = node.firstChild, close = node.lastChild;
        const changes: ChangeSpec[] = [];
        if (open && open.name.endsWith("Mark")) changes.push({ from: open.from, to: open.to });
        if (close && close !== open && close.name.endsWith("Mark")) changes.push({ from: close.from, to: close.to });
        const set = state.changes(changes);
        return { changes: set, range: EditorSelection.range(set.mapPos(range.anchor, 1), set.mapPos(range.head, 1)) };
      }
      const { from, to } = target(state, range);
      const changes = [{ from, insert: mark }, { from: to, insert: mark }];
      if (from === to) return { changes, range: EditorSelection.cursor(from + mark.length) };
      // Keep the text selected; a cursor stays where it was within the word
      if (range.empty) return { changes, range: EditorSelection.cursor(range.head + mark.length) };
      return { changes, range: EditorSelection.range(from + mark.length, to + mark.length) };
    });
    dispatch(state.update(tr, { scrollIntoView: true, userEvent: "input.format" }));
    return true;
  };
}

const HEADING = /^#{1,6}[ \t]+/;
const QUOTE = /^>[ \t]?/;
const BULLET = /^([ \t]*)[-*+][ \t]+/;
const NUMBERED = /^([ \t]*)\d+[.)][ \t]+/;

/** Lines touched by the selection; blank lines only count when nothing else is selected. */
function selectedLines(state: EditorState) {
  const lines = new Map<number, { from: number; text: string }>();
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    const last = state.doc.lineAt(range.to).number;
    for (let n = first; n <= last; n++) {
      const line = state.doc.line(n);
      lines.set(n, { from: line.from, text: line.text });
    }
  }
  const all = [...lines.values()];
  const filled = all.filter(l => l.text.trim() !== "");
  return filled.length ? filled : all;
}

/** Replace each line's leading `pattern` match with `prefix(i)`, or remove it when every line already has `has`. */
function toggleLinePrefix(has: (text: string) => boolean, strip: RegExp[], prefix: (i: number) => string): StateCommand {
  return ({ state, dispatch }) => {
    const lines = selectedLines(state);
    const remove = lines.every(l => has(l.text));
    const changes = lines.map((l, i) => {
      let end = 0;
      for (const re of strip) {
        const m = re.exec(l.text.slice(end));
        if (m) end += m[0].length;
      }
      return { from: l.from, to: l.from + end, insert: remove ? "" : prefix(i) };
    });
    dispatch(state.update({ changes, scrollIntoView: true, userEvent: "input.format" }));
    return true;
  };
}

function toggleHeading(level: number): StateCommand {
  const mark = "#".repeat(level) + " ";
  const same = new RegExp(`^#{${level}}[ \\t]+`);
  return toggleLinePrefix(text => same.test(text), [BULLET, NUMBERED, HEADING], () => mark);
}

const toggleQuote = toggleLinePrefix(text => QUOTE.test(text), [QUOTE], () => "> ");
const toggleBullet = toggleLinePrefix(text => BULLET.test(text), [BULLET, NUMBERED], () => "- ");
const toggleNumbered = toggleLinePrefix(text => NUMBERED.test(text), [BULLET, NUMBERED], i => `${i + 1}. `);

const URL_PLACEHOLDER = "https://";

/** `[text](https://)` with the address selected to type over; inside a link, turn it back into text. */
const toggleLink: StateCommand = ({ state, dispatch }) => {
  const tr = state.changeByRange(range => {
    const link = enclosing(state, range.from, range.to, "Link");
    if (link) {
      const marks = link.getChildren("LinkMark");
      if (marks.length >= 2) {
        const set = state.changes([{ from: link.from, to: marks[0].to }, { from: marks[1].from, to: link.to }]);
        return { changes: set, range: EditorSelection.range(set.mapPos(range.anchor, -1), set.mapPos(range.head, -1)) };
      }
    }
    const { from, to } = target(state, range);
    const tail = `](${URL_PLACEHOLDER})`;
    const changes = [{ from, insert: "[" }, { from: to, insert: tail }];
    if (from === to) return { changes, range: EditorSelection.cursor(from + 1) };
    const urlFrom = to + 1 + 2;
    return { changes, range: EditorSelection.range(urlFrom, urlFrom + URL_PLACEHOLDER.length) };
  });
  dispatch(state.update(tr, { scrollIntoView: true, userEvent: "input.format" }));
  return true;
};

/** A scene break (`* * *`) on its own, with blank lines around it. */
const insertSceneBreak: StateCommand = ({ state, dispatch }) => {
  const tr = state.changeByRange(range => {
    const line = state.doc.lineAt(range.head);
    const before = line.text.trim() === "" ? (line.number > 1 && state.doc.line(line.number - 1).text.trim() !== "" ? "\n" : "") : "\n\n";
    const insert = `${before}* * *\n\n`;
    const at = line.text.trim() === "" ? line.from : line.to;
    return { changes: { from: at, to: line.text.trim() === "" ? line.to : at, insert }, range: EditorSelection.cursor(at + insert.length) };
  });
  dispatch(state.update(tr, { scrollIntoView: true, userEvent: "input.format" }));
  return true;
};

/** Type a character in place of the selection, e.g. the em dash for dialogue. */
const insertCharacter = (char: string): StateCommand => ({ state, dispatch }) => {
  dispatch(state.update(state.replaceSelection(char), { scrollIntoView: true, userEvent: "input.type" }));
  return true;
};

export const FORMAT_COMMANDS: Record<Format, StateCommand> = {
  bold: toggleInline("bold"),
  italic: toggleInline("italic"),
  strike: toggleInline("strike"),
  code: toggleInline("code"),
  h1: toggleHeading(1),
  h2: toggleHeading(2),
  h3: toggleHeading(3),
  quote: toggleQuote,
  bullet: toggleBullet,
  numbered: toggleNumbered,
  link: toggleLink,
  "scene-break": insertSceneBreak,
  "em-dash": insertCharacter("—"),
};

export function isFormat(name: string | undefined): name is Format {
  return !!name && name in FORMAT_COMMANDS;
}

/** Run a format command on the editor (from a button or menu) and give the focus back to the text. */
export function applyFormat(view: EditorView, format: Format): void {
  FORMAT_COMMANDS[format]({ state: view.state, dispatch: tr => view.dispatch(tr) });
  view.focus();
}

/** Shortcuts shown on the format bar's buttons. */
export const FORMAT_SHORTCUTS: Partial<Record<Format, string>> = {
  bold: "⌘B",
  italic: "⌘I",
  h1: "⌥⌘1",
  h2: "⌥⌘2",
  h3: "⌥⌘3",
  link: "⌘K",
  strike: "⇧⌘X",
};

export const formatKeymap = Prec.high(keymap.of([
  { key: "Mod-b", run: FORMAT_COMMANDS.bold },
  { key: "Mod-i", run: FORMAT_COMMANDS.italic },
  { key: "Mod-k", run: FORMAT_COMMANDS.link },
  { key: "Mod-Shift-x", run: FORMAT_COMMANDS.strike },
  { key: "Mod-Alt-1", run: FORMAT_COMMANDS.h1 },
  { key: "Mod-Alt-2", run: FORMAT_COMMANDS.h2 },
  { key: "Mod-Alt-3", run: FORMAT_COMMANDS.h3 },
]));
