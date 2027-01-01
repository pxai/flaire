import { setLocale, LOCALES, type Locale } from "../i18n";
import { spellLanguageFor } from "../spellcheck/dictionary";

export type UiLanguage = Locale | "auto";
import { THEMES, getTheme, getBuiltinTheme, MARKDOWN_COLOR_KEYS, TASK_COLOR_KEYS, type EditorTheme, type ThemeType } from "../themes";
import type { SpellLanguage } from "../spellcheck/dictionary";
import { MIN_FONT_SIZE, MAX_FONT_SIZE, MIN_PAGE_WIDTH, MAX_PAGE_WIDTH, DEFAULT_PAGE_WIDTH } from "../themes/presets";

const STORAGE_KEY = "flaire-settings";
const SETTINGS_VERSION = 2;

/** "system" follows the OS light/dark preference; anything else is a theme id from src/themes. */
export type Theme = "system" | string;

export interface Settings {
  version: number;
  theme: Theme;
  /** null = use the active theme's font size */
  fontSize: number | null;
  /** null = use the active theme's font family */
  fontFamily: string | null;
  /** Page colour; null = use the active theme's editor background */
  editorBackground: string | null;
  /** Colour around the page; null = a shade of the page colour */
  deskBackground: string | null;
  /** Show the format bar (headings, bold, italic) on the menu bar */
  formatBar: boolean;
  /** Add the advanced buttons (quote, lists, link…) to the format bar */
  advancedFormat: boolean;
  /** Show the Markdown source instead of the formatted text */
  markdownSource: boolean;
  showLineNumbers: boolean;
  /** Underline spelling and grammar problems */
  spellcheck: boolean;
  spellLanguage: SpellLanguage;
  /** Page width as a percentage of the editor area; 100 = full width */
  pageWidth: number;
  autoSaveInterval: number;
  aiUrl: string;
  aiKey: string;
  /** Empty = the provider's default model (only Anthropic has one) */
  aiModel: string;
  /** Check with LanguageTool instead of the built-in checker */
  ltEnabled: boolean;
  /** Empty = languagetool.org */
  ltUrl: string;
  ltUsername: string;
  ltApiKey: string;
  /** LanguageTool language code or "auto" */
  ltLanguage: string;
  /** Keep a git history of book projects, committed on every save, rename and delete */
  historyEnabled: boolean;
  /** Username and token for each git remote, by its address (kept here, not in the book folder) */
  gitCredentials: Record<string, { username: string; token: string }>;
  /** Interface language, or "auto" for the system's */
  uiLanguage: UiLanguage;
  /** Length of a pomodoro in minutes */
  pomodoroMinutes: number;
  /** Show the Writing Forest when the app opens (once there is something to show) */
  forestOnStart: boolean;
}

const DEFAULTS: Settings = {
  version: SETTINGS_VERSION,
  theme: "light",
  fontSize: null,
  fontFamily: null,
  editorBackground: null,
  deskBackground: null,
  formatBar: true,
  advancedFormat: false,
  markdownSource: false,
  showLineNumbers: false,
  spellcheck: true,
  // The system's language when there is a built-in dictionary for it
  spellLanguage: typeof navigator === "undefined" ? "en-US" : spellLanguageFor(navigator.language ?? "") ?? "en-US",
  pageWidth: DEFAULT_PAGE_WIDTH,
  autoSaveInterval: 0,
  aiUrl: "",
  aiKey: "",
  aiModel: "",
  ltEnabled: false,
  ltUrl: "",
  ltUsername: "",
  ltApiKey: "",
  ltLanguage: "auto",
  historyEnabled: true,
  gitCredentials: {},
  uiLanguage: "auto",
  pomodoroMinutes: 25,
  forestOnStart: true,
};

let current: Settings = load();
setLocale(current.uiLanguage);

function migrate(parsed: Partial<Settings>): Partial<Settings> {
  if (!parsed.version || parsed.version < 2) {
    // v1 stored a hard-coded 14px default; let the theme default (24px) apply instead.
    if (parsed.fontSize === 14) parsed.fontSize = null;
    parsed.version = SETTINGS_VERSION;
  }
  return parsed;
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return { ...DEFAULTS, ...migrate(JSON.parse(raw)) };
    }
  } catch {
    // corrupted
  }
  return { ...DEFAULTS };
}

function save(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
}

/** Re-read settings from storage (used by tests to simulate an app restart). */
export function reloadSettings(): void {
  current = load();
  setLocale(current.uiLanguage);
  applyTheme();
}

export function resetSettings(): void {
  current = { ...DEFAULTS };
  save();
  setLocale(current.uiLanguage);
  applyTheme();
}

export function getSettings(): Settings {
  return { ...current };
}

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia
    && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function themeFor(id: Theme): EditorTheme {
  if (id === "system") return getBuiltinTheme(systemPrefersDark() ? "dark" : "light");
  return getTheme(id) ?? getBuiltinTheme("light");
}

export function getActiveTheme(): EditorTheme {
  return themeFor(current.theme);
}

export function getResolvedTheme(): ThemeType {
  return getActiveTheme().type;
}

export function getAvailableThemes(): EditorTheme[] {
  return THEMES;
}

export function getResolvedFontSize(s: Settings = current): number {
  return s.fontSize ?? themeFor(s.theme).editor.fontSize;
}

export function getResolvedFontFamily(s: Settings = current): string {
  return s.fontFamily ?? themeFor(s.theme).editor.fontFamily;
}

export function getResolvedEditorBackground(s: Settings = current): string {
  return s.editorBackground ?? themeFor(s.theme).colors.editorBackground;
}

/** Switching theme drops any colour overrides so text stays readable. */
export function setTheme(theme: Theme): void {
  current.theme = theme;
  current.editorBackground = null;
  current.deskBackground = null;
  save();
  applyTheme();
}

/** Toggle between the built-in light and dark themes. */
export function toggleDarkTheme(): void {
  setTheme(getResolvedTheme() === "dark" ? "light" : "dark");
}

export function clampFontSize(size: number): number {
  return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round(size)));
}

export function setFontSize(size: number | null): void {
  current.fontSize = size === null || Number.isNaN(size) ? null : clampFontSize(size);
  save();
  applyTheme();
}

export function changeFontSize(delta: number): void {
  setFontSize(getResolvedFontSize() + delta);
}

export function setFontFamily(family: string | null): void {
  current.fontFamily = family && family.trim() ? family : null;
  save();
  applyTheme();
}

export function setEditorBackground(color: string | null): void {
  current.editorBackground = color && color.trim() ? color : null;
  save();
  applyTheme();
}

export function setDeskBackground(color: string | null): void {
  current.deskBackground = color && color.trim() ? color : null;
  save();
  applyTheme();
}

export function setFormatBar(visible: boolean): void {
  current.formatBar = visible;
  save();
}

export function setAdvancedFormat(on: boolean): void {
  current.advancedFormat = on;
  save();
}

export function setMarkdownSource(on: boolean): void {
  current.markdownSource = on;
  save();
}

export function setShowLineNumbers(visible: boolean): void {
  current.showLineNumbers = visible;
  save();
}

export function setPomodoroMinutes(minutes: number): void {
  current.pomodoroMinutes = Number.isFinite(minutes) ? Math.min(180, Math.max(1, Math.round(minutes))) : 25;
  save();
}

export function setForestOnStart(show: boolean): void {
  current.forestOnStart = show;
  save();
}

export function setUiLanguage(language: UiLanguage): void {
  current.uiLanguage = language === "auto" || LOCALES.some(l => l.id === language) ? language : "auto";
  save();
  setLocale(current.uiLanguage);
}

export function setHistoryEnabled(enabled: boolean): void {
  current.historyEnabled = enabled;
  save();
}

export function setSpellcheck(enabled: boolean): void {
  current.spellcheck = enabled;
  save();
}

export function setSpellLanguage(language: SpellLanguage): void {
  current.spellLanguage = language;
  save();
}

export function clampPageWidth(percent: number): number {
  return Math.max(MIN_PAGE_WIDTH, Math.min(MAX_PAGE_WIDTH, Math.round(percent)));
}

export function setPageWidth(percent: number): void {
  current.pageWidth = Number.isNaN(percent) ? DEFAULT_PAGE_WIDTH : clampPageWidth(percent);
  save();
  applyTheme();
}

export function setAutoSaveInterval(ms: number): void {
  current.autoSaveInterval = Math.max(0, ms);
  save();
}

export function setAiUrl(url: string): void {
  current.aiUrl = url;
  save();
}

export function setLanguageTool(enabled: boolean): void {
  current.ltEnabled = enabled;
  save();
}

export function setLanguageToolConfig(cfg: { url: string; username: string; apiKey: string; language: string }): void {
  current.ltUrl = cfg.url.trim();
  current.ltUsername = cfg.username.trim();
  current.ltApiKey = cfg.apiKey.trim();
  current.ltLanguage = cfg.language || "auto";
  save();
}

/** Remember the username and token for a git remote; null forgets them. */
export function setGitCredentials(url: string, creds: { username: string; token: string } | null): void {
  const all = { ...current.gitCredentials };
  const key = url.trim();
  if (creds && (creds.username.trim() || creds.token)) all[key] = { username: creds.username.trim(), token: creds.token };
  else delete all[key];
  current.gitCredentials = all;
  save();
}

export function getGitCredentials(url: string): { username: string; token: string } {
  return current.gitCredentials?.[url.trim()] ?? { username: "", token: "" };
}

export function setAiModel(model: string): void {
  current.aiModel = model.trim();
  save();
}

export function setAiKey(key: string): void {
  current.aiKey = key;
  save();
}

/**
 * Apply the active theme and appearance overrides to the document as CSS variables.
 * Pass `preview` to show unsaved values (e.g. from the settings dialog) without persisting.
 */
export function applyTheme(preview: Partial<Settings> = {}): void {
  if (typeof document === "undefined") return;
  const s: Settings = { ...current, ...preview };
  const theme = themeFor(s.theme);
  const c = theme.colors;
  const root = document.documentElement;

  root.setAttribute("data-theme", theme.type);
  root.setAttribute("data-theme-id", theme.id);
  root.toggleAttribute("data-full-width", clampPageWidth(s.pageWidth) >= MAX_PAGE_WIDTH);

  const vars: Record<string, string> = {
    "--bg-color": c.background,
    "--text-color": c.foreground,
    "--toolbar-bg": c.toolbarBackground,
    "--toolbar-border": c.toolbarBorder,
    "--accent-color": c.accent,
    "--accent-fg": c.accentForeground,
    "--editor-bg": getResolvedEditorBackground(s),
    "--editor-fg": c.editorForeground,
    "--editor-cursor": c.cursor,
    "--editor-selection": c.selection,
    "--gutter-bg": s.editorBackground ?? c.gutterBackground,
    "--gutter-fg": c.gutterForeground,
    "--editor-font-family": getResolvedFontFamily(s),
    "--editor-font-size": `${getResolvedFontSize(s)}px`,
    "--page-width": `${clampPageWidth(s.pageWidth)}%`,
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  // Formatted Markdown in the theme's colours; unset ones fall back in the stylesheet
  for (const k of MARKDOWN_COLOR_KEYS) {
    const v = theme.markdown[k];
    if (v) root.style.setProperty(`--md-${k}`, v);
    else root.style.removeProperty(`--md-${k}`);
  }
  // The task board in the theme's colours; unset ones are shades from the stylesheet
  const taskVars: Record<string, string> = { board: "--tasks-board", column: "--tasks-column", card: "--tasks-card", cardText: "--tasks-card-fg", accent: "--tasks-accent" };
  for (const k of TASK_COLOR_KEYS) {
    const v = theme.tasks[k];
    if (v) root.style.setProperty(taskVars[k], v);
    else root.style.removeProperty(taskVars[k]);
  }
  // Around the page: the chosen colour, or (unset) a shade of the page from the stylesheet
  if (s.deskBackground) root.style.setProperty("--desk-bg", s.deskBackground);
  else root.style.removeProperty("--desk-bg");
}

// Listen for system theme changes
if (typeof window !== "undefined" && window.matchMedia) {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
    if (current.theme === "system") {
      applyTheme();
    }
  });
}

// Apply on load
applyTheme();
