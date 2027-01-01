/**
 * Characters, words and paragraphs in a Markdown text, counted the way a reader sees it:
 * the Markdown marks (#, >, list bullets, *emphasis*, link addresses, comments) don't count.
 * A word is anything between spaces with a letter or digit in it, so a lone dialogue dash
 * ("—dijo") isn't a word of its own. Characters include spaces but not line breaks.
 * A paragraph is a run of lines between blank lines; a heading is a paragraph of its own.
 */

export interface TextStats {
  characters: number;
  words: number;
  paragraphs: number;
}

export const NO_STATS: TextStats = { characters: 0, words: 0, paragraphs: 0 };

const HAS_WORD = /[\p{L}\p{N}]/u;
const HEADING = /^#{1,6}(\s+|$)/;
const RULE = /^([-*_])(\s*\1){2,}\s*$/;
const FENCE = /^(```|~~~)/;

/** One line without its block marks: quote >, heading #, list bullet or number, task box. */
function lineText(line: string): string {
  let s = line.trim();
  if (RULE.test(s) || FENCE.test(s)) return "";
  s = s.replace(/^(>\s?)+/, "");
  s = s.replace(HEADING, "");
  s = s.replace(/^([-*+]|\d+[.)])\s+/, "");
  s = s.replace(/^\[[ xX]\]\s+/, "");
  s = s.replace(/\s+#+\s*$/, ""); // closing ### of a heading
  return s;
}

/** Inline marks: images and links keep their text, emphasis and code marks go. */
function inlineText(s: string): string {
  return s
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/[*~`]+/g, "")
    .replace(/(^|[\s(])_+|_+(?=[\s.,;:!?)]|$)/g, "$1");
}

/** The text a reader sees, as paragraphs of plain text. */
export function plainParagraphs(markdown: string): string[] {
  const src = markdown.replace(/\r\n?/g, "\n").replace(/<!--[\s\S]*?(-->|$)/g, "");
  const paragraphs: string[] = [];
  let current: string[] = [];
  const end = () => {
    const text = current.join(" ").replace(/\s+/g, " ").trim();
    if (HAS_WORD.test(text)) paragraphs.push(text);
    current = [];
  };
  for (const raw of src.split("\n")) {
    if (!raw.trim()) { end(); continue; }
    const heading = HEADING.test(raw.trim().replace(/^(>\s?)+/, ""));
    if (heading) end();
    const text = inlineText(lineText(raw));
    if (text.trim()) current.push(text);
    if (heading) end();
  }
  end();
  return paragraphs;
}

export function countWordsIn(text: string): number {
  let n = 0;
  for (const token of text.split(/\s+/)) if (HAS_WORD.test(token)) n++;
  return n;
}

export function textStats(markdown: string): TextStats {
  if (!markdown || !markdown.trim()) return NO_STATS;
  const paragraphs = plainParagraphs(markdown);
  let characters = 0;
  let words = 0;
  for (const p of paragraphs) {
    characters += [...p].length;
    words += countWordsIn(p);
  }
  return { characters, words, paragraphs: paragraphs.length };
}

export function addStats(a: TextStats, b: TextStats): TextStats {
  return { characters: a.characters + b.characters, words: a.words + b.words, paragraphs: a.paragraphs + b.paragraphs };
}
