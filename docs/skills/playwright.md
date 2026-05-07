# Playwright Standards

## Config

```typescript
export default defineConfig({
  testDir: "./e2e",
  timeout: 30000,
  use: { baseURL: "http://localhost:1420" },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:1420",
    reuseExistingServer: !process.env.CI,
  },
});
```

The `webServer` block is non-negotiable — tests must start the dev server themselves. No pre-start required.

## Writing tests

One test file per user flow. Name the file after the flow: `open-file.test.ts`, `save-file.test.ts`.

```typescript
import { test, expect } from "@playwright/test";

test("opens a .md file and displays content", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app")).toBeVisible();
});
```

## Selectors

Prefer, in order:
1. `#id` (`#app`, `#word-count`)
2. `.cm-editor`, `.cm-scroller` (CodeMirror-owned)
3. `[data-testid="..."]` for everything else

Never use: text content selectors, `:nth-child()`, deeply chained CSS paths.

## CI

```yaml
- run: npx playwright install --with-deps chromium
- run: npm run test:e2e
```

`--with-deps` installs OS libraries needed by Chromium on Linux runners.

## AI-specific rules

1. Every new user-facing feature gets an E2E test
2. If a selector breaks after a refactor, add `data-testid` — don't chain more CSS classes
3. Never call `page.waitForTimeout()` — use `expect(...).toBeVisible()` instead
