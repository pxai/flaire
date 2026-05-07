# Vitest

## Role in Project
Unit and integration testing framework for the frontend — tests utility functions, editor logic, and components.

## Version
`^3.0.0`

## Key Files
- `vitest.config.ts` — test configuration
- `src/tests/` — all test files

## Configuration
```typescript
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/tests/**/*.test.ts"],
  },
});
```

## Patterns
```typescript
import { describe, it, expect, vi } from "vitest";

// Unit test
describe("countWords", () => {
  it("returns 0 for empty string", () => {
    expect(countWords("")).toBe(0);
  });
});

// Mock external modules
vi.mock("@codemirror/view", () => ({
  EditorView: MockEditorView,
  keymap: { of: () => [] },
}));
```

## Key Features
- **`globals: true`** — `describe`, `it`, `expect` available without imports
- **`environment: "jsdom"`** — DOM APIs available in tests
- **`vi.mock()`** — hoisted module mocks (no top-level variables inside factory)
- **`vi.fn()`** — mock function for callbacks

## Mocking Gotcha
`vi.mock()` calls are hoisted to the top of the file. Any variables referenced in the factory must be defined inside the factory function or use `vi.hoisted()`:

```typescript
// WRONG — ReferenceError
const MyMock = class { ... };
vi.mock("module", () => ({ default: MyMock }));

// RIGHT — define inside factory
vi.mock("module", () => {
  class MyMock { ... }
  return { default: MyMock };
});
```

## Commands
```bash
npm test                   # vitest run (single pass)
npm run test:watch         # vitest (watch mode)
```

## To Be Added
- `@vitest/coverage-v8` for coverage reports
- `@testing-library/dom` for component testing
