/// <reference lib="webworker" />
import { createHunspellFromStrings, type Hunspell } from "hunspell-wasm";

/**
 * Hunspell (WebAssembly) in a worker, for languages whose dictionaries are too rich for nspell:
 * Basque's Xuxen dictionary takes a second to load and suggestions can take a few hundred
 * milliseconds, which must not freeze the editor.
 *
 * Messages: { id, type: "load", language } then { id, type: "check" | "suggest", words };
 * every reply is { id, result } or { id, error }.
 */

type Request =
  | { id: number; type: "load"; language: string }
  | { id: number; type: "check"; words: string[] }
  | { id: number; type: "suggest"; words: string[] };

const DICTIONARIES: Record<string, () => Promise<[{ default: string }, { default: string }]>> = {
  eu: () => Promise.all([import("dictionary-eu-files/index.aff?raw"), import("dictionary-eu-files/index.dic?raw")]),
};

/** One worker checks one language */
let engine: Promise<Hunspell> | null = null;
let engineLanguage = "";

async function load(language: string): Promise<Hunspell> {
  const loader = DICTIONARIES[language];
  if (!loader) throw new Error(`No Hunspell dictionary for ${language}`);
  const [aff, dic] = await loader();
  return createHunspellFromStrings(aff.default, dic.default);
}

self.onmessage = async (event: MessageEvent<Request>) => {
  const req = event.data;
  try {
    let result: unknown;
    if (req.type === "load") {
      if (engine && engineLanguage !== req.language) throw new Error(`This worker checks ${engineLanguage}, not ${req.language}`);
      if (!engine) {
        engine = load(req.language);
        engineLanguage = req.language;
      }
      await engine;
      result = true;
    } else {
      if (!engine) throw new Error("Hunspell is not loaded");
      const speller = await engine;
      result = req.type === "check"
        ? req.words.map(w => speller.testSpelling(w))
        : req.words.map(w => speller.getSpellingSuggestions(w).slice(0, 4));
    }
    self.postMessage({ id: req.id, result });
  } catch (e) {
    if (req.type === "load") engine = null;
    self.postMessage({ id: req.id, error: e instanceof Error ? e.message : String(e) });
  }
};
