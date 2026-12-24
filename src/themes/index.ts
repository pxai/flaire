export type ThemeType = "light" | "dark";

export interface ThemeColors {
  background: string;
  foreground: string;
  toolbarBackground: string;
  toolbarBorder: string;
  accent: string;
  editorBackground: string;
  editorForeground: string;
  cursor: string;
  selection: string;
  gutterBackground: string;
  gutterForeground: string;
}

export interface EditorTheme {
  id: string;
  name: string;
  type: ThemeType;
  editor: { fontFamily: string; fontSize: number };
  colors: ThemeColors;
}

type RawTheme = Partial<Omit<EditorTheme, "editor" | "colors">> & {
  editor?: Partial<EditorTheme["editor"]>;
  colors?: Partial<ThemeColors>;
};

const modules = import.meta.glob<RawTheme>("./*.json", { eager: true, import: "default" });

const BUILTIN_IDS: Record<ThemeType, string> = { light: "light", dark: "dark" };

export function normalizeTheme(raw: RawTheme, base?: EditorTheme): EditorTheme | null {
  if (!raw || typeof raw.id !== "string" || !raw.id) return null;
  const type: ThemeType = raw.type === "dark" ? "dark" : "light";
  const fallback = base ?? null;
  const colors = { ...(fallback?.colors ?? {}), ...(raw.colors ?? {}) } as ThemeColors;
  const editor = { ...(fallback?.editor ?? {}), ...(raw.editor ?? {}) } as EditorTheme["editor"];
  return {
    id: raw.id,
    name: typeof raw.name === "string" && raw.name ? raw.name : raw.id,
    type,
    editor,
    colors,
  };
}

function loadThemes(): EditorTheme[] {
  const raws = Object.values(modules);
  const builtins: Partial<Record<ThemeType, EditorTheme>> = {};
  for (const type of ["light", "dark"] as ThemeType[]) {
    const raw = raws.find(r => r.id === BUILTIN_IDS[type]);
    const t = raw ? normalizeTheme(raw) : null;
    if (t) builtins[type] = t;
  }

  const themes: EditorTheme[] = [];
  for (const raw of raws) {
    const type: ThemeType = raw.type === "dark" ? "dark" : "light";
    const t = normalizeTheme(raw, builtins[type]);
    if (t && !themes.some(x => x.id === t.id)) themes.push(t);
  }

  // Built-ins first (light, dark), then alphabetical by name
  const rank = (t: EditorTheme) => (t.id === "light" ? 0 : t.id === "dark" ? 1 : 2);
  themes.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return themes;
}

export const THEMES: EditorTheme[] = loadThemes();

export function getTheme(id: string): EditorTheme | undefined {
  return THEMES.find(t => t.id === id);
}

export function getBuiltinTheme(type: ThemeType): EditorTheme {
  return getTheme(BUILTIN_IDS[type]) ?? THEMES[0];
}
