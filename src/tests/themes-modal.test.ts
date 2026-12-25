import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { openThemesModal } from "../components/themes-modal";
import { getSettings, setTheme, setEditorBackground } from "../state/settings";
import { THEMES } from "../themes";

const q = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const cards = (group: number) =>
  [...document.querySelectorAll(".themes-grid")[group].querySelectorAll<HTMLElement>(".theme-card")].map(c => c.dataset.themeId);

describe("Themes gallery", () => {
  beforeEach(() => {
    localStorage.clear();
    setTheme("light");
  });
  afterEach(() => {
    document.querySelectorAll(".modal-overlay").forEach(el => el.remove());
  });

  it("shows Follow system, then the light themes, then the dark ones", () => {
    openThemesModal();
    expect(cards(0)).toEqual(["system"]);
    expect(cards(1)).toEqual(THEMES.filter(t => t.type === "light").map(t => t.id));
    expect(cards(2)).toEqual(THEMES.filter(t => t.type === "dark").map(t => t.id));
    expect(cards(2)).toContain("dracula");
    expect(q('.theme-card[data-theme-id="light"]').getAttribute("aria-pressed")).toBe("true");
  });

  it("draws each preview in its theme's colours", () => {
    openThemesModal();
    const preview = q('.theme-card[data-theme-id="dracula"] .theme-preview');
    expect(preview.style.getPropertyValue("--tp-page")).toBe("#282a36");
    expect(preview.style.getPropertyValue("--tp-heading")).toBe("#bd93f9");
    expect(preview.textContent).toContain("Chapter One");
    expect(preview.querySelector("b")!.textContent).toBe("storm");
    // Themes without Markdown colours use the page text colour
    expect(q('.theme-card[data-theme-id="light"] .theme-preview').style.getPropertyValue("--tp-heading")).toBe("#3a3a3a");
  });

  it("applies a theme on click and keeps the gallery open", () => {
    const onChange = vi.fn();
    openThemesModal(onChange);
    q('.theme-card[data-theme-id="nord"]').click();
    expect(getSettings().theme).toBe("nord");
    expect(document.documentElement.getAttribute("data-theme-id")).toBe("nord");
    expect(document.documentElement.style.getPropertyValue("--md-heading")).toBe("#88c0d0");
    expect(document.documentElement.style.getPropertyValue("--accent-fg")).toBe("#2e3440");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(q('.theme-card[data-theme-id="nord"]').getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(q('.theme-card[data-theme-id="nord"]'));

    q('.theme-card[data-theme-id="light"]').click();
    expect(document.documentElement.style.getPropertyValue("--md-heading")).toBe("");
  });

  it("says when a theme will replace colours picked in Appearance", () => {
    openThemesModal();
    expect(q(".themes-reset-hint").hidden).toBe(true);
    document.querySelector(".modal-overlay")!.remove();
    setEditorBackground("#ffeedd");
    openThemesModal();
    expect(q(".themes-reset-hint").hidden).toBe(false);
    q('.theme-card[data-theme-id="dracula"]').click();
    expect(getSettings().editorBackground).toBeNull();
    expect(q(".themes-reset-hint").hidden).toBe(true);
  });

  it("closes with Done or Esc, and arrow keys move between cards", () => {
    openThemesModal();
    const first = q(".theme-card");
    first.focus();
    first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(document.activeElement).toBe(document.querySelectorAll(".theme-card")[1]);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.querySelector(".themes-modal")).toBeNull();
    openThemesModal();
    q('[data-action="done"]').click();
    expect(document.querySelector(".themes-modal")).toBeNull();
  });
});
