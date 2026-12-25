import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("../utils/system-fonts", () => ({
  listSystemFonts: () => Promise.resolve(["Avenir Next", "Palatino"]),
}));

import { openSettingsModal } from "../components/settings-modal";
import { openAppearanceModal } from "../components/appearance-modal";
import { getSettings, resetSettings, setFontFamily } from "../state/settings";

const css = (name: string) => document.documentElement.style.getPropertyValue(name);
const q = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

describe("appearance dialog", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSettings();
  });

  afterEach(() => {
    document.querySelectorAll(".modal-overlay").forEach(el => el.remove());
  });

  it("lists System plus every theme", () => {
    openAppearanceModal();
    const values = Array.from(q<HTMLSelectElement>("#setting-theme").options).map(o => o.value);
    expect(values).toEqual(expect.arrayContaining(["system", "light", "dark", "sepia"]));
    expect(q<HTMLSelectElement>("#setting-theme").value).toBe("light");
    expect(q<HTMLInputElement>("#setting-font-size").value).toBe("24");
  });

  it("previews changes and reverts on cancel", () => {
    openAppearanceModal();
    const theme = q<HTMLSelectElement>("#setting-theme");
    theme.value = "dark";
    theme.dispatchEvent(new Event("change"));
    const size = q<HTMLInputElement>("#setting-font-size");
    size.value = "30";
    size.dispatchEvent(new Event("input"));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(css("--editor-font-size")).toBe("30px");

    q<HTMLButtonElement>('[data-action="cancel"]').click();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(css("--editor-font-size")).toBe("24px");
    expect(getSettings().theme).toBe("light");
  });

  it("saves font family, size and background", () => {
    const onSaved = vi.fn();
    openAppearanceModal(onSaved);
    q<HTMLSelectElement>("#setting-font-family").value = "Georgia, 'Times New Roman', serif";
    q<HTMLInputElement>("#setting-font-size").value = "20";
    const bg = q<HTMLInputElement>("#setting-background");
    bg.value = "#eeeeee";
    bg.dispatchEvent(new Event("input"));

    q<HTMLButtonElement>('[data-action="save"]').click();
    const s = getSettings();
    expect(s.fontFamily).toBe("Georgia, 'Times New Roman', serif");
    expect(s.fontSize).toBe(20);
    expect(s.editorBackground).toBe("#eeeeee");
    expect(onSaved).toHaveBeenCalled();
  });

  it("keeps theme defaults when nothing changes", () => {
    openAppearanceModal();
    q<HTMLButtonElement>('[data-action="save"]').click();
    const s = getSettings();
    expect(s.fontSize).toBeNull();
    expect(s.fontFamily).toBeNull();
    expect(s.editorBackground).toBeNull();
  });

  it("saves page width, previewing it live, with the slider and the box in step", () => {
    openAppearanceModal();
    expect(q<HTMLInputElement>("#setting-page-width").value).toBe("70");
    const width = q<HTMLInputElement>("#setting-page-width");
    width.value = "80";
    width.dispatchEvent(new Event("input"));
    expect(css("--page-width")).toBe("80%");
    expect(q<HTMLInputElement>("#setting-page-width-range").value).toBe("80");
    q<HTMLButtonElement>('[data-action="save"]').click();
    expect(getSettings().pageWidth).toBe(80);
  });

  it("colours around the page come from swatches or the picker, and follow the page by default", () => {
    openAppearanceModal();
    expect(q<HTMLInputElement>("#setting-desk-default").checked).toBe(true);
    expect(document.documentElement.style.getPropertyValue("--desk-bg")).toBe("");
    q<HTMLButtonElement>('[data-swatch="desk"][data-value="#3b4048"]').click();
    expect(css("--desk-bg")).toBe("#3b4048");
    expect(q<HTMLInputElement>("#setting-desk-default").checked).toBe(false);
    q<HTMLButtonElement>('[data-swatch="page"][data-value="#ffffff"]').click();
    expect(css("--editor-bg")).toBe("#ffffff");
    q<HTMLButtonElement>('[data-action="save"]').click();
    expect(getSettings().deskBackground).toBe("#3b4048");
    expect(getSettings().editorBackground).toBe("#ffffff");
  });

  it("lists the computer's fonts and takes any font by name", async () => {
    openAppearanceModal();
    await vi.waitFor(() => expect(q("#setting-fonts-status").textContent).toBe("Fonts on this computer: 2"));
    const select = q<HTMLSelectElement>("#setting-font-family");
    const groups = Array.from(select.querySelectorAll("optgroup")).map(g => g.label);
    expect(groups).toEqual(["Book fonts", "On this computer"]);
    expect(Array.from(select.options).map(o => o.textContent)).toContain("Palatino");

    select.value = '"Palatino", serif';
    select.dispatchEvent(new Event("change"));
    expect(css("--editor-font-family")).toBe('"Palatino", serif');

    select.value = "__other__";
    select.dispatchEvent(new Event("change"));
    expect(q<HTMLElement>("#setting-font-other-row").hidden).toBe(false);
    const other = q<HTMLInputElement>("#setting-font-other");
    other.value = "Iowan Old Style";
    other.dispatchEvent(new Event("input"));
    q<HTMLButtonElement>('[data-action="save"]').click();
    expect(getSettings().fontFamily).toBe('"Iowan Old Style", serif');

    // Opening again shows the typed font
    openAppearanceModal();
    expect(q<HTMLSelectElement>("#setting-font-family").value).toBe("__other__");
    expect(q<HTMLInputElement>("#setting-font-other").value).toBe("Iowan Old Style");
  });

  it("theme defaults clears the colours and the font", () => {
    setFontFamily("Georgia, 'Times New Roman', serif");
    openAppearanceModal();
    q<HTMLButtonElement>('[data-swatch="desk"][data-value="#3b4048"]').click();
    q<HTMLButtonElement>('[data-action="reset"]').click();
    q<HTMLButtonElement>('[data-action="save"]').click();
    expect(getSettings()).toMatchObject({ fontFamily: null, deskBackground: null, editorBackground: null, fontSize: null });
  });
});

describe("settings dialog", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSettings();
  });
  afterEach(() => document.querySelectorAll(".modal-overlay").forEach(el => el.remove()));

  it("opens the appearance dialog, and still saves line numbers", () => {
    openSettingsModal();
    expect(document.querySelector("#setting-theme")).toBeNull();
    q<HTMLInputElement>("#setting-line-numbers").checked = true;
    q<HTMLButtonElement>('.settings-modal [data-action="save"]').click();
    expect(getSettings().showLineNumbers).toBe(true);

    openSettingsModal();
    q<HTMLButtonElement>('[data-action="open-appearance"]').click();
    expect(document.querySelector(".settings-modal")).toBeNull();
    expect(document.querySelector(".appearance-modal #setting-theme")).not.toBeNull();
  });
});
