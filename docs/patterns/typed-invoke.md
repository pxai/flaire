# Typed Invoke

## Problem

Tauri IPC calls use `invoke<T>("command_name", { args })` with magic strings for command names and untyped payloads. A typo in the command name fails at runtime, not compile time.

## Solution

Wrap every Tauri `invoke` call in a typed function. One file per command group.

```typescript
// src/utils/file-commands.ts

import { invoke } from "@tauri-apps/api/core";
import { Result, ok, err } from "./result";

export async function readFile(path: string): Promise<Result<string>> {
  try {
    const content = await invoke<string>("read_file", { path });
    return ok(content);
  } catch (e) {
    return err(String(e));
  }
}

export async function writeFile(path: string, content: string): Promise<Result<void>> {
  try {
    await invoke("write_file", { path, content });
    return ok(undefined);
  } catch (e) {
    return err(String(e));
  }
}
```

## Why this works

- **Compile-time safety** — the command name is a string literal in one place only
- **Typed returns** — `Result<string>` tells the caller exactly what to expect
- **Testable** — mock `invoke` in Vitest, test the wrapper function
- **Replaceable** — if Tauri's API changes, fix one file

## Naming convention

| Command | Wrapper function |
|---------|-----------------|
| `read_file` | `readFile()` |
| `write_file` | `writeFile()` |
| `open_dialog` | `openFileDialog()` |

The wrapper drops the `_` prefix convention from the Rust side.

## Testing

```typescript
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

it("returns ok with file content", async () => {
  (invoke as Mock).mockResolvedValue("hello world");
  const result = await readFile("/test.md");
  expect(result).toEqual({ ok: true, value: "hello world" });
});

it("returns err on failure", async () => {
  (invoke as Mock).mockRejectedValue("permission denied");
  const result = await readFile("/test.md");
  expect(result).toEqual({ ok: false, error: "permission denied" });
});
```

## Anti-patterns

- Never call `invoke()` directly from a component — always go through a wrapper
- Don't put all commands in one file — split by domain (file, settings, window)
- Don't use `any` for payload types — define explicit interfaces
