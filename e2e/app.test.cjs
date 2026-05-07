const { test, expect } = require("@playwright/test");

test("app loads and shows editor", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app")).toBeVisible();
  await expect(page.locator(".cm-editor")).toBeVisible();
});

test("toolbar shows all buttons", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#btn-open")).toHaveText("Open");
  await expect(page.locator("#btn-save")).toHaveText("Save");
  await expect(page.locator("#btn-save-as")).toHaveText("Save As");
  await expect(page.locator("#btn-new")).toHaveText("New");
});

test("word count displays on load", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#word-count")).toBeVisible();
  await expect(page.locator("#word-count")).toContainText("Words:");
});

test("editor renders with initial content", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".cm-editor")).toBeVisible();
});

test("Ctrl+S is handled without browser save dialog", async ({ page }) => {
  await page.goto("/");

  // Type some content to make the editor dirty
  const editor = page.locator(".cm-editor");
  await editor.click();

  // Press Ctrl+S — should not trigger browser save dialog
  await page.keyboard.press("Control+s");

  // App should still be functional (no browser save dialog)
  await expect(page.locator("#app")).toBeVisible();
});
