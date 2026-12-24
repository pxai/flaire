import { describe, it, expect } from "vitest";
import { THEMES, getTheme, getBuiltinTheme, normalizeTheme } from "../themes";

describe("theme registry (src/themes)", () => {
  it("loads every JSON theme in the directory, built-ins first", () => {
    const ids = THEMES.map(t => t.id);
    expect(ids.slice(0, 2)).toEqual(["light", "dark"]);
    expect(ids).toContain("sepia");
  });

  it("light theme matches the US-014 defaults", () => {
    const light = getBuiltinTheme("light");
    expect(light.type).toBe("light");
    expect(light.editor.fontFamily).toBe("'Libre Baskerville','EB Garamond', serif");
    expect(light.editor.fontSize).toBe(24);
    expect(light.colors.editorBackground.toLowerCase()).toBe("#fffff0"); // ivory
  });

  it("dark theme is dark", () => {
    expect(getTheme("dark")?.type).toBe("dark");
  });

  it("every theme has a complete color set", () => {
    const keys = Object.keys(getBuiltinTheme("light").colors);
    for (const t of THEMES) {
      for (const k of keys) {
        expect(t.colors[k as keyof typeof t.colors], `${t.id}.${k}`).toMatch(/^#[0-9a-f]{3,8}$/i);
      }
    }
  });

  it("normalizes partial themes from a base", () => {
    const base = getBuiltinTheme("dark");
    const t = normalizeTheme({ id: "x", type: "dark", colors: { accent: "#ff0000" } }, base)!;
    expect(t.name).toBe("x");
    expect(t.colors.accent).toBe("#ff0000");
    expect(t.colors.editorBackground).toBe(base.colors.editorBackground);
    expect(t.editor.fontSize).toBe(base.editor.fontSize);
  });

  it("rejects themes without an id", () => {
    expect(normalizeTheme({ name: "nope" })).toBeNull();
  });
});
