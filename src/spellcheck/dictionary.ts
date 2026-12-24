import nspell from "nspell";

export type SpellChecker = ReturnType<typeof nspell>;

export type SpellLanguage = "en-US" | "en-GB";

export const SPELL_LANGUAGES: { id: SpellLanguage; label: string }[] = [
  { id: "en-US", label: "English (US)" },
  { id: "en-GB", label: "English (UK)" },
];

// Each dictionary (~550 KB) is its own chunk, loaded on first use.
const LOADERS: Record<SpellLanguage, () => Promise<[{ default: string }, { default: string }]>> = {
  "en-US": () => Promise.all([import("dictionary-en-files/index.aff?raw"), import("dictionary-en-files/index.dic?raw")]),
  "en-GB": () => Promise.all([import("dictionary-en-gb-files/index.aff?raw"), import("dictionary-en-gb-files/index.dic?raw")]),
};

const loading = new Map<SpellLanguage, Promise<SpellChecker>>();

export function loadDictionary(language: SpellLanguage = "en-US"): Promise<SpellChecker> {
  const lang = LOADERS[language] ? language : "en-US";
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
