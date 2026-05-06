import { test, expect } from "@playwright/test";

test("app loads and shows editor", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app")).toBeVisible();
  await expect(page.locator(".cm-editor")).toBeVisible();
});
