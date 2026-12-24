# Editor themes

Every `*.json` file in this directory is loaded automatically at build time
(see `index.ts`) and shows up in **View → Themes** and in **Settings → Appearance**.

## Adding a theme

Create `my-theme.json`:

```json
{
  "id": "my-theme",
  "name": "My Theme",
  "type": "light",
  "editor": {
    "fontFamily": "'Libre Baskerville','EB Garamond', serif",
    "fontSize": 24
  },
  "colors": {
    "background": "#ffffff",
    "foreground": "#222222",
    "toolbarBackground": "#f5f5f5",
    "toolbarBorder": "#e0e0e0",
    "accent": "#4a90d9",
    "editorBackground": "#ffffff",
    "editorForeground": "#222222",
    "cursor": "#222222",
    "selection": "#d7e4f5",
    "gutterBackground": "#ffffff",
    "gutterForeground": "#aaaaaa"
  }
}
```

- `id` must be unique; `light` and `dark` are reserved for the built-ins used by
  **View → Toggle Dark Theme**.
- `type` (`light` | `dark`) sets `data-theme` on `<html>`, which other styles can key off.
- `editor` and any missing `colors` fall back to the built-in theme of the same `type`.
- Font size and font family chosen by the user (View menu / Settings) override the theme's
  `editor` values. A background picked from the View menu overrides `editorBackground`
  until the theme is changed.

The editor is drawn as a centered page (View → Page Width, default 70%) on a "desk"
that is a darker mix of `editorBackground`, so themes don't need a separate color for it.
