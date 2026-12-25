// @vitest-environment node
import { describe, it, expect, beforeAll, vi } from "vitest";
import { checkText, type Speller } from "../spellcheck/checker";
import { spellLanguageFor, SPELL_LANGUAGES } from "../spellcheck/dictionary";
import {
  HunspellClient, prepareSpeller, usesHunspell, SUGGESTIONS_PER_CHECK, type HunspellWorker,
} from "../spellcheck/hunspell";

/**
 * Basque spelling: Hunspell (WebAssembly) with the Xuxen dictionary. The tests run the real
 * worker code in this process: its `self` is a stand-in that passes messages straight through.
 */

type Handler = (event: { data: unknown }) => void;
const scope: { onmessage: Handler | null; postMessage: (data: unknown) => void } = {
  onmessage: null,
  postMessage: () => {},
};

let workers = 0;
function inProcessWorker(): HunspellWorker {
  workers++;
  const worker: HunspellWorker = {
    onmessage: null,
    onerror: null,
    terminate: () => {},
    postMessage: (message) => { void scope.onmessage?.({ data: message }); },
  };
  scope.postMessage = (data) => worker.onmessage?.({ data } as MessageEvent);
  return worker;
}

let client: HunspellClient;

beforeAll(async () => {
  (globalThis as unknown as { self: typeof scope }).self = scope;
  await import("../spellcheck/hunspell.worker");
  client = new HunspellClient("eu", inProcessWorker);
  await client.load();
}, 60000);

const check = async (text: string, ignore: string[] = []) => {
  const { speller, pending } = await prepareSpeller(client, text, { ignore, language: "eu" });
  return { issues: checkText(text, speller, { ignore, language: "eu" }), pending };
};

describe("Basque spelling", () => {
  it("is a built-in language, checked by Hunspell", () => {
    expect(SPELL_LANGUAGES.map(l => l.id)).toContain("eu");
    expect(spellLanguageFor("eu-ES")).toBe("eu");
    expect(spellLanguageFor("eu")).toBe("eu");
    expect(usesHunspell("eu")).toBe(true);
    expect(usesHunspell("es")).toBe(false);
  });

  it("accepts inflected words, and underlines misspellings with suggestions", async () => {
    const text = "Ekaitza eguerditik ari zen indartzen. Gizonarekn hitz egin zuen etxeetako atarian, eta mendieetara joan ziren liburuarentzat.";
    const { issues } = await check(text);
    expect(issues.map(i => [i.kind, i.actual])).toEqual([["spelling", "Gizonarekn"], ["spelling", "mendieetara"]]);
    expect(issues[0].replacements).toContain("Gizonarekin");
    // Hunspell limits the time it spends on suggestions, so under load they can vary
    expect(issues[1].replacements.length).toBeGreaterThan(0);
    expect(text.slice(issues[0].from, issues[0].to)).toBe("Gizonarekn");
  }, 30000);

  it("checks both parts of a compound, and leaves the user's own words alone", async () => {
    expect((await check("Olio-lanpara piztu zuen itsasargian.")).issues).toEqual([]);
    expect((await check("Olio-lanparra piztu zuen.")).issues.map(i => i.actual)).toEqual(["Olio-lanparra"]);
    expect((await check("Marak lanpara piztu zuen.", ["Marak"])).issues).toEqual([]);
  }, 30000);

  it("fetches a few suggestions per check, and the rest in the next ones", async () => {
    const wrong = ["etxeaa", "mendiaa", "liburuaa", "gizonaa", "itsasoaa", "ekaitzaa", "argiaa", "haizeaa"];
    expect(wrong.length).toBeGreaterThan(SUGGESTIONS_PER_CHECK);
    const text = `Hor ${wrong.join(" eta ")} zeuden.`;

    const first = await check(text);
    expect(first.pending).toBe(true);
    expect(first.issues.map(i => i.actual)).toEqual(wrong);
    // Words still waiting for suggestions are underlined, without fixes for now
    expect(first.issues.filter(i => i.replacements.length === 0).length).toBeGreaterThanOrEqual(wrong.length - SUGGESTIONS_PER_CHECK);

    const second = await check(text);
    expect(second.pending).toBe(false);
    expect(second.issues.every(i => i.replacements.length > 0)).toBe(true);
  }, 30000);

  it("looks each word up once", async () => {
    const before = client.known.size;
    await check("Etxea handia da. Etxea handia da.");
    const after = client.known.size;
    await check("Etxea handia da.");
    expect(client.known.size).toBe(after);
    expect(after - before).toBeLessThanOrEqual(3);
  }, 30000);
});

describe("the spelling worker", () => {
  it("reports a failed load, and tries again the next time", async () => {
    let attempts = 0;
    const broken = (): HunspellWorker => {
      const worker: HunspellWorker = {
        onmessage: null,
        onerror: null,
        terminate: vi.fn(),
        postMessage: (message) => {
          const { id } = message as { id: number };
          attempts++;
          queueMicrotask(() => worker.onmessage?.({ data: { id, error: "no memory" } } as MessageEvent));
        },
      };
      return worker;
    };
    const failing = new HunspellClient("eu", broken);
    await expect(prepareSpeller(failing, "Etxea.", { language: "eu" })).rejects.toThrow("no memory");
    await expect(failing.load()).rejects.toThrow("no memory");
    expect(attempts).toBe(2);
  });

  it("fails what is waiting when the worker stops, and starts a new one", async () => {
    const made: HunspellWorker[] = [];
    const silent = (): HunspellWorker => {
      const worker: HunspellWorker = { onmessage: null, onerror: null, terminate: vi.fn(), postMessage: () => {} };
      made.push(worker);
      return worker;
    };
    const stuck = new HunspellClient("eu", silent);
    const loading = stuck.load();
    made[0].onerror?.({ message: "out of memory" } as ErrorEvent);
    await expect(loading).rejects.toThrow("out of memory");
    expect(made[0].terminate).toHaveBeenCalled();
    void stuck.load().catch(() => {});
    expect(made).toHaveLength(2);
  });

  it("checks one language per worker", async () => {
    const other = new HunspellClient("xx", inProcessWorker);
    await expect(other.load()).rejects.toThrow("This worker checks eu, not xx");
    expect(workers).toBe(2);
  });
});

describe("the checker with suggestions that come later", () => {
  it("doesn't ask for suggestions a speller can't give yet", () => {
    const suggest = vi.fn(() => ["kaixo"]);
    const speller: Speller = { correct: w => w !== "kaixoo", suggest, canSuggest: () => false };
    const issues = checkText("Esan zuen kaixoo.", speller, { language: "eu-test-later" });
    expect(issues.map(i => [i.actual, i.replacements])).toEqual([["kaixoo", []]]);
    expect(suggest).not.toHaveBeenCalled();
  });

  it("keeps suggestions apart per language", () => {
    const english: Speller = { correct: w => w !== "Lanpra", suggest: () => ["Lamp"] };
    const basque: Speller = { correct: w => w !== "Lanpra", suggest: () => ["Lanpara"] };
    expect(checkText("Lanpra.", english, { language: "en-US" })[0].replacements).toEqual(["Lamp"]);
    expect(checkText("Lanpra.", basque, { language: "eu" })[0].replacements).toEqual(["Lanpara"]);
  });
});
