# Editor Extension

## Problem

Adding features to CodeMirror (word count, auto-save, custom keybindings) by modifying `createEditor()` directly creates a monolithic function that's hard to test and reason about.

## Solution

Each feature is a function that takes an `EditorView` and returns a cleanup function. The `createEditor()` factory composes them.

```typescript
// src/editor/features/word-count.ts

import { EditorView } from "@codemirror/view";

export function attachWordCount(
  view: EditorView,
  onUpdate: (count: number) => void,
): () => void {
  const update = () => {
    const text = view.state.doc.toString();
    const count = text.trim() ? text.trim().split(/\s+/).length : 0;
    onUpdate(count);
  };

  update(); // initial count

  const listener = EditorView.updateListener.of((u) => {
    if (u.docChanged) update();
  });

  view.dispatch({ effects: attachListener(listener) });

  return () => {
    view.dispatch({ effects: detachListener(listener) });
  };
}
```

```typescript
// src/editor/features/auto-save.ts

import { EditorView } from "@codemirror/view";

export function attachAutoSave(
  view: EditorView,
  save: (content: string) => void,
  delayMs: number = 2000,
): () => void {
  let timer: ReturnType<typeof setTimeout>;

  const listener = EditorView.updateListener.of((u) => {
    if (u.docChanged) {
      clearTimeout(timer);
      timer = setTimeout(() => save(view.state.doc.toString()), delayMs);
    }
  });

  view.dispatch({ effects: attachListener(listener) });

  return () => {
    clearTimeout(timer);
    view.dispatch({ effects: detachListener(listener) });
  };
}
```

## Factory composition

```typescript
// src/editor/editor.ts

export function createEditor(config: EditorConfig): EditorView {
  const view = new EditorView({ state, parent: config.parent });

  const cleanups: Array<() => void> = [];

  if (config.onWordCount) {
    cleanups.push(attachWordCount(view, config.onWordCount));
  }
  if (config.onAutoSave) {
    cleanups.push(attachAutoSave(view, config.onAutoSave));
  }

  // Store cleanup for destroy
  view.dom.addEventListener("destroy", () => cleanups.forEach(fn => fn()));

  return view;
}
```

## Why this works

- **Testable** — each feature is a standalone function with explicit input/output
- **Composable** — add/remove features by including/excluding the function call
- **Clean lifecycle** — each feature returns a cleanup, no leaks
- **AI-friendly** — "add word count" means write one file, register it in the factory

## Anti-patterns

- Don't modify `createEditor()` directly to add features — extract a function
- Don't use global event listeners — always scope to the `EditorView` instance
- Don't forget to return a cleanup — orphaned listeners cause memory leaks in Tauri's long-running process
