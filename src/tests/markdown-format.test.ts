import { describe, it, expect } from "vitest";
import { EditorState, EditorSelection } from "@codemirror/state";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { FORMAT_COMMANDS, activeFormats, type Format } from "../editor/markdown-format";
import { buildDecorations } from "../editor/live-preview";

/** A document with the selection written as [ ] (or a single | for a cursor). */
function stateOf(marked: string): EditorState {
  let from: number, to: number;
  if (marked.includes("|")) {
    from = to = marked.indexOf("|");
    marked = marked.replace("|", "");
  } else {
    from = marked.indexOf("[");
    marked = marked.replace("[", "");
    to = marked.indexOf("]");
    marked = marked.replace("]", "");
  }
  return EditorState.create({
    doc: marked,
    selection: EditorSelection.single(from, to),
    extensions: [markdown({ base: markdownLanguage })],
  });
}

/** The document after a command, with the selection marked the same way. */
function format(marked: string, f: Format): string {
  let state = stateOf(marked);
  FORMAT_COMMANDS[f]({ state, dispatch: tr => { state = tr.state; } });
  const { from, to } = state.selection.main;
  const doc = state.doc.toString();
  return from === to ? doc.slice(0, from) + "|" + doc.slice(from) : doc.slice(0, from) + "[" + doc.slice(from, to) + "]" + doc.slice(to);
}

describe("format commands write Markdown", () => {
  it("bold and italic wrap the selection, and take the marks off again", () => {
    expect(format("The [storm] came.", "bold")).toBe("The **[storm]** came.");
    expect(format("The **[storm]** came.", "bold")).toBe("The [storm] came.");
    expect(format("The [storm] came.", "italic")).toBe("The *[storm]* came.");
    expect(format("The *st|orm* came.", "italic")).toBe("The st|orm came.");
    expect(format("A ~~[gone]~~ word", "strike")).toBe("A [gone] word");
    expect(format("Use [ls] here", "code")).toBe("Use `[ls]` here");
  });

  it("formats the word at the cursor, or leaves the cursor between new marks", () => {
    expect(format("The st|orm came.", "bold")).toBe("The **st|orm** came.");
    expect(format("The end. |", "bold")).toBe("The end. **|**");
  });

  it("leaves spaces at the ends of the selection outside the marks", () => {
    expect(format("The[ storm ]came.", "bold")).toBe("The **[storm]** came.");
  });

  it("headings replace each other, and the same level again makes plain text", () => {
    expect(format("Chap|ter one", "h1")).toBe("# Chap|ter one");
    expect(format("# Chap|ter one", "h2")).toBe("## Chap|ter one");
    expect(format("## Chap|ter one", "h2")).toBe("Chap|ter one");
    expect(format("- [item]", "h3")).toBe("### [item]");
  });

  it("quotes and lists apply to every selected line, skipping blank ones", () => {
    expect(format("[one\n\ntwo]", "quote")).toBe("> [one\n\n> two]");
    expect(format("> [one\n> two]", "quote")).toBe("[one\ntwo]");
    expect(format("[one\ntwo\nthree]", "numbered")).toBe("1. [one\n2. two\n3. three]");
    expect(format("1. [one\n2. two]", "bullet")).toBe("- [one\n- two]");
    expect(format("- [one\n- two]", "bullet")).toBe("[one\ntwo]");
  });

  it("a link selects the address to type over, and inside a link gives back the text", () => {
    expect(format("See [the log] now", "link")).toBe("See [the log]([https://]) now");
    expect(format("See [the l|og](https://x.org) now", "link")).toBe("See the l|og now");
  });

  it("the em dash is typed at the cursor, or over the selection", () => {
    expect(format("|Who's there? he asked.", "em-dash")).toBe("—|Who's there? he asked.");
    expect(format("Who's there? [-] he asked.", "em-dash")).toBe("Who's there? —| he asked.");
  });

  it("a scene break goes on its own line with blank lines around it", () => {
    expect(format("The end.|", "scene-break")).toBe("The end.\n\n* * *\n\n|");
    expect(format("Para.\n|", "scene-break")).toBe("Para.\n\n* * *\n\n|");
  });
});

describe("formats at the cursor", () => {
  it("are found for inline and block formats", () => {
    expect([...activeFormats(stateOf("## A **bo|ld** word"))].sort()).toEqual(["bold", "h2"]);
    expect([...activeFormats(stateOf("> - an *it|em*"))].sort()).toEqual(["bullet", "italic", "quote"]);
    expect(activeFormats(stateOf("Plain| text")).size).toBe(0);
  });
});

describe("the formatted view", () => {
  const hidden = (marked: string) => {
    const state = stateOf(marked);
    const set = buildDecorations(state, [{ from: 0, to: state.doc.length }]);
    const out: string[] = [];
    set.between(0, state.doc.length, (from, to, deco) => {
      if (deco.spec.widget || (from < to && !deco.spec.class)) out.push(state.sliceDoc(from, to));
    });
    return out;
  };
  const lineClasses = (marked: string) => {
    const state = stateOf(marked);
    const out: string[] = [];
    buildDecorations(state, [{ from: 0, to: state.doc.length }]).between(0, state.doc.length, (_f, _t, deco) => {
      if (deco.spec.attributes === undefined && deco.spec.class && deco.point) out.push(deco.spec.class);
    });
    return out;
  };

  it("hides the marks away from the cursor", () => {
    expect(hidden("|Text\n\n# Title\n\nSome **bold** and *it* and [a link](https://x.org).")).toEqual(
      ["# ", "**", "**", "*", "*", "[", "](https://x.org)"]);
  });

  it("shows the marks where the cursor is", () => {
    expect(hidden("# Ti|tle\n\nSome **bold**")).toEqual(["**", "**"]);
    expect(hidden("# Title\n\nSome **bo|ld**")).toEqual(["# "]);
  });

  it("draws bullets and scene breaks, and sizes headings", () => {
    expect(hidden("|x\n\n- one\n- two\n\n* * *\n")).toEqual(["-", "-", "* * *"]);
    expect(lineClasses("|x\n\n# A\n\n## B\n\n#### D\n\n> q")).toEqual(
      ["cm-md-h cm-md-h1", "cm-md-h cm-md-h2", "cm-md-h cm-md-h3", "cm-md-quote"]);
  });
});
