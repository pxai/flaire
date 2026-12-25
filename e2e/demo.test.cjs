// The online demo (US-022): the app running in a browser on an in-memory sample book.
const { test, expect } = require("@playwright/test");

const DEMO = "http://localhost:1422/";

async function openDemo(page) {
  await page.goto(DEMO);
  await expect(page.locator(".tab.active .tab-title")).toHaveText("chapter001.md", { timeout: 15000 });
}

test("opens the sample book with a banner and a way to download the app", async ({ page }) => {
  await openDemo(page);
  await expect(page.locator(".demo-banner")).toContainText("You're trying Flaire in your browser");
  await expect(page.locator(".demo-download")).toHaveAttribute("href", "../#download");
  await expect(page.locator(".tab")).toHaveCount(1); // the welcome tab is replaced by chapter 1
  await expect(page.locator(".cm-content")).toContainText("Chapter 1 — The Light");

  // Chapters, characters, plot, locations and archive files
  for (const name of ["Chapters", "Characters", "Plot", "Locations", "ARCHIVE", "SUMMARY.md"]) {
    await expect(page.locator(`.sidebar-entry[data-name="${name}"]`)).toBeVisible();
  }
  await page.locator('.sidebar-entry[data-name="Characters"]').click();
  await page.locator('.sidebar-entry[data-name="tobin.md"]').click();
  await expect(page.locator(".cm-content")).toContainText("Tobin Ashe");
  await page.locator('.sidebar-entry[data-nav="up"]').click();
  await page.locator('.sidebar-entry[data-name="ARCHIVE"]').click();
  await expect(page.locator('.sidebar-entry[data-name="old-opening.md"]')).toBeVisible();

  // Character names from the book's dictionary aren't flagged
  await page.waitForTimeout(1500);
  await expect(page.locator(".cm-lintRange")).toHaveCount(0);
});

test("comes with history to explore, and a deleted prologue to recover", async ({ page }) => {
  await openDemo(page);
  await page.locator('.left-tab[data-pane="changes"]').click();
  await expect(page.locator(".change-entry")).toHaveCount(8);
  await expect(page.locator(".change-summary").last()).toHaveText("Started the book");
  await expect(page.locator(".changes-day").first()).toHaveText("Yesterday");

  const deletion = page.locator(".change-entry", { hasText: "Deleted prologue.md" });
  await deletion.locator(".change-head").click();
  await deletion.locator(".change-recover").click();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("prologue.md");
  await expect(page.locator(".cm-content")).toContainText("Thirty years ago");
  await expect(page.locator(".change-summary").first()).toHaveText("Recovered prologue.md");

  // The revision of chapter 1 shows what changed
  const revision = page.locator(".change-entry", { hasText: "Saved chapter001.md" });
  await revision.locator(".change-head").click();
  await revision.locator(".change-file-open").click();
  await expect(page.locator(".diff-modal del").first()).toContainText("She was afraid.");
});

test("edits and saves work, but nothing survives a reload", async ({ page }) => {
  await openDemo(page);
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText("\nA brand new line.\n");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.locator(".status-bar")).toContainText("Saved");
  await page.locator('.left-tab[data-pane="changes"]').click();
  await expect(page.locator(".change-summary").first()).toHaveText("Saved chapter001.md");
  await expect(page.locator(".change-entry")).toHaveCount(9);

  await page.reload();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("chapter001.md", { timeout: 15000 });
  await expect(page.locator(".cm-content")).not.toContainText("A brand new line.");
});

test("a new book project can be created in the demo", async ({ page }) => {
  await openDemo(page);
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="new-project"]').click();
  await page.locator("#project-title").fill("My Own Story");
  await page.locator('.new-project-modal [data-action="browse"]').click();
  await expect(page.locator("#project-preview")).toHaveText("Creates /Demo/My Own Story");
  await page.locator('.new-project-modal [data-action="create"]').click();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("chapter001.md");
  await expect(page.locator(".sidebar-path").first()).toHaveText("My Own Story");
});

test("Settings explain where API keys go in the demo", async ({ page }) => {
  await openDemo(page);
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="settings"]').click();
  await expect(page.locator("#setting-demo-keys")).toContainText("straight from your browser to the provider");
});
