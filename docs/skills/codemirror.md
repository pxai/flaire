# CodeMirror Standards

## Single editor instance

The app has exactly one CodeMirror editor. The `createEditor()` factory in `src/editor/editor.ts` is the only place `EditorState` and `EditorView` are constructed. Components read content via `view.state.doc.toString()`, never by reaching into internals.

## Extension composition

Extensions go in this order inside `EditorState.create()`:

```typescript
extensions: [
  // 1. Core behavior
  lineNumbers(),
  EditorView.lineWrapping,

  // 2. Language support
  markdown(),
  syntaxHighlighting(defaultHighlightStyle),

  // 3. Interactions
  history(),
  keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),

  // 4. App-specific listeners
  EditorView.updateListener.of((update) => { ... }),
]
```

Never put app logic (onChange handlers, word count updates) inside extension definitions. Wire those via the `onChange` callback passed to `createEditor()`.

## Content API

| Operation | Code |
|-----------|------|
| Read all | `view.state.doc.toString()` |
| Replace all | `view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }})` |
| Get selection | `view.state.selection.main` |
| Undo/redo | Built-in via `history()` extension |

## Markdown support

Use `@codemirror/lang-markdown` only. No additional Markdown plugins (GFM tables, task lists) until a user story requires them.

## Styling the editor

Control editor appearance through CSS targeting `.cm-editor` and `.cm-scroller` inside `.editor-container`. Never set styles via CodeMirror theme extensions — keep styling in `src/style.css`.

```css
.editor-container .cm-editor { height: 100%; }
.editor-container .cm-scroller { overflow: auto; }
```

## Testing

Mock all `@codemirror/*` imports in tests. See `testing.md` for the mock pattern.

## AI-specific rules

1. Never destructure `EditorView` internals — use the public API only
2. When adding a feature like word count or line highlight, write it as a separate function that reads from the editor state — don't modify `createEditor()` directly
3. The `.cm-editor` DOM element is owned by CodeMirror — never append children to it
