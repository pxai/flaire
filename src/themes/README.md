# Editor themes

Every `*.json` file in this directory is loaded automatically at build time
(see `index.ts`) and shows up in **View → Themes…** (a gallery of previews, light themes
first, then dark) and in **View → Appearance…**.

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
    "accent": "#3574c0",
    "accentForeground": "#ffffff",
    "editorBackground": "#ffffff",
    "editorForeground": "#222222",
    "cursor": "#222222",
    "selection": "#d7e4f5",
    "gutterBackground": "#ffffff",
    "gutterForeground": "#aaaaaa"
  },
  "markdown": {
    "heading": "#0550ae",
    "strong": "#222222",
    "emphasis": "#222222",
    "link": "#0969da",
    "code": "#953800",
    "quote": "#59636e"
  }
}
```

- `id` must be unique; `light` and `dark` are reserved for the built-ins used by
  **View → Toggle Dark Theme**.
- `type` (`light` | `dark`) sets `data-theme` on `<html>`, which other styles can key off.
- `editor` and any missing `colors` fall back to the built-in theme of the same `type`.
- `accentForeground` is the text drawn on `accent` (menu highlight, buttons, the demo banner);
  it defaults to white. Use a dark one when the accent is light.
- `markdown` colours the formatted text. Every key is optional and, unlike `colors`, is not
  taken from the built-in theme: leave one out and that text keeps the page colour (links: the
  accent).
- `src/tests/themes.test.ts` checks every theme is readable (WCAG contrast): 4.5:1 for page
  text, interface text and text on the accent, 3:1 for the `markdown` colours.

## Themes from code editors

Solarized, Dracula, Nord, Gruvbox, One Dark/Light, Monokai, GitHub, Tokyo Night, Catppuccin
and Rosé Pine follow their published palettes (all MIT-licensed or public). A few colours are
a shade darker than the original where it was needed to pass the contrast check.
- Font size and font family chosen by the user (View menu / Settings) override the theme's
  `editor` values. A background picked from the View menu overrides `editorBackground`
  until the theme is changed.

The editor is drawn as a centered page (View → Page Width, default 70%) on a "desk"
that is a darker mix of `editorBackground`, so themes don't need a separate color for it.
