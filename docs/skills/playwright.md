# Playwright

## Role in Project
End-to-end testing framework — simulates real browser interactions against the running dev server.

## Version
`^1.52.0`

## Key Files
- `playwright.config.ts` — test runner configuration
- `e2e/` — end-to-end test files

## Configuration
```typescript
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: "http://localhost:1420",
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:1420",
    reuseExistingServer: !process.env.CI,
    timeout: 10000,
  },
});
```

## Test Pattern
```typescript
import { test, expect } from "@playwright/test";

test("app loads and shows editor", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app")).toBeVisible();
  await expect(page.locator(".cm-editor")).toBeVisible();
});
```

## WebServer Auto-Start
- `webServer.command` starts `npm run dev` before tests
- `webServer.url` waits for the server to be ready
- `reuseExistingServer: !process.env.CI` — reuses running server locally, fresh in CI

## Commands
```bash
npm run test:e2e                 # playwright test
npx playwright install chromium  # install browsers (first time)
npx playwright test --ui         # interactive UI mode
```

## CI Setup
```yaml
- run: npx playwright install --with-deps chromium
- run: npm run test:e2e
```

`--with-deps` installs system deps required by Chromium on Linux (needed in CI).

## Gotchas
- Playwright browsers must be installed separately (`npx playwright install`)
- macOS: `chrome-headless-shell` path varies by architecture
- The `webServer` config handles starting/stopping the dev server automatically
- Tests use `page.goto("/")` with `baseURL` from config — no hardcoded URLs
