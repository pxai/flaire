import { describe, it, expect, beforeEach } from "vitest";
import {
  getSettings,
  setTheme,
  setFontSize,
  setFontFamily,
  setEditorBackground,
  setAutoSaveInterval,
  changeFontSize,
  toggleDarkTheme,
  getResolvedTheme,
  getActiveTheme,
  getResolvedFontSize,
  getResolvedFontFamily,
  getResolvedEditorBackground,
  reloadSettings,
  setShowLineNumbers,
  setPageWidth,
  resetSettings,
  applyTheme,
  Settings,
} from "../state/settings";
import { MIN_FONT_SIZE, MAX_FONT_SIZE } from "../themes/presets";

const DEFAULT_FONT = "'Libre Baskerville','EB Garamond', serif";
const css = (name: string) => document.documentElement.style.getPropertyValue(name);

describe("settings state", () => {
  beforeEach(() => {
    localStorage.clear();
    window.matchMedia = () => ({ matches: false, addEventListener: () => {} }) as unknown as MediaQueryList;
    resetSettings();
  });

  it("defaults to the light theme with Libre Baskerville 24px on ivory", () => {
    const s = getSettings();
    expect(s.theme).toBe("light");
    expect(getResolvedTheme()).toBe("light");
    expect(getResolvedFontSize()).toBe(24);
    expect(getResolvedFontFamily()).toBe(DEFAULT_FONT);
    expect(getResolvedEditorBackground().toLowerCase()).toBe("#fffff0");
    expect(s.autoSaveInterval).toBe(0);
  });

  it("applies the default theme as CSS variables", () => {
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(css("--editor-font-size")).toBe("24px");
    expect(css("--editor-font-family")).toBe(DEFAULT_FONT);
    expect(css("--editor-bg").toLowerCase()).toBe("#fffff0");
    expect(css("--editor-fg")).toBe(getActiveTheme().colors.editorForeground);
  });

  it("toggles between light and dark", () => {
    toggleDarkTheme();
    expect(getSettings().theme).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    toggleDarkTheme();
    expect(getSettings().theme).toBe("light");
  });

  it("toggling from a custom light-type theme goes to dark", () => {
    setTheme("sepia");
    expect(getResolvedTheme()).toBe("light");
    toggleDarkTheme();
    expect(getSettings().theme).toBe("dark");
  });

  it("persists font size and clamps it", () => {
    setFontSize(18);
    expect(getSettings().fontSize).toBe(18);
    expect(css("--editor-font-size")).toBe("18px");
    setFontSize(1);
    expect(getSettings().fontSize).toBe(MIN_FONT_SIZE);
    setFontSize(500);
    expect(getSettings().fontSize).toBe(MAX_FONT_SIZE);
  });

  it("increments font size from the theme default and resets", () => {
    changeFontSize(2);
    expect(getResolvedFontSize()).toBe(26);
    changeFontSize(-4);
    expect(getResolvedFontSize()).toBe(22);
    setFontSize(null);
    expect(getSettings().fontSize).toBeNull();
    expect(getResolvedFontSize()).toBe(24);
  });

  it("overrides font family", () => {
    setFontFamily("Georgia, serif");
    expect(getResolvedFontFamily()).toBe("Georgia, serif");
    expect(css("--editor-font-family")).toBe("Georgia, serif");
    setFontFamily(null);
    expect(getResolvedFontFamily()).toBe(DEFAULT_FONT);
  });

  it("overrides background color, and changing theme clears the override", () => {
    setEditorBackground("#f4ecd8");
    expect(css("--editor-bg")).toBe("#f4ecd8");
    setTheme("dark");
    expect(getSettings().editorBackground).toBeNull();
    expect(css("--editor-bg")).toBe(getActiveTheme().colors.editorBackground);
  });

  it("persists across restarts", () => {
    setTheme("dark");
    setFontSize(30);
    setFontFamily("Georgia, serif");
    setEditorBackground("#123456");

    const parsed: Settings = JSON.parse(localStorage.getItem("flaire-settings")!);
    expect(parsed.theme).toBe("dark");
    expect(parsed.fontSize).toBe(30);

    reloadSettings();
    const s = getSettings();
    expect(s.theme).toBe("dark");
    expect(s.fontSize).toBe(30);
    expect(s.fontFamily).toBe("Georgia, serif");
    expect(s.editorBackground).toBe("#123456");
    expect(css("--editor-bg")).toBe("#123456");
  });

  it("migrates the old 14px default to the theme default", () => {
    localStorage.setItem("flaire-settings", JSON.stringify({ theme: "system", fontSize: 14, autoSaveInterval: 0 }));
    reloadSettings();
    expect(getSettings().fontSize).toBeNull();
    expect(getResolvedFontSize()).toBe(24);
    expect(getSettings().theme).toBe("system");
  });

  it("keeps a customized font size during migration", () => {
    localStorage.setItem("flaire-settings", JSON.stringify({ fontSize: 18 }));
    reloadSettings();
    expect(getSettings().fontSize).toBe(18);
  });

  it("falls back to light for an unknown theme id", () => {
    setTheme("does-not-exist");
    expect(getActiveTheme().id).toBe("light");
  });

  it("previews without persisting", () => {
    applyTheme({ theme: "dark", fontSize: 40 });
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(css("--editor-font-size")).toBe("40px");
    expect(getSettings().theme).toBe("light");
    applyTheme();
    expect(css("--editor-font-size")).toBe("24px");
  });

  it("persists auto-save interval", () => {
    setAutoSaveInterval(30000);
    expect(getSettings().autoSaveInterval).toBe(30000);
  });

  it("resolves system theme from the OS preference", () => {
    setTheme("system");
    expect(getResolvedTheme()).toBe("light");
    window.matchMedia = () => ({ matches: true }) as MediaQueryList;
    expect(getResolvedTheme()).toBe("dark");
  });

  it("overrides OS theme when set explicitly", () => {
    setTheme("light");
    window.matchMedia = () => ({ matches: true }) as MediaQueryList;
    expect(getResolvedTheme()).toBe("light");
  });

  it("hides line numbers by default and persists the toggle", () => {
    expect(getSettings().showLineNumbers).toBe(false);
    setShowLineNumbers(true);
    reloadSettings();
    expect(getSettings().showLineNumbers).toBe(true);
  });

  it("defaults page width to 70% and applies it", () => {
    expect(getSettings().pageWidth).toBe(70);
    expect(css("--page-width")).toBe("70%");
    expect(document.documentElement.hasAttribute("data-full-width")).toBe(false);
  });

  it("sets, clamps and persists page width", () => {
    setPageWidth(85);
    expect(css("--page-width")).toBe("85%");
    reloadSettings();
    expect(getSettings().pageWidth).toBe(85);
    setPageWidth(5);
    expect(getSettings().pageWidth).toBe(30);
    setPageWidth(150);
    expect(getSettings().pageWidth).toBe(100);
    expect(document.documentElement.hasAttribute("data-full-width")).toBe(true);
  });
});
