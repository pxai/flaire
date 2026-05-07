# File Pipeline

## Problem

File operations (open, read, edit, save) involve multiple async steps, UI transitions, and error states. Scattering `invoke()` calls across components leads to duplicated loading/error logic.

## Solution

A pipeline of functions that represent each stage. The UI subscribes to stage changes and renders accordingly.

```typescript
// src/state/file-pipeline.ts

import { readFile, writeFile } from "../utils/file-commands";
import { Result } from "../utils/result";
import { setContent, markSaved, getContent } from "./document";

export type PipelineStage =
  | { stage: "idle" }
  | { stage: "loading"; path: string }
  | { stage: "editing"; path: string }
  | { stage: "saving"; path: string }
  | { stage: "error"; message: string }
  | { stage: "saved"; path: string };

let stage: PipelineStage = { stage: "idle" };
let listeners: Array<() => void> = [];

export function getStage(): PipelineStage {
  return stage;
}

function transition(next: PipelineStage): void {
  stage = next;
  for (const fn of listeners) fn();
}

export function onStageChange(fn: () => void): () => void {
  listeners.push(fn);
  return () => { listeners = listeners.filter(l => l !== fn); };
}

export async function openFile(path: string): Promise<void> {
  transition({ stage: "loading", path });

  const result: Result<string> = await readFile(path);
  if (!result.ok) {
    transition({ stage: "error", message: result.error });
    return;
  }

  setContent(result.value);
  markSaved(path);
  transition({ stage: "editing", path });
}

export async function saveFile(): Promise<void> {
  const path = getStage();
  if (path.stage !== "editing" && path.stage !== "saved") return;

  transition({ stage: "saving", path: path.path });

  const result = await writeFile(path.path, getContent());
  if (!result.ok) {
    transition({ stage: "error", message: result.error });
    return;
  }

  markSaved(path.path);
  transition({ stage: "saved", path: path.path });
}

export function newFile(): void {
  setContent("");
  transition({ stage: "editing", path: "Untitled" });
}
```

## UI rendering

```typescript
// In the component:
function renderToolbar(stage: PipelineStage): string {
  switch (stage.stage) {
    case "idle":      return `<span>No file open</span>`;
    case "loading":   return `<span>Loading ${stage.path}...</span>`;
    case "editing":   return `<span>${stage.path}</span><button>Save</button>`;
    case "saving":    return `<span>Saving...</span>`;
    case "saved":     return `<span>${stage.path} — Saved</span>`;
    case "error":     return `<span class="error">${stage.message}</span>`;
  }
}
```

## Why this works

- **Exhaustive** — `switch` on a discriminated union; TypeScript ensures all stages are handled
- **Single state object** — one `getStage()` call tells the UI everything it needs
- **No stale states** — transitions are atomic; you can't be "loading" and "saving" simultaneously
- **Testable** — each transition is a function: call `openFile()`, assert `getStage()`

## Testing

```typescript
it("transitions to editing after successful open", async () => {
  (invoke as Mock).mockResolvedValue("file content");
  await openFile("/test.md");
  expect(getStage()).toEqual({ stage: "editing", path: "/test.md" });
});

it("transitions to error on failed open", async () => {
  (invoke as Mock).mockRejectedValue("not found");
  await openFile("/missing.md");
  expect(getStage()).toEqual({ stage: "error", message: "not found" });
});
```

## Anti-patterns

- Don't track loading/error/saving with separate booleans — discriminated union prevents impossible states
- Don't call `saveFile()` from inside `openFile()` — each function does one transition
- Don't expose `transition()` — only the pipeline functions can change the stage
