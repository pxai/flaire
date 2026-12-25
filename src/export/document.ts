import { markdownLanguage } from "@codemirror/lang-markdown";
import type { SyntaxNode } from "@lezer/common";

/**
 * A book as every export format sees it: chapters made of a few kinds of blocks, with styled
 * runs of text inside. Built from the chapters' Markdown with the same parser as the editor
 * (GFM), so what you see formatted on the page is what gets exported.
 */

export interface Inline {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
  href?: string;
}

export type Block =
  | { kind: "heading"; level: number; content: Inline[] }
  | { kind: "paragraph"; content: Inline[] }
  | { kind: "quote"; blocks: Block[] }
  | { kind: "list"; ordered: boolean; start: number; items: Block[][] }
  | { kind: "code"; text: string }
  /** A scene break: a Markdown rule (`* * *`, `---`) or a line with just ⁂ */
  | { kind: "break" };

export interface Chapter {
  /** The chapter's first heading, or its file name */
  title: string;
  blocks: Block[];
}

export interface Book {
  title: string;
  author: string;
  /** BCP 47, e.g. "en-US", "es" */
  language: string;
  chapters: Chapter[];
}

type Style = Omit<Inline, "text">;

/** Marks that are syntax, not text */
const MARKS = new Set(["EmphasisMark", "StrikethroughMark", "HeaderMark", "QuoteMark", "ListMark", "LinkMark", "CodeMark", "CodeInfo", "URL", "LinkTitle", "LinkLabel", "TaskMarker"]);

/** Tags dropped from exports: their text stays, the markup goes */
const HTML_TAGS = new Set(("a abbr b bdi bdo big cite code del dfn em font i img ins kbd mark q s samp small span " +
  "strike strong sub sup time tt u var wbr div p center").split(" "));

function inlines(node: SyntaxNode, src: string, from: number, to: number, style: Style, out: Inline[]): void {
  let pos = from;
  const text = (a: number, b: number) => {
    if (b > a) push(out, { ...style, text: src.slice(a, b) });
  };
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.to <= from || child.from >= to) continue;
    text(pos, child.from);
    pos = child.to;
    const name = child.name;
    if (MARKS.has(name)) continue;
    switch (name) {
      case "Emphasis": inlines(child, src, child.from, child.to, { ...style, italic: true }, out); break;
      case "StrongEmphasis": inlines(child, src, child.from, child.to, { ...style, bold: true }, out); break;
      case "Strikethrough": inlines(child, src, child.from, child.to, { ...style, strike: true }, out); break;
      case "InlineCode": {
        const marks = child.getChildren("CodeMark");
        const a = marks[0]?.to ?? child.from;
        const b = marks.length > 1 ? marks[marks.length - 1].from : child.to;
        push(out, { ...style, code: true, text: src.slice(a, b) });
        break;
      }
      case "Link": {
        const url = child.getChild("URL");
        inlines(child, src, child.from, child.to, { ...style, href: url ? src.slice(url.from, url.to) : undefined }, out);
        break;
      }
      case "Image": {
        // Pictures aren't exported; their description is
        const marks = child.getChildren("LinkMark");
        if (marks.length >= 2) push(out, { ...style, italic: true, text: src.slice(marks[0].to, marks[1].from) });
        break;
      }
      case "Autolink": {
        const url = child.getChild("URL");
        if (url) push(out, { ...style, href: src.slice(url.from, url.to), text: src.slice(url.from, url.to) });
        break;
      }
      case "Escape": push(out, { ...style, text: src.slice(child.from + 1, child.to) }); break;
      case "HardBreak": push(out, { ...style, text: "\n" }); break;
      case "HTMLTag": {
        // <br> breaks the line and real HTML tags are left out, but prose that only looks
        // like a tag (<angle>, <Name>) is what the writer typed, so it stays
        const tag = src.slice(child.from, child.to);
        const name = /^<\/?([a-z][a-z0-9]*)/i.exec(tag)?.[1]?.toLowerCase() ?? "";
        if (name === "br") push(out, { ...style, text: "\n" });
        else if (!HTML_TAGS.has(name)) push(out, { ...style, text: tag });
        break;
      }
      case "Comment": case "ProcessingInstruction": break;
      default: inlines(child, src, child.from, child.to, style, out);
    }
  }
  text(pos, to);
}

/** Add a run, joining it to the last one when the style is the same; soft line breaks become spaces. */
function push(out: Inline[], run: Inline): void {
  const last = out[out.length - 1];
  let text = run.text === "\n" ? "\n" : run.text.replace(/\s*\n\s*/g, " ").replace(/[ \t]{2,}/g, " ");
  // One space between runs too (a line break inside a quote leaves one on each side)
  if (!run.code && last && /\s$/.test(last.text) && text !== "\n") text = text.replace(/^\s+/, "");
  if (!text) return;
  if (last && last.text !== "\n" && text !== "\n" && sameStyle(last, run)) last.text += text;
  else out.push({ ...run, text });
}

function sameStyle(a: Style, b: Style): boolean {
  return !!a.bold === !!b.bold && !!a.italic === !!b.italic && !!a.strike === !!b.strike && !!a.code === !!b.code && a.href === b.href;
}

/** Trim the runs' outer whitespace. */
function trim(runs: Inline[]): Inline[] {
  while (runs.length && !runs[0].text.trim()) runs.shift();
  while (runs.length && !runs[runs.length - 1].text.trim()) runs.pop();
  if (runs.length) {
    runs[0] = { ...runs[0], text: runs[0].text.replace(/^\s+/, "") };
    const i = runs.length - 1;
    runs[i] = { ...runs[i], text: runs[i].text.replace(/\s+$/, "") };
  }
  return runs;
}

function contentOf(node: SyntaxNode, src: string): Inline[] {
  const out: Inline[] = [];
  inlines(node, src, node.from, node.to, {}, out);
  return trim(out);
}

function blocks(parent: SyntaxNode, src: string): Block[] {
  const out: Block[] = [];
  for (let node = parent.firstChild; node; node = node.nextSibling) {
    const name = node.name;
    const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(name);
    if (heading) {
      const content = contentOf(node, src);
      if (content.length) out.push({ kind: "heading", level: Number(heading[1]), content });
    } else if (name === "Paragraph") {
      const content = contentOf(node, src);
      if (content.length === 1 && /^\s*(?:⁂|\*\s*\*\s*\*)\s*$/.test(content[0].text)) out.push({ kind: "break" });
      else if (content.length) out.push({ kind: "paragraph", content });
    } else if (name === "Blockquote") {
      out.push({ kind: "quote", blocks: blocks(node, src) });
    } else if (name === "BulletList" || name === "OrderedList") {
      const items = node.getChildren("ListItem").map(item => blocks(item, src));
      const mark = node.getChild("ListItem")?.getChild("ListMark");
      const start = mark ? parseInt(src.slice(mark.from, mark.to), 10) : 1;
      out.push({ kind: "list", ordered: name === "OrderedList", start: Number.isFinite(start) ? start : 1, items });
    } else if (name === "HorizontalRule") {
      out.push({ kind: "break" });
    } else if (name === "FencedCode" || name === "CodeBlock") {
      const text = node.getChild("CodeText");
      const raw = text ? src.slice(text.from, text.to) : src.slice(node.from, node.to).replace(/^ {4}/gm, "");
      out.push({ kind: "code", text: raw.replace(/\n$/, "") });
    } else if (name === "Table") {
      // Tables are rare in prose: keep each row as a line of text
      for (const row of [...node.getChildren("TableHeader"), ...node.getChildren("TableRow")]) {
        const cells = row.getChildren("TableCell").map(c => contentOf(c, src).map(r => r.text).join(""));
        if (cells.length) out.push({ kind: "paragraph", content: [{ text: cells.join(" · ") }] });
      }
    }
    // Link definitions, HTML blocks and comments aren't part of the text
  }
  return out;
}

/** The plain text of some runs. */
export function plain(runs: Inline[]): string {
  return runs.map(r => r.text).join("");
}

/** A chapter from its Markdown; `fallbackTitle` is used when it has no heading. */
export function parseChapter(markdown: string, fallbackTitle: string): Chapter {
  const src = markdown.replace(/\r\n?/g, "\n");
  const tree = markdownLanguage.parser.parse(src);
  const parsed = blocks(tree.topNode, src);
  const first = parsed.find(b => b.kind === "heading");
  return { title: first && first.kind === "heading" ? plain(first.content) : fallbackTitle, blocks: parsed };
}

/** A readable title from a file name: "chapter-01.md" → "chapter-01". */
export function titleFromFileName(path: string): string {
  return (path.split(/[\\/]/).pop() ?? path).replace(/\.[^.]+$/, "");
}

/** Words in a chapter, for the export dialog. */
export function countWords(chapter: Chapter): number {
  let n = 0;
  const walk = (bs: Block[]) => {
    for (const b of bs) {
      if (b.kind === "heading" || b.kind === "paragraph") n += plain(b.content).split(/\s+/).filter(Boolean).length;
      else if (b.kind === "quote") walk(b.blocks);
      else if (b.kind === "list") b.items.forEach(walk);
      else if (b.kind === "code") n += b.text.split(/\s+/).filter(Boolean).length;
    }
  };
  walk(chapter.blocks);
  return n;
}

/** Escape text for HTML and XML. */
export function xml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** A UUID for book identifiers (EPUB, MOBI). */
export function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
