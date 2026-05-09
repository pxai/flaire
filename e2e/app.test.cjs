const { test, expect } = require("@playwright/test");

test("app loads and shows welcome screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app")).toBeVisible();
  await expect(page.locator("#welcome-screen")).toBeVisible();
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

test("welcome screen shows Open File and Open Folder buttons", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#welcome-open-file")).toBeVisible();
  await expect(page.locator("#welcome-open-folder")).toBeVisible();
});

test("tab bar is visible with add button", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".tab-bar")).toBeVisible();
  await page.locator(".tab-bar-add").click();
  await expect(page.locator(".tab")).toHaveCount(1);
});

test("+ button creates a second tab", async ({ page }) => {
  await page.goto("/");
  await page.locator(".tab-bar-add").click();
  await page.locator(".tab-bar-add").click();
  await expect(page.locator(".tab")).toHaveCount(2);
});

test("clicking a tab switches to it", async ({ page }) => {
  await page.goto("/");
  await page.locator(".tab-bar-add").click();
  await page.locator(".tab-bar-add").click();

  const tabs = page.locator(".tab");
  await tabs.nth(0).click();

  await expect(tabs.nth(0)).toHaveClass(/active/);
});

test("close button removes tab", async ({ page }) => {
  await page.goto("/");
  await page.locator(".tab-bar-add").click();
  await page.locator(".tab-bar-add").click();

  const countBefore = await page.locator(".tab").count();
  await page.locator(".tab-close").first().click();

  await expect(page.locator(".tab")).toHaveCount(countBefore - 1);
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
