# TypeScript Standards

## Compiler options

```json
{ "strict": true, "noEmit": true, "moduleResolution": "bundler" }
```

`noEmit` because Vite transpiles. `bundler` because Vite resolves modules.

## Naming

| Thing | Convention | Example |
|-------|-----------|---------|
| Files | kebab-case | `word-count.ts` |
| Functions | camelCase | `createEditor()` |
| Types/interfaces | PascalCase | `EditorConfig` |
| Constants | UPPER_SNAKE | `MAX_FILE_SIZE` |

## Types

Always explicit return types on exported functions. Inferred everywhere else.

```typescript
// Exported — explicit
export function createEditor(config: EditorConfig): EditorView { ... }

// Internal — inferred
function updateWordCount(text: string) { ... }
```

Never use `any`. For tests, use `unknown` or `Record<string, unknown>`.

## Imports

Order imports: external packages → internal modules → side effects.

```typescript
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { createApp } from "./components/app";
import "./style.css";
```

## File organization

```
src/
  components/   # DOM-rendering functions, one per file
  editor/       # CodeMirror setup, extensions
  utils/        # Pure functions, no DOM
  tests/        # Mirrors src/ structure, .test.ts suffix
  main.ts       # Entry point, calls createApp()
```

## AI-specific rules

1. No JSDoc on exported functions unless the behavior is surprising
2. No `// comment` lines in production code — let the code speak for itself
3. No barrel files (`index.ts` re-exports) — import directly from the source file
4. When adding a feature, put types at the top of the file, then functions, then exports
