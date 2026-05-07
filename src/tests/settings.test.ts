import { describe, it, expect, beforeEach } from "vitest";
import {
  getSettings,
  setTheme,
  setFontSize,
  setAutoSaveInterval,
  getResolvedTheme,
  Settings,
} from "../state/settings";

describe("settings state", () => {
  beforeEach(() => {
    localStorage.clear();
    window.matchMedia = () => ({ matches: false }) as MediaQueryList;
    setTheme("system");
    setFontSize(14);
    setAutoSaveInterval(0);
  });

  it("returns defaults", () => {
    const s = getSettings();
    expect(s.theme).toBe("system");
    expect(s.fontSize).toBe(14);
    expect(s.autoSaveInterval).toBe(0);
  });

  it("persists theme setting", () => {
    setTheme("dark");
    const s = getSettings();
    expect(s.theme).toBe("dark");
  });

  it("persists font size", () => {
    setFontSize(18);
    expect(getSettings().fontSize).toBe(18);
  });

  it("clamps font size", () => {
    setFontSize(5);
    expect(getSettings().fontSize).toBe(10);
    setFontSize(50);
    expect(getSettings().fontSize).toBe(36);
  });

  it("persists auto-save interval", () => {
    setAutoSaveInterval(30000);
    expect(getSettings().autoSaveInterval).toBe(30000);
  });

  it("persists across reload (localStorage)", () => {
    setTheme("light");
    setFontSize(20);

    // Simulate reload
    const stored = localStorage.getItem("flaire-settings");
    expect(stored).not.toBeNull();
    const parsed: Settings = JSON.parse(stored!);
    expect(parsed.theme).toBe("light");
    expect(parsed.fontSize).toBe(20);
  });

  it("resolves system theme to light when OS is light", () => {
    setTheme("system");
    window.matchMedia = () => ({ matches: false }) as MediaQueryList;
    expect(getResolvedTheme()).toBe("light");
  });

  it("resolves system theme to dark when OS is dark", () => {
    setTheme("system");
    window.matchMedia = () => ({ matches: true }) as MediaQueryList;
    expect(getResolvedTheme()).toBe("dark");
  });

  it("overrides OS theme when set explicitly", () => {
    setTheme("dark");
    window.matchMedia = () => ({ matches: false }) as MediaQueryList;
    expect(getResolvedTheme()).toBe("dark");
  });
});
