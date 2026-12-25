import { describe, it, expect, afterEach, vi } from "vitest";
import { t, tn, setLocale, getLocale, localeFor, systemLocale, languageName, onLocaleChange, messagesFor, LOCALES, type Locale } from "../i18n";
import en from "../i18n/locales/en";
import { checkText } from "../spellcheck/checker";
import { loadDictionary, spellLanguageFor, SPELL_LANGUAGES } from "../spellcheck/dictionary";
import { checkWithLanguageTool, LT_LANGUAGES } from "../languagetool/client";
import { displaySummary } from "../components/changes-panel";
import { setUiLanguage, getSettings, resetSettings } from "../state/settings";

afterEach(() => {
  setLocale("en");
  vi.restoreAllMocks();
});

describe("interface languages", () => {
  it("every language has every text, with the same placeholders", () => {
    const placeholders = (s: string) => (s.match(/\{\w+\}|\$/g) ?? []).sort().join();
    for (const { id } of LOCALES) {
      const messages = messagesFor(id);
      expect(Object.keys(messages).sort(), id).toEqual(Object.keys(en).sort());
      for (const key of Object.keys(en) as (keyof typeof en)[]) {
        expect(messages[key].trim(), `${id} ${key}`).not.toBe("");
        expect(placeholders(messages[key]), `${id} ${key}`).toBe(placeholders(en[key]));
      }
    }
  });

  it("translates and fills in placeholders", () => {
    expect(t("menu.file")).toBe("File");
    setLocale("es");
    expect(t("menu.file")).toBe("Archivo");
    expect(t("explorer.deleteRecoverable", { name: "uno.md" })).toBe("¿Eliminar «uno.md»? Podrás recuperarlo desde Cambios.");
    setLocale("de");
    expect(t("status.words", { count: 3 })).toBe("Wörter: 3");
  });

  it("picks singular or plural forms, with local number formats", () => {
    expect(tn("ai.issues", 1)).toBe("1 issue");
    expect(tn("ai.issues", 2500)).toBe("2,500 issues");
    setLocale("fr");
    expect(tn("lt.problems", 0)).toBe("0 problème"); // French: 0 is singular
    setLocale("de");
    expect(tn("forest.words", 2500)).toBe("2.500 Wörter");
  });

  it("follows the system language, falling back to English", () => {
    expect(localeFor("es-MX")).toBe("es");
    expect(localeFor("pt_BR")).toBe("pt");
    expect(localeFor("ja")).toBe("en");
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["gl-ES", "es-ES", "en"]);
    expect(systemLocale()).toBe("es");
    setLocale("auto");
    expect(getLocale()).toBe("es");
    expect(document.documentElement.lang).toBe("es");
  });

  it("tells listeners when the language changes, and saves the choice", () => {
    const seen: Locale[] = [];
    const off = onLocaleChange(l => seen.push(l));
    setUiLanguage("it");
    setUiLanguage("it");
    expect(seen).toEqual(["it"]);
    expect(getSettings().uiLanguage).toBe("it");
    off();
    resetSettings();
  });

  it("names languages in the interface language", () => {
    expect(languageName("pt-BR")).toBe("Brazilian Portuguese");
    setLocale("es");
    expect(languageName("de-DE")).toMatch(/^Alemán/);
  });

  it("speaks Basque", () => {
    expect(LOCALES.find(l => l.id === "eu")?.label).toBe("Euskara");
    expect(localeFor("eu-ES")).toBe("eu");
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["eu-ES", "es-ES"]);
    expect(systemLocale()).toBe("eu");
    setLocale("eu");
    expect(document.documentElement.lang).toBe("eu");
    expect(t("menu.file")).toBe("Fitxategia");
    expect(t("explorer.deleteRecoverable", { name: "bat.md" })).toBe("“bat.md” ezabatu? Aldaketak atalean berreskura dezakezu.");
    expect(tn("forest.words", 1)).toBe("Hitz 1");
    expect(tn("forest.words", 2500)).toBe("2.500 hitz");
    expect(languageName("eu")).toBe("Euskara");
    expect(languageName("en-GB")).toBe("Britainia Handiko ingelesa");
  });

  it("shows Flaire's history messages in the interface language", () => {
    setLocale("es");
    expect(displaySummary("Saved Chapters/one.md")).toBe("Guardado Chapters/one.md");
    expect(displaySummary("Renamed a.md to Chapters/b.md")).toBe("a.md renombrado a Chapters/b.md");
    expect(displaySummary("Started the book")).toBe("Libro empezado");
    expect(displaySummary("A message someone wrote")).toBe("A message someone wrote");
  });
});

describe("spelling and grammar in more languages", () => {
  it("has built-in dictionaries for English, Spanish, Basque and Dutch", () => {
    expect(SPELL_LANGUAGES.map(l => l.id)).toEqual(["en-US", "en-GB", "es", "eu", "nl"]);
    expect(spellLanguageFor("es-AR")).toBe("es");
    expect(spellLanguageFor("en-AU")).toBe("en-GB");
    expect(spellLanguageFor("nl-BE")).toBe("nl");
    expect(spellLanguageFor("de-DE")).toBeNull(); // LanguageTool covers German
    expect(spellLanguageFor("fr-FR")).toBeNull();
  });

  it("checks Spanish spelling, without English grammar rules", async () => {
    const speller = await loadDictionary("es");
    const text = "¿Dónde está la casa? —preguntó ella. El perro perro corría por el kampo.\n\nsin mayúscula al empezar.";
    const issues = checkText(text, speller, { language: "es" });
    expect(issues.map(i => [i.rule, i.actual])).toEqual([
      ["repeated-word", "perro perro"],
      ["spelling", "kampo"],
      ["capitalization", "sin"],
    ]);
    // Accents and ¿¡ are fine; "a"/"an" and "i" rules are English only
    expect(checkText("¡Hola! Luego, i a un árbol.", speller, { language: "es" }).filter(i => i.kind === "grammar")).toEqual([]);
  }, 30000);

  it("checks Dutch spelling", async () => {
    const speller = await loadDictionary("nl");
    const issues = checkText("De kinderen speelden in de tuin. Hun moeder kookte het eten in de keuken.", speller, { language: "nl" });
    expect(issues).toEqual([]);
    expect(checkText("De vuurtoren stond op de rots. Het licht draaide in de keukken.", speller, { language: "nl" }).map(i => i.actual)).toEqual(["keukken"]);
  }, 30000);

  it("translates the checker's messages", async () => {
    setLocale("fr");
    const issues = checkText("le chat.", null, { language: "fr" });
    expect(issues[0].message).toBe("Commencez la phrase par une majuscule");
  });

  it("lists every language LanguageTool checks, and only sends variants it accepts", async () => {
    expect(LT_LANGUAGES).toEqual(expect.arrayContaining(["auto", "fr", "it", "pt-PT", "pt-BR", "ca-ES", "gl-ES", "pl-PL", "ja-JP"]));
    const bodies: string[] = [];
    const fetchMock = async (_url: string, init: RequestInit) => {
      bodies.push(String(init.body));
      return new Response(JSON.stringify({ matches: [] }), { status: 200 });
    };
    const cfg = { url: "", username: "", apiKey: "", language: "auto" };
    await checkWithLanguageTool("Hola", { ...cfg, preferredVariant: "es" }, fetchMock as never);
    await checkWithLanguageTool("Hallo", { ...cfg, preferredVariant: "de-DE" }, fetchMock as never);
    expect(bodies[0]).not.toContain("preferredVariants");
    expect(bodies[1]).toContain("preferredVariants=de-DE");
  });
});
