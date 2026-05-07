# CSS Standards

## Architecture

Single file: `src/style.css`. No preprocessors, no CSS modules, no utility classes. CSS custom properties handle theming; cascade handles layout.

## Custom properties (theming)

```css
:root {
  --bg-color: #ffffff;
  --text-color: #1a1a1a;
  --toolbar-bg: #f5f5f5;
  --toolbar-border: #e0e0e0;
  --font-family: system-ui, -apple-system, sans-serif;
  --editor-font-family: "SF Mono", "Fira Code", monospace;
  --editor-font-size: 14px;
}

@media (prefers-color-scheme: dark) {
  :root { /* override colors, never fonts */ }
}
```

Rules for custom properties:
1. Prefix with the element or role: `--toolbar-`, `--editor-`, `--app-`
2. Never define a property without both light and dark values
3. Colors only. No custom properties for layout values (margin, padding)

## Layout

Full-viewport vertical flex layout:

```css
#app { display: flex; flex-direction: column; height: 100vh; }
.toolbar { flex-shrink: 0; }
.editor-container { flex: 1; overflow: auto; }
```

This gives the toolbar a fixed height and the editor all remaining space. Never use `calc()` for layout — flexbox handles it.

## CodeMirror integration

```css
.editor-container .cm-editor { height: 100%; }
.editor-container .cm-scroller { overflow: auto; }
```

These two rules are load-bearing. Without them, the editor collapses to 0 height. Never remove them.

## Naming

Class names in kebab-case, scoped by component:

```css
.toolbar { }
.toolbar button { }
.word-count { }
.editor-container { }
```

No BEM. No nested selectors deeper than 2 levels. No ID selectors except `#app`.

## Responsive and dark mode

Dark mode uses `prefers-color-scheme: dark`. A manual toggle (when added) should toggle a class on `<html>` and duplicate the dark block as `html.dark :root { ... }`.

## AI-specific rules

1. All new CSS goes in `src/style.css` — no per-component stylesheets
2. Never use `!important`
3. Never set `height: 100vh` on anything except `#app`
4. Custom properties must have both light and dark definitions committed in the same PR
