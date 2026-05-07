const { test, expect } = require("@playwright/test");

test("app loads and shows editor", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app")).toBeVisible();
  await expect(page.locator(".cm-editor")).toBeVisible();
});

test("toolbar shows Open and Save buttons", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#btn-open")).toBeVisible();
  await expect(page.locator("#btn-open")).toHaveText("Open");
  await expect(page.locator("#btn-save")).toBeVisible();
  await expect(page.locator("#btn-save")).toHaveText("Save");
  await expect(page.locator("#btn-new")).toBeVisible();
  await expect(page.locator("#btn-new")).toHaveText("New");
});

test("word count displays on load", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#word-count")).toBeVisible();
  await expect(page.locator("#word-count")).toContainText("Words:");
});

test("editor renders with initial content", async ({ page }) => {
  await page.goto("/");
  const editor = page.locator(".cm-editor");
  await expect(editor).toBeVisible();
});
