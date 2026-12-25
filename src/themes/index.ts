export type ThemeType = "light" | "dark";

export interface ThemeColors {
  background: string;
  foreground: string;
  toolbarBackground: string;
  toolbarBorder: string;
  accent: string;
  /** Text on the accent colour (menu highlight, buttons); default white */
  accentForeground: string;
  editorBackground: string;
  editorForeground: string;
  cursor: string;
  selection: string;
  gutterBackground: string;
  gutterForeground: string;
}

/**
 * Colours for the formatted Markdown, as in the code editor the theme comes from. Each is
 * optional and is not taken from the built-in theme: unset, the text keeps the page's colour
 * (links: the accent).
 */
export interface MarkdownColors {
  heading?: string;
  strong?: string;
  emphasis?: string;
  link?: string;
  code?: string;
  quote?: string;
}

export const MARKDOWN_COLOR_KEYS: (keyof MarkdownColors)[] = ["heading", "strong", "emphasis", "link", "code", "quote"];

/**
 * Colours for the task board (Tools → Tasks…). Each is optional: unset, the board takes shades
 * of the theme's page, text and accent colours.
 */
export interface TaskColors {
  /** Behind the columns */
  board?: string;
  column?: string;
  card?: string;
  cardText?: string;
  /** Progress bars and the drop marker */
  accent?: string;
}

export const TASK_COLOR_KEYS: (keyof TaskColors)[] = ["board", "column", "card", "cardText", "accent"];

export interface EditorTheme {
  id: string;
  name: string;
  type: ThemeType;
  editor: { fontFamily: string; fontSize: number };
  colors: ThemeColors;
  markdown: MarkdownColors;
  tasks: TaskColors;
}

type RawTheme = Partial<Omit<EditorTheme, "editor" | "colors" | "markdown" | "tasks">> & {
  tasks?: Record<string, unknown>;
  editor?: Partial<EditorTheme["editor"]>;
  colors?: Partial<ThemeColors>;
  markdown?: Record<string, unknown>;
};

const isColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v);

const modules = import.meta.glob<RawTheme>("./*.json", { eager: true, import: "default" });

const BUILTIN_IDS: Record<ThemeType, string> = { light: "light", dark: "dark" };

export function normalizeTheme(raw: RawTheme, base?: EditorTheme): EditorTheme | null {
  if (!raw || typeof raw.id !== "string" || !raw.id) return null;
  const type: ThemeType = raw.type === "dark" ? "dark" : "light";
  const fallback = base ?? null;
  const colors = { accentForeground: "#ffffff", ...(fallback?.colors ?? {}), ...(raw.colors ?? {}) } as ThemeColors;
  const markdown: MarkdownColors = {};
  for (const k of MARKDOWN_COLOR_KEYS) if (isColor(raw.markdown?.[k])) markdown[k] = raw.markdown![k] as string;
  const tasks: TaskColors = {};
  for (const k of TASK_COLOR_KEYS) if (isColor(raw.tasks?.[k])) tasks[k] = raw.tasks![k] as string;
  const editor = { ...(fallback?.editor ?? {}), ...(raw.editor ?? {}) } as EditorTheme["editor"];
  return {
    id: raw.id,
    name: typeof raw.name === "string" && raw.name ? raw.name : raw.id,
    type,
    editor,
    colors,
    markdown,
    tasks,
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
