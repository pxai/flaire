# CodeMirror 6

## Role in Project
Core text editor engine — provides Markdown editing, syntax highlighting, search, undo/redo, and line numbers.

## Packages
| Package | Purpose |
|---------|---------|
| `codemirror` | Re-export of core modules |
| `@codemirror/state` | Editor state management |
| `@codemirror/view` | Editor DOM rendering |
| `@codemirror/commands` | Default keybindings, history |
| `@codemirror/lang-markdown` | Markdown syntax support |
| `@codemirror/language` | Syntax highlighting |
| `@codemirror/search` | Find/replace |

## Key Files
- `src/editor/editor.ts` — `createEditor()` factory function

## Editor Setup Pattern
```typescript
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { syntaxHighlighting, defaultHighlightStyle } from "@codemirror/language";

const state = EditorState.create({
  doc: initialContent,
  extensions: [
    lineNumbers(),
    history(),
    markdown(),
    syntaxHighlighting(defaultHighlightStyle),
    keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
    EditorView.lineWrapping,
  ],
});

const view = new EditorView({ state, parent: containerElement });
```

## Content API
```typescript
// Get content
view.state.doc.toString()

// Update content
view.dispatch({
  changes: { from: 0, to: view.state.doc.length, insert: "new text" }
});

// Listen for changes
EditorView.updateListener.of((update) => {
  if (update.docChanged) {
    const content = update.state.doc.toString();
  }
});
```

## Key Extensions
- `lineNumbers()` — gutter line numbers
- `history()` — undo/redo history
- `keymap.of([])` — keyboard shortcuts
- `EditorView.lineWrapping` — soft wrap long lines
- `highlightSelectionMatches()` — highlight all matches
- `markdown()` — Markdown syntax highlighting
- `syntaxHighlighting(defaultHighlightStyle)` — theme colors

## Testing with Mocks
Vitest can mock all `@codemirror/*` modules. Mock `EditorView` as a class that appends `.cm-editor` to the parent element. Mock `EditorState.create()` to return a state object with the expected `doc` property.

## Gotchas
- Imports from `@codemirror/view` not `codemirror` for `EditorView`
- The chunk size is ~500KB minified — expect Vite bundle warnings
- Mobile support is optional (`#[cfg_attr(mobile, ...)]` in Rust)
