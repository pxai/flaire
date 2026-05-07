const { test, expect } = require("@playwright/test");

test("app loads and shows editor", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app")).toBeVisible();
  await expect(page.locator(".cm-editor")).toBeVisible();
});

test("menu bar is visible with File and Edit dropdowns", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".menu-bar")).toBeVisible();
  await expect(page.locator(".menu-trigger").first()).toHaveText("File");
  await expect(page.locator(".menu-trigger").nth(1)).toHaveText("Edit");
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

test("tab bar is visible with initial tab", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".tab-bar")).toBeVisible();
  const tabs = page.locator(".tab");
  await expect(tabs).toHaveCount(1);
});

test("+ button creates a new tab", async ({ page }) => {
  await page.goto("/");
  await page.locator(".tab-bar-add").click();
  await expect(page.locator(".tab")).toHaveCount(2);
});

test("clicking a tab switches to it", async ({ page }) => {
  await page.goto("/");
  await page.locator(".tab-bar-add").click();
  await page.locator(".tab-bar-add").click();

  const tabs = page.locator(".tab");
  await tabs.nth(1).click();

  await expect(tabs.nth(1)).toHaveClass(/active/);
});

test("close button removes tab", async ({ page }) => {
  await page.goto("/");
  await page.locator(".tab-bar-add").click();

  const countBefore = await page.locator(".tab").count();
  await page.locator(".tab-close").first().click();

  await expect(page.locator(".tab")).toHaveCount(countBefore - 1);
});

test("close dirty tab shows modal with Save/Don't Save/Cancel", async ({ page }) => {
  await page.goto("/");

  // Type to make the tab dirty
  await page.locator(".cm-editor").click();
  await page.keyboard.type("new content");

  // Click close — modal should appear
  await page.locator(".tab-close").click();
  await expect(page.locator(".modal-overlay")).toBeVisible();
  await expect(page.locator(".modal")).toContainText("Save changes");

  // Click Cancel — modal closes, tab remains
  await page.locator(".modal-actions button[data-action=\"cancel\"]").click();
  await expect(page.locator(".modal-overlay")).toHaveCount(0);
  await expect(page.locator(".tab")).toHaveCount(1);

  // Click close again, then Don't Save — tab closes
  await page.locator(".tab-close").click();
  await page.locator(".modal-actions button[data-action=\"close\"]").click();
  await expect(page.locator(".tab")).toHaveCount(0);
});

test("Ctrl+S is handled without browser save dialog", async ({ page }) => {
  await page.goto("/");
  await page.locator(".cm-editor").click();
  await page.keyboard.press("Control+s");
  await expect(page.locator("#app")).toBeVisible();
});

test("sidebar toggle button is visible", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#tab-bar-toggle")).toBeVisible();
});

test("sidebar is collapsed by default", async ({ page }) => {
  await page.goto("/");
  const sidebar = page.locator(".sidebar");
  await expect(sidebar).toHaveClass(/collapsed/);
});

test("toggle sidebar opens and closes it", async ({ page }) => {
  await page.goto("/");
  await page.locator("#tab-bar-toggle").click();
  await expect(page.locator(".sidebar")).not.toHaveClass(/collapsed/);

  await page.locator("#tab-bar-toggle").click();
  await expect(page.locator(".sidebar")).toHaveClass(/collapsed/);
});

test("Edit menu has Find option", async ({ page }) => {
  await page.goto("/");
  await page.locator(".menu-trigger").nth(1).click();
  await expect(page.locator("[data-action=\"find\"]")).toBeVisible();
  await expect(page.locator("[data-action=\"find-replace\"]")).toBeVisible();
});
