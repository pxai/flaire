import { describe, it, expect } from "vitest";
import { THEMES, getTheme, getBuiltinTheme, normalizeTheme, MARKDOWN_COLOR_KEYS } from "../themes";

/** WCAG contrast ratio of two #rrggbb colours */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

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

  it("includes well-known code editor themes, light and dark", () => {
    const ids = THEMES.map(t => t.id);
    for (const id of ["solarized-light", "solarized-dark", "dracula", "nord", "gruvbox-dark", "gruvbox-light", "one-dark",
      "one-light", "monokai", "github-light", "github-dark", "tokyo-night", "catppuccin-latte", "catppuccin-mocha",
      "rose-pine", "rose-pine-dawn"]) expect(ids).toContain(id);
    expect(getTheme("dracula")).toMatchObject({ name: "Dracula", type: "dark" });
    expect(THEMES.filter(t => t.type === "light").length).toBeGreaterThanOrEqual(8);
    expect(THEMES.filter(t => t.type === "dark").length).toBeGreaterThanOrEqual(8);
  });

  it("every theme is readable: text, menus, text on the accent, Markdown colours", () => {
    for (const t of THEMES) {
      const c = t.colors;
      const six = (x: string) => x.length === 4 ? "#" + [...x.slice(1)].map(ch => ch + ch).join("") : x.slice(0, 7);
      expect(contrast(six(c.editorForeground), six(c.editorBackground)), `${t.id} page text`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(six(c.foreground), six(c.background)), `${t.id} interface text`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(six(c.foreground), six(c.toolbarBackground)), `${t.id} menu text`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(six(c.accentForeground), six(c.accent)), `${t.id} text on accent`).toBeGreaterThanOrEqual(4.5);
      for (const k of MARKDOWN_COLOR_KEYS) {
        const v = t.markdown[k];
        if (v) expect(contrast(six(v), six(c.editorBackground)), `${t.id} markdown.${k}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("theme ids match their file names and are unique", () => {
    const files = Object.keys(import.meta.glob("../themes/*.json")).map(f => f.replace(/^.*\/|\.json$/g, ""));
    expect(new Set(THEMES.map(t => t.id))).toEqual(new Set(files));
  });

  it("keeps Markdown colours to the theme that sets them", () => {
    const base = getBuiltinTheme("dark");
    const withMd = normalizeTheme({ id: "a", type: "dark", markdown: { heading: "#ff0000", link: "nope", other: "#000" } }, base)!;
    expect(withMd.markdown).toEqual({ heading: "#ff0000" });
    expect(normalizeTheme({ id: "b", type: "dark" }, withMd)!.markdown).toEqual({});
    expect(normalizeTheme({ id: "c" })!.colors.accentForeground).toBe("#ffffff");
  });

  it("task board colours, where a theme sets them, keep card text readable", () => {
    const withTasks = THEMES.filter(t => Object.keys(t.tasks).length);
    expect(withTasks.map(t => t.id)).toEqual(expect.arrayContaining(["dracula", "nord", "sepia", "solarized-light"]));
    for (const t of withTasks) {
      const card = t.tasks.card ?? t.colors.editorBackground;
      const text = t.tasks.cardText ?? t.colors.editorForeground;
      expect(contrast(text, card), `${t.id} card text`).toBeGreaterThanOrEqual(4.5);
      if (t.tasks.column) expect(contrast(t.colors.foreground, t.tasks.column), `${t.id} column title`).toBeGreaterThanOrEqual(4.5);
    }
    const parsed = normalizeTheme({ id: "x", tasks: { card: "#123456", accent: "red", other: "#000" } })!;
    expect(parsed.tasks).toEqual({ card: "#123456" });
    expect(normalizeTheme({ id: "y" })!.tasks).toEqual({});
  });

  it("rejects themes without an id", () => {
    expect(normalizeTheme({ name: "nope" })).toBeNull();
  });
});
