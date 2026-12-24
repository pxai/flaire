import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { openSettingsModal } from "../components/settings-modal";
import { getSettings, resetSettings } from "../state/settings";

const css = (name: string) => document.documentElement.style.getPropertyValue(name);
const q = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

describe("settings modal appearance", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSettings();
  });

  afterEach(() => {
    document.querySelectorAll(".modal-overlay").forEach(el => el.remove());
  });

  it("lists System plus every theme", () => {
    openSettingsModal();
    const values = Array.from(q<HTMLSelectElement>("#setting-theme").options).map(o => o.value);
    expect(values).toEqual(expect.arrayContaining(["system", "light", "dark", "sepia"]));
    expect(q<HTMLSelectElement>("#setting-theme").value).toBe("light");
    expect(q<HTMLInputElement>("#setting-font-size").value).toBe("24");
  });

  it("previews changes and reverts on cancel", () => {
    openSettingsModal();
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
    openSettingsModal(onSaved);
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
    openSettingsModal();
    q<HTMLButtonElement>('[data-action="save"]').click();
    const s = getSettings();
    expect(s.fontSize).toBeNull();
    expect(s.fontFamily).toBeNull();
    expect(s.editorBackground).toBeNull();
  });

  it("saves page width and line numbers, previewing page width live", () => {
    openSettingsModal();
    expect(q<HTMLInputElement>("#setting-page-width").value).toBe("70");
    expect(q<HTMLInputElement>("#setting-line-numbers").checked).toBe(false);
    const width = q<HTMLInputElement>("#setting-page-width");
    width.value = "80";
    width.dispatchEvent(new Event("input"));
    expect(css("--page-width")).toBe("80%");
    q<HTMLInputElement>("#setting-line-numbers").checked = true;
    q<HTMLButtonElement>('[data-action="save"]').click();
    expect(getSettings().pageWidth).toBe(80);
    expect(getSettings().showLineNumbers).toBe(true);
  });
});
