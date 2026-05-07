# Module Singleton

## Problem

You need shared state that multiple components access, without a state management library.

## Solution

Export a plain object or module-level `let` variables through functions. No classes, no `new`, no `this`.

```typescript
// src/state/document.ts

let filePath: string | null = null;
let content: string = "";
let isDirty: boolean = false;
let listeners: Array<() => void> = [];

export function getFilePath(): string | null {
  return filePath;
}

export function getContent(): string {
  return content;
}

export function isDocumentDirty(): boolean {
  return isDirty;
}

export function setContent(newContent: string): void {
  content = newContent;
  isDirty = true;
  notify();
}

export function markSaved(path: string): void {
  filePath = path;
  isDirty = false;
  notify();
}

export function onChange(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter(l => l !== fn);
  };
}

function notify(): void {
  for (const fn of listeners) {
    fn();
  }
}
```

## Why this works

- **Testable** — import the functions, call them, assert results. No mocking needed.
- **Simple** — no decorators, providers, or context. Just variables and functions.
- **AI-friendly** — a flat list of exports, each doing one thing.
- **Tree-shakeable** — unused exports are removed by the bundler.

## When to use

When 3+ components need the same piece of state. For one-off local state, use a `let` in the component file instead.

## Anti-patterns

- Don't create a class with `get`/`set` methods — there's no `this` binding problem to solve
- Don't nest state objects — flat is easier to reset and serialize
- Don't use `Proxy` or `Object.defineProperty` — kills type inference
