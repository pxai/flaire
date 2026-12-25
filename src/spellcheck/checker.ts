import { t } from "../i18n";
import { unified } from "unified";
import retextEnglish from "retext-english";
import retextRepeatedWords from "retext-repeated-words";
import retextIndefiniteArticle from "retext-indefinite-article";
import retextContractions from "retext-contractions";
import { visit } from "unist-util-visit";
import { toString } from "nlcst-to-string";
import type { Root, Word } from "nlcst";
import type { VFile } from "vfile";
import { VFile as VFileImpl } from "vfile";

/** Minimal spell-checker interface (nspell satisfies it). */
export interface Speller {
  correct(word: string): boolean;
  suggest(word: string): string[];
  /** False while a word's suggestions aren't ready yet (fetched later): skip them for now */
  canSuggest?(word: string): boolean;
}

export type IssueKind = "spelling" | "grammar";

export interface Issue {
  from: number;
  to: number;
  kind: IssueKind;
  /** Rule id, e.g. "spelling", "repeated-word", "a-an" */
  rule: string;
  message: string;
  /** The text that was flagged */
  actual: string;
  /** Suggested replacements, best first */
  replacements: string[];
}

export interface CheckOptions {
  /** Words never reported as misspelled (compared case-insensitively) */
  ignore?: Iterable<string>;
  /** Max misspelled words to compute suggestions for (suggesting is the slow part) */
  maxSuggestions?: number;
  /** The text's language: English-only rules (a/an, contractions, “I”) run for "en…" (the default) */
  language?: string;
}

/**
 * Replace parts of a Markdown document that are not prose with spaces of the same length,
 * so offsets stay valid: fenced and inline code, URLs, link targets, HTML tags, front matter.
 */
export function maskNonProse(text: string): string {
  const blank = (m: string) => m.replace(/[^\n]/g, " ");
  return text
    .replace(/^---\n[\s\S]*?\n---(?=\n|$)/, blank) // front matter
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?(\n\1[^\n]*|$)/gm, blank) // fenced code
    .replace(/`[^`\n]+`/g, blank) // inline code
    .replace(/<\/?[a-zA-Z][^>\n]*>/g, blank) // HTML tags
    .replace(/\]\([^)\n]*\)/g, (m) => "]" + blank(m.slice(1))) // link targets
    .replace(/\b(?:https?:\/\/|www\.)[^\s<>()]+/g, blank) // bare URLs
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, blank); // e-mail addresses
}

/** Words we never spell-check: numbers, acronyms, things with digits or underscores. */
function isCheckable(word: string): boolean {
  if (word.length < 2) return false;
  if (/[\d_]/.test(word)) return false;
  if (/^[A-Z]{2,}s?$/.test(word)) return false; // NASA, URLs
  return /^[\p{L}'’-]+$/u.test(word);
}

const englishParser = unified()
  .use(retextEnglish)
  .use(retextRepeatedWords)
  .use(retextIndefiniteArticle)
  .use(retextContractions, { straight: true, allowLiterals: false });

/** For other languages: the same word and sentence parsing, and only the rules that aren't English */
const otherParser = unified()
  .use(retextEnglish)
  .use(retextRepeatedWords);

const MESSAGES: Record<string, (actual: string, expected: string[]) => string> = {
  "retext-repeated-words": (a) => t("spell.repeated", { word: a.split(/\s+/)[0] }),
  "retext-indefinite-article": (a, e) => t("spell.article", { expected: e[0], actual: a }),
  "retext-contractions": (a, e) => (e[0] ? t("spell.didYouMean", { word: e[0] }) : t("spell.apostrophe", { word: a })),
};

const sameApostrophes = (a: string, b: string) => a.replace(/’/g, "'") === b.replace(/’/g, "'");

const RULE_IDS: Record<string, string> = {
  "retext-repeated-words": "repeated-word",
  "retext-indefinite-article": "a-an",
  "retext-contractions": "contraction",
};

/** Check prose for spelling and basic grammar problems. Pure and synchronous. */
export function checkText(text: string, speller: Speller | null, options: CheckOptions = {}): Issue[] {
  const masked = maskNonProse(text);
  const file: VFile = new VFileImpl(masked);
  const english = (options.language ?? "en").startsWith("en");
  const parser = english ? englishParser : otherParser;
  const tree = parser.parse(file) as Root;
  parser.runSync(tree, file);

  const issues: Issue[] = [];

  // retext grammar plugins
  for (const msg of file.messages) {
    const source = msg.source ?? "";
    const start = msg.place && "start" in msg.place ? msg.place.start.offset : undefined;
    const end = msg.place && "end" in msg.place ? msg.place.end.offset : undefined;
    if (start === undefined || end === undefined) continue;
    const actual = String(msg.actual ?? text.slice(start, end));
    const expected = (msg.expected ?? []).map(String);
    // Both straight (') and curly (’) apostrophes are fine
    if (source === "retext-contractions" && expected.some((e) => sameApostrophes(e, actual))) continue;
    issues.push({
      from: start,
      to: end,
      kind: "grammar",
      rule: RULE_IDS[source] ?? source,
      message: MESSAGES[source]?.(actual, expected) ?? msg.reason,
      actual,
      replacements: source === "retext-repeated-words" ? [actual.split(/\s+/)[0]] : expected,
    });
  }

  issues.push(...grammarRules(tree, masked, text, english));

  if (speller) issues.push(...spelling(tree, speller, options));

  return issues.sort((a, b) => a.from - b.from || a.to - b.to);
}

/** Abbreviations after which a lowercase word does not start a new sentence. */
const ABBREVIATIONS = new Set([
  "e.g", "i.e", "etc", "vs", "cf", "approx", "ca", "al", "p", "pp", "no", "vol", "ch", "fig",
  "ej", "p.ej", "pág", "núm", "aprox", "ud", "uds", "sr", "sra", "dr", "dra", // Spanish
  "z.b", "bzw", "usw", "d.h", "vgl", "nr", "s", "u.a", // German
  "bijv", "o.a", "m.a.w", "enz", "blz", // Dutch
]);

function grammarRules(tree: Root, masked: string, original: string, english: boolean): Issue[] {
  const issues: Issue[] = [];

  // Sentences start with a capital letter; the pronoun "i" is "I"
  visit(tree, "WordNode", (node: Word) => {
    const word = toString(node);
    const from = node.position?.start.offset;
    if (from === undefined) return;
    if (word === "i" && english) {
      issues.push({
        from, to: from + 1, kind: "grammar", rule: "capitalization",
        message: t("spell.pronounI"), actual: "i", replacements: ["I"],
      });
    } else if (/^\p{Ll}/u.test(word) && isSentenceStart(masked, from)) {
      issues.push({
        from, to: from + word.length, kind: "grammar", rule: "capitalization",
        message: t("spell.capital"), actual: word,
        replacements: [word[0].toUpperCase() + word.slice(1)],
      });
    }
  });

  // Only report spacing problems made of real spaces, not of masked-out code or links
  const real = (from: number, match: string) => original.slice(from, from + match.length) === match;

  // Space before punctuation: "word ,"
  for (const m of masked.matchAll(/(?<=[\p{L}\d])( +)([,;:!?]|\.(?!\.))/gu)) {
    const from = m.index!;
    if (!real(from, m[0])) continue;
    issues.push({
      from, to: from + m[0].length, kind: "grammar", rule: "space-before-punctuation",
      message: t("spell.spaceBefore", { mark: m[2] }), actual: m[0], replacements: [m[2]],
    });
  }

  // Missing space after punctuation: "word,word"
  for (const m of masked.matchAll(/(?<=\p{L}{2})([,;!?])(?=\p{L})/gu)) {
    const from = m.index!;
    issues.push({
      from, to: from + 1, kind: "grammar", rule: "space-after-punctuation",
      message: t("spell.spaceAfter", { mark: m[1] }), actual: m[1], replacements: [m[1] + " "],
    });
  }

  return issues;
}

/**
 * True if the word at `offset` really begins a sentence: after . ! ? and whitespace, or at the
 * start of a paragraph, heading, list item or quote. A line inside a hard-wrapped paragraph is
 * a continuation, not a new sentence.
 */
function isSentenceStart(text: string, offset: number): boolean {
  const lineStart = text.lastIndexOf("\n", offset - 1) + 1;
  const prefix = text.slice(lineStart, offset);
  // Opening marks before the first word: quotes, «, ¿ and ¡ (Spanish), brackets, emphasis
  const marker = /^[ \t]*(?:#{1,6}[ \t]+|[-*+>][ \t]+|\d+[.)][ \t]+)["“'‘«„(*_¿¡]*$/;
  const bare = /^[ \t]*["“'‘«„(*_¿¡]*$/;
  if (marker.test(prefix)) return true;
  if (bare.test(prefix)) {
    if (lineStart === 0) return true;
    const prevLineStart = text.lastIndexOf("\n", lineStart - 2) + 1;
    const prevLine = text.slice(prevLineStart, lineStart - 1);
    return prevLine.trim() === "" || /[.!?:]["”'’»)]*\s*$/.test(prevLine) || /^\s*#{1,6}\s/.test(prevLine);
  }
  const before = text.slice(Math.max(0, offset - 16), offset);
  const m = before.match(/([\p{L}.]*)([.!?])["”'’»)]*\s+["“'‘«„(*_¿¡]*$/u);
  if (!m) return false;
  if (m[2] === ".") {
    if (m[1].endsWith(".")) return false; // ellipsis: "Well... maybe"
    if (ABBREVIATIONS.has(m[1].toLowerCase())) return false;
  }
  return true;
}

const suggestionCache = new Map<string, string[]>();

function spelling(tree: Root, speller: Speller, options: CheckOptions): Issue[] {
  const ignore = new Set([...(options.ignore ?? [])].map((w) => w.toLowerCase()));
  let budget = options.maxSuggestions ?? 30;
  // Suggestions depend on the dictionary: the same misspelling gets other ones in another language
  const cacheKey = (word: string) => `${options.language ?? "en"}\u0000${word}`;
  const issues: Issue[] = [];

  visit(tree, "WordNode", (node: Word) => {
    const raw = toString(node);
    const start = node.position?.start.offset;
    if (start === undefined) return;
    // Treat curly apostrophes like straight ones and drop leading/trailing ones
    // The parser can take a sentence's final period as part of the word ("kampo." before a lowercase line)
    const word = raw.replace(/’/g, "'").replace(/^'+|'+$/g, "").replace(/\.+$/, "");
    if (!isCheckable(word)) return;
    if (ignore.has(word.toLowerCase())) return;
    // Possessives of known/ignored words: "Mara's"
    const base = word.replace(/'s$/i, "");
    if (base !== word && (ignore.has(base.toLowerCase()) || speller.correct(base))) return;
    if (speller.correct(word)) return;
    // Hyphenated compounds are fine if every part is
    if (word.includes("-") && word.split("-").every((p) => !p || ignore.has(p.toLowerCase()) || speller.correct(p))) return;

    let replacements = suggestionCache.get(cacheKey(word));
    if (!replacements && budget > 0 && (speller.canSuggest?.(word) ?? true)) {
      budget--;
      replacements = speller.suggest(word).slice(0, 4);
      suggestionCache.set(cacheKey(word), replacements);
    }
    const from = start + raw.indexOf(word.replace(/'/g, raw.includes("’") ? "’" : "'"));
    issues.push({
      from, to: from + word.length, kind: "spelling", rule: "spelling",
      message: t("spell.unknown", { word }), actual: word, replacements: replacements ?? [],
    });
  });

  return issues;
}
