const STORAGE_KEY = "flaire-settings";

export type Theme = "system" | "light" | "dark";

export interface Settings {
  theme: Theme;
  fontSize: number;
  autoSaveInterval: number;
  aiUrl: string;
  aiKey: string;
}

const DEFAULTS: Settings = {
  theme: "system",
  fontSize: 14,
  autoSaveInterval: 0,
  aiUrl: "",
  aiKey: "",
};

const current: Settings = load();

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULTS, ...parsed };
    }
  } catch {
    // corrupted
  }
  return { ...DEFAULTS };
}

function save(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
}

export function getSettings(): Settings {
  return { ...current };
}

export function getResolvedTheme(): "light" | "dark" {
  if (current.theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return current.theme;
}

export function setTheme(theme: Theme): void {
  current.theme = theme;
  save();
  applyTheme();
}

export function setFontSize(size: number): void {
  current.fontSize = Math.max(10, Math.min(36, size));
  save();
}

export function setAutoSaveInterval(ms: number): void {
  current.autoSaveInterval = Math.max(0, ms);
  save();
}

export function setAiUrl(url: string): void {
  current.aiUrl = url;
  save();
}

export function setAiKey(key: string): void {
  current.aiKey = key;
  save();
}

export function applyTheme(): void {
  document.documentElement.setAttribute("data-theme", getResolvedTheme());
}

// Listen for system theme changes
if (typeof window !== "undefined" && window.matchMedia) {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (current.theme === "system") {
      applyTheme();
    }
  });
}

// Apply on load
applyTheme();
