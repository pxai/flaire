# Theme Provider

## Problem

The app needs light, dark, and system-following themes. Toggling themes must update the editor, toolbar, and all UI without page reload.

## Solution

A single module that manages theme state and applies it via a CSS class on `<html>`. CodeMirror theme updates are handled separately by reconfiguring the editor.

```typescript
// src/state/theme.ts

export type Theme = "light" | "dark" | "system";

let current: Theme = loadPreference();
let listeners: Array<() => void> = [];

function loadPreference(): Theme {
  const stored = localStorage.getItem("flaire-theme");
  if (stored === "light" || stored === "dark" || stored === "system") return stored;
  return "system";
}

export function getTheme(): Theme {
  return current;
}

export function getResolvedTheme(): "light" | "dark" {
  if (current === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return current;
}

export function setTheme(theme: Theme): void {
  current = theme;
  localStorage.setItem("flaire-theme", theme);
  applyTheme();
  for (const fn of listeners) fn();
}

export function onThemeChange(fn: () => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter(l => l !== fn); };
}

function applyTheme(): void {
  document.documentElement.setAttribute("data-theme", getResolvedTheme());
}

// Listen for system changes when in "system" mode
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (current === "system") applyTheme();
});

// Apply on load
applyTheme();
```

## CSS integration

```css
:root {
  --bg-color: #ffffff;
  --text-color: #1a1a1a;
}

[data-theme="dark"] {
  --bg-color: #1e1e1e;
  --text-color: #d4d4d4;
}
```

No more `@media (prefers-color-scheme: dark)` — the `data-theme` attribute is the single source of truth.

## Why this works

- **One source of truth** — `data-theme` attribute drives all styling
- **System-aware** — listens to OS changes when in "system" mode
- **Persistent** — `localStorage` survives app restarts
- **Testable** — `getTheme()`, `setTheme()`, `getResolvedTheme()` are pure functions on module state

## Anti-patterns

- Don't duplicate dark mode CSS in both `@media` queries and `[data-theme]` — pick `[data-theme]` and drop the media query
- Don't call `setTheme()` directly in component code — expose it through a toolbar button handler
- Don't store theme in a component's local state — it's app-wide state
