# Testing Standards (Vitest)

## Config

```typescript
export default defineConfig({
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/tests/**/*.test.ts"],
  },
});
```

`globals: true` avoids importing `describe`/`it`/`expect` in every file. `jsdom` provides DOM APIs for component tests.

## Unit tests

Test pure functions in `src/utils/`. Three cases minimum: empty input, typical input, edge case.

```typescript
it("counts words in a sentence", () => {
  expect(countWords("hello world")).toBe(2);
});
```

## Integration tests (CodeMirror mocks)

Mock all `@codemirror/*` modules. The mock class must be defined inside the `vi.mock()` factory (hoisting requirement).

```typescript
vi.mock("@codemirror/view", () => {
  class MockEditorView {
    dom: HTMLElement;
    constructor(config: { parent: HTMLElement }) {
      this.dom = document.createElement("div");
      this.dom.className = "cm-editor";
      config.parent.appendChild(this.dom);
    }
    destroy() { this.dom.remove(); }
    static lineWrapping = [];
    static updateListener = { of: () => [] };
  }
  return {
    EditorView: MockEditorView,
    keymap: { of: () => [] },
    lineNumbers: () => [],
  };
});
```

Three rules for mocks:
1. Append `.cm-editor` to parent (verifiable render occurred)
2. `destroy()` removes the DOM node (cleanup works)
3. Class defined inside factory (Vitest hoists `vi.mock` calls)

## AI-specific rules

1. `src/utils/wordcount.ts` → `src/tests/utils.test.ts` — one test file per source file
2. Mock CodeMirror, never instantiate real CodeMirror in Vitest
3. No snapshot tests
4. Tests run in `jsdom`, not `node` — DOM APIs are available
