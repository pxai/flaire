import { describe, it, expect, beforeAll } from "vitest";
import { checkText, maskNonProse, type Issue } from "../spellcheck/checker";
import { loadDictionary, type SpellChecker } from "../spellcheck/dictionary";

let en: SpellChecker;
beforeAll(async () => {
  en = await loadDictionary("en-US");
}, 30000);

const rules = (issues: Issue[]) => issues.map(i => `${i.rule}:${i.actual}`);

describe("spelling", () => {
  it("flags unknown words with suggestions and exact positions", () => {
    const text = "The storm was terible tonight.";
    const issues = checkText(text, en);
    expect(rules(issues)).toEqual(["spelling:terible"]);
    const [i] = issues;
    expect(text.slice(i.from, i.to)).toBe("terible");
    expect(i.replacements).toContain("terrible");
    expect(i.kind).toBe("spelling");
  });

  it("accepts correct prose, contractions, possessives and hyphenated words", () => {
    const text = "Mara's father didn’t come home. It was a well-known story, and they're tired.\n\nShe waited.";
    expect(checkText(text, en, { ignore: ["Mara"] })).toEqual([]);
  });

  it("ignores words in the ignore list, case-insensitively", () => {
    expect(rules(checkText("Elowen walked in.", en))).toEqual(["spelling:Elowen"]);
    expect(checkText("Elowen walked in.", en, { ignore: ["elowen"] })).toEqual([]);
  });

  it("skips numbers, acronyms, code, links and URLs", () => {
    const text = "Call NASA at 10:30 about `xyzzyfoo`. See [the site](https://exmple.com/qwrt) or www.qqqzz.org.\n\n```\nqwertyuiop asdfgh\n```\n";
    expect(checkText(text, en)).toEqual([]);
  });

  it("works without a speller (grammar only)", () => {
    expect(rules(checkText("Teh cat sat.", null))).toEqual([]);
  });
});

describe("grammar", () => {
  it("flags repeated words", () => {
    const issues = checkText("She opened the the door.", en);
    expect(rules(issues)).toEqual(["repeated-word:the the"]);
    expect(issues[0].replacements).toEqual(["the"]);
  });

  it("flags a/an", () => {
    expect(rules(checkText("She ate a apple and an banana.", en))).toEqual(["a-an:a", "a-an:an"]);
  });

  it("flags missing apostrophes in contractions", () => {
    const issues = checkText("She dont know.", en);
    expect(issues.map(i => i.rule)).toContain("contraction");
  });

  it("flags lowercase sentence starts and the pronoun i", () => {
    const issues = checkText("The door opened. she ran. Then i left.", en);
    expect(rules(issues)).toEqual(["capitalization:she", "capitalization:i"]);
    expect(issues[0].replacements).toEqual(["She"]);
  });

  it("does not treat hard-wrapped lines as new sentences", () => {
    expect(checkText("The storm had been building\nsince noon over the bay.", en)).toEqual([]);
  });

  it("checks headings and list items as sentence starts", () => {
    expect(rules(checkText("# chapter one\n\n- first item", en))).toEqual(["capitalization:chapter", "capitalization:first"]);
  });

  it("flags spacing around punctuation", () => {
    const issues = checkText("Wait , please.She left;then came back... Really ?", en);
    expect(rules(issues)).toEqual([
      "space-before-punctuation: ,",
      "space-after-punctuation:;",
      "space-before-punctuation: ?",
    ]);
  });

  it("allows ellipses and decimals", () => {
    expect(checkText("Well... maybe. It cost 3.50 dollars.", en)).toEqual([]);
  });

  it("does not treat abbreviations as sentence ends", () => {
    expect(checkText("Bring tools, e.g. hammers and nails, etc. and rope.", en)).toEqual([]);
  });
});

describe("languages", () => {
  it("en-GB accepts British spelling that en-US flags", async () => {
    const gb = await loadDictionary("en-GB");
    expect(rules(checkText("The colour of the harbour.", en))).toEqual(["spelling:colour", "spelling:harbour"]);
    expect(checkText("The colour of the harbour.", gb)).toEqual([]);
  }, 30000);
});

describe("maskNonProse", () => {
  it("keeps offsets", () => {
    const text = "A `code` and https://x.y/z here\n```\nfenced\n```\nEnd";
    const masked = maskNonProse(text);
    expect(masked.length).toBe(text.length);
    expect(masked).not.toContain("code");
    expect(masked).not.toContain("fenced");
    expect(masked.endsWith("End")).toBe(true);
  });
});
