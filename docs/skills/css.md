# CSS

## Role in Project
Styling for the entire frontend — editor chrome, toolbar, theming, and layout.

## Key Files
- `src/style.css` — global styles and CSS custom properties

## Architecture
Plain CSS (no preprocessors, no CSS-in-JS, no utility frameworks). All styles live in a single `src/style.css` imported by the TypeScript entry point.

## CSS Custom Properties (Design Tokens)
```css
:root {
  --bg-color: #ffffff;
  --text-color: #1a1a1a;
  --toolbar-bg: #f5f5f5;
  --toolbar-border: #e0e0e0;
  --font-family: system-ui, -apple-system, sans-serif;
  --editor-font-family: "SF Mono", "Fira Code", "Fira Mono", monospace;
  --editor-font-size: 14px;
}
```

## Dark Mode
```css
@media (prefers-color-scheme: dark) {
  :root {
    --bg-color: #1e1e1e;
    --text-color: #d4d4d4;
    --toolbar-bg: #252526;
    --toolbar-border: #3e3e3e;
  }
}
```
Dark mode follows the OS preference via `prefers-color-scheme`. A manual toggle can be added later by switching CSS classes.

## Layout
```css
#app {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.toolbar {
  flex-shrink: 0;
  border-bottom: 1px solid var(--toolbar-border);
}

.editor-container {
  flex: 1;
  overflow: auto;
}
```

## CodeMirror Integration
```css
.editor-container .cm-editor {
  height: 100%;
}

.editor-container .cm-editor .cm-scroller {
  overflow: auto;
}
```
CodeMirror's `.cm-editor` and `.cm-scroller` must expand to fill the container for a full-height editing experience.

## Toolbar Styling
```css
.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
}

.toolbar .word-count {
  margin-left: auto;
  font-size: 12px;
  color: #888;
}
```
The word count is pushed to the right with `margin-left: auto`.

## Conventions
- No class name conventions (BEM, SMACSS) required — simple selectors are sufficient
- Use CSS custom properties for colors and fonts (no hardcoded values)
- `box-sizing: border-box` is applied globally
- Minimal selectors, no unnecessary nesting
