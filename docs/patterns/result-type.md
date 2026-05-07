# Result Type

## Problem

Functions that can fail return `null`, throw exceptions, or use try/catch sprawl. Callers don't know if they need to handle errors.

## Solution

A discriminated union: every operation returns `{ ok: true, value: T }` or `{ ok: false, error: string }`.

```typescript
// src/utils/result.ts

export type Ok<T> = { readonly ok: true; readonly value: T };
export type Err = { readonly ok: false; readonly error: string };
export type Result<T> = Ok<T> | Err;

export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

export function err(error: string): Err {
  return { ok: false, error };
}
```

## Usage

```typescript
function parseFileSize(input: string): Result<number> {
  const n = Number(input);
  if (isNaN(n) || n <= 0) return err("File size must be a positive number");
  return ok(n);
}

// Caller — no try/catch, no null check
const result = parseFileSize("42");
if (result.ok) {
  console.log(result.value * 2); // number — narrowed type
} else {
  showError(result.error);       // string  — narrowed type
}
```

## Async variant

For async operations, Promise<Result<T>> replaces try/catch:

```typescript
async function readFile(path: string): Promise<Result<string>> {
  try {
    const content = await invoke<string>("read_file", { path });
    return ok(content);
  } catch (e) {
    return err(String(e));
  }
}
```

## Why this works

- **Exhaustive** — TypeScript narrows the type inside each branch
- **No surprise exceptions** — errors are values, not control flow
- **Composable** — results can be chained, collected, or folded
- **Testable** — assert `result.ok` and `result.value` or `result.error`

## When to use

Every Tauri IPC call, every file operation, every user-input parsing function. Skip it for functions that truly can't fail (pure computations on valid data).

## Anti-patterns

- Don't use `Result` for every function — pure helpers like `countWords()` don't need it
- Don't nest results — `Result<Result<T>>` means the function should be split
- Don't swallow errors silently — if a caller ignores `result.ok`, add a lint warning
