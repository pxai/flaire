import nspell from "nspell";

export type SpellChecker = ReturnType<typeof nspell>;

export type SpellLanguage = "en-US" | "en-GB" | "es" | "nl" | "eu";
type NspellLanguage = Exclude<SpellLanguage, "eu">;

/**
 * Built-in dictionaries. nspell is too slow or memory-hungry for French, Italian, Portuguese and
 * Catalan, and misses German inflections and compounds: LanguageTool covers those. Basque
 * (Xuxen) is checked by Hunspell itself, in a worker (see hunspell.ts); LanguageTool has no Basque.
 */
export const SPELL_LANGUAGES: { id: SpellLanguage }[] = [
  { id: "en-US" },
  { id: "en-GB" },
  { id: "es" },
  { id: "eu" },
  { id: "nl" },
];

/** Built-in grammar rules beyond spelling and punctuation (a/an, contractions, “I”) are English. */
export function isEnglish(language: string): boolean {
  return language.startsWith("en");
}

/** The built-in dictionary for a language tag such as "es-MX" or "de", or null. */
export function spellLanguageFor(tag: string): SpellLanguage | null {
  const t = tag.toLowerCase();
  if (t === "en-gb" || t.startsWith("en-gb") || ["en-au", "en-nz", "en-ie", "en-za", "en-in"].includes(t)) return "en-GB";
  if (t.startsWith("en")) return "en-US";
  if (t.startsWith("es")) return "es";
  if (t.startsWith("nl")) return "nl";
  if (t.startsWith("eu")) return "eu";
  return null;
}

// Each dictionary (~550 KB) is its own chunk, loaded on first use.
const LOADERS: Record<NspellLanguage, () => Promise<[{ default: string }, { default: string }]>> = {
  "en-US": () => Promise.all([import("dictionary-en-files/index.aff?raw"), import("dictionary-en-files/index.dic?raw")]),
  "en-GB": () => Promise.all([import("dictionary-en-gb-files/index.aff?raw"), import("dictionary-en-gb-files/index.dic?raw")]),
  "es": () => Promise.all([import("dictionary-es-files/index.aff?raw"), import("dictionary-es-files/index.dic?raw")]),
  "nl": () => Promise.all([import("dictionary-nl-files/index.aff?raw"), import("dictionary-nl-files/index.dic?raw")]),
};

const loading = new Map<NspellLanguage, Promise<SpellChecker>>();

/** The nspell dictionary for a language (Basque goes through Hunspell instead: see hunspell.ts). */
export function loadDictionary(language: SpellLanguage = "en-US"): Promise<SpellChecker> {
  const lang: NspellLanguage = language in LOADERS ? (language as NspellLanguage) : "en-US";
  let p = loading.get(lang);
  if (!p) {
    p = LOADERS[lang]()
      .then(([aff, dic]) => nspell(aff.default, dic.default))
      .catch((e) => {
        loading.delete(lang);
        throw e;
      });
    loading.set(lang, p);
  }
  return p;
}
