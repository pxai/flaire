# Debounced Action

## Problem

Frequent events (keystrokes, window resize, search input) trigger expensive operations on every fire, causing jank and wasted work.

## Solution

A `debounce` function that delays execution until a quiet period. Returns a cancel function for cleanup.

```typescript
// src/utils/debounce.ts

export function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  delayMs: number,
): { invoke: (...args: Parameters<T>) => void; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const invoke = (...args: Parameters<T>) => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, delayMs);
  };

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return { invoke, cancel };
}
```

## Usage

```typescript
// Auto-save: save 2 seconds after the user stops typing
const save = debounce((content: string) => {
  writeFile(currentPath, content);
}, 2000);

// In the editor onChange callback:
view.updateListener.of((update) => {
  if (update.docChanged) {
    save.invoke(update.state.doc.toString());
  }
});

// On app close:
save.cancel(); // flush pending save immediately
```

```typescript
// Live word count: update 150ms after typing stops
const wordCount = debounce((text: string) => {
  updateWordCountDisplay(countWords(text));
}, 150);
```

## Why this works

- **Type-safe** — preserves the wrapped function's parameter types
- **Cancellable** — the `.cancel()` method avoids "save after close" bugs
- **No dependencies** — 12 lines of vanilla TypeScript
- **Testable** — use `vi.useFakeTimers()` to control time in tests

## Testing

```typescript
it("invokes the function after the delay", () => {
  vi.useFakeTimers();
  const fn = vi.fn();
  const d = debounce(fn, 1000);

  d.invoke("hello");
  expect(fn).not.toHaveBeenCalled();

  vi.advanceTimersByTime(1000);
  expect(fn).toHaveBeenCalledWith("hello");
});

it("resets the timer on subsequent calls", () => {
  vi.useFakeTimers();
  const fn = vi.fn();
  const d = debounce(fn, 1000);

  d.invoke("a");
  vi.advanceTimersByTime(500);
  d.invoke("b");           // resets the timer
  vi.advanceTimersByTime(500);
  expect(fn).not.toHaveBeenCalled();

  vi.advanceTimersByTime(500);
  expect(fn).toHaveBeenCalledWith("b");
  expect(fn).toHaveBeenCalledTimes(1);
});
```

## When to use

Debounce when the last event is what matters (save, search, resize). Use throttle when you need periodic updates during continuous input (progress bar, live preview).

## Anti-patterns

- Don't debounce with a delay under 100ms — use a microtask or `requestAnimationFrame` instead
- Don't forget to call `.cancel()` in cleanup — pending timers survive component unmount
