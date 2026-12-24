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

// ── US-014: Default theme ──

const openView = (page) => page.locator(".menu-trigger[data-menu=\"view\"]").click();
const viewItem = (page, action, path) =>
  page.locator(`[data-panel="view"] .menu-item[data-action="${action}"]` + (path !== undefined ? `[data-path="${path}"]` : ""));

test("editor starts with light ivory theme, Libre Baskerville 24px", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const editor = page.locator(".cm-editor");
  await expect(editor).toHaveCSS("background-color", "rgb(255, 255, 240)");
  await expect(editor).toHaveCSS("font-size", "24px");
  const family = await page.locator(".cm-scroller").evaluate(el => getComputedStyle(el).fontFamily);
  expect(family).toContain("Libre Baskerville");
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check("24px 'Libre Baskerville'");
  });
  expect(loaded).toBe(true);
});

test("View menu toggles dark theme and persists across reload", async ({ page }) => {
  await page.goto("/");
  await openView(page);
  await viewItem(page, "toggle-dark-theme").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".cm-editor")).not.toHaveCSS("background-color", "rgb(255, 255, 240)");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await openView(page);
  await expect(viewItem(page, "toggle-dark-theme")).toContainText("✓");
});

test("View menu font size and family changes persist", async ({ page }) => {
  await page.goto("/");
  await openView(page);
  await viewItem(page, "font-increase").click();
  await expect(page.locator(".cm-editor")).toHaveCSS("font-size", "26px");
  await openView(page);
  await viewItem(page, "set-font-family", "eb-garamond").click();

  await page.reload();
  await expect(page.locator(".cm-editor")).toHaveCSS("font-size", "26px");
  const family = await page.locator(".cm-scroller").evaluate(el => getComputedStyle(el).fontFamily);
  expect(family).toMatch(/^["']?EB Garamond/);
});

test("View menu background color changes persist", async ({ page }) => {
  await page.goto("/");
  await openView(page);
  await viewItem(page, "set-background", "white").click();
  await expect(page.locator(".cm-editor")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.reload();
  await expect(page.locator(".cm-editor")).toHaveCSS("background-color", "rgb(255, 255, 255)");
});

// ── US-015: Line numbers & page layout ──

test("line numbers are hidden by default; toggle persists across reload", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".cm-lineNumbers")).toHaveCount(0);
  await openView(page);
  await viewItem(page, "toggle-line-numbers").click();
  await expect(page.locator(".cm-lineNumbers")).toBeVisible();
  await page.reload();
  await expect(page.locator(".cm-lineNumbers")).toBeVisible();
});

test("page is 70% wide, centered, on a darker background", async ({ page }) => {
  await page.goto("/");
  const container = await page.locator("#editor-container").boundingBox();
  const editor = await page.locator(".cm-editor").boundingBox();
  expect(editor.width / container.width).toBeCloseTo(0.7, 2);
  const left = editor.x - container.x;
  const right = container.x + container.width - (editor.x + editor.width);
  expect(Math.abs(left - right)).toBeLessThan(2);

  const [pageBg, deskBg] = await page.evaluate(() => [
    getComputedStyle(document.querySelector(".cm-editor")).backgroundColor,
    getComputedStyle(document.querySelector("#editor-container")).backgroundColor,
  ]);
  expect(pageBg).toBe("rgb(255, 255, 240)");
  expect(deskBg).not.toBe(pageBg);
});

test("page width can be changed to full width and persists", async ({ page }) => {
  await page.goto("/");
  await openView(page);
  await viewItem(page, "set-page-width", "100").click();
  const container = await page.locator("#editor-container").boundingBox();
  const editor = await page.locator(".cm-editor").boundingBox();
  expect(editor.width).toBeCloseTo(container.width, 0);
  await page.reload();
  const editor2 = await page.locator(".cm-editor").boundingBox();
  expect(editor2.width).toBeCloseTo(container.width, 0);
});

test("page shows its head with desk above it and scrolls as a sheet", async ({ page }) => {
  await page.goto("/");
  const container = await page.locator("#editor-container").boundingBox();
  const editor = await page.locator(".cm-editor").boundingBox();
  // Gap of desk above the page head; no foot: the page runs to the bottom of the view
  expect(editor.y - container.y).toBeGreaterThanOrEqual(24);
  expect(editor.y + editor.height).toBeGreaterThanOrEqual(container.y + container.height - 1);

  // Long document: the desk scrolls, the page head moves out of view and no foot appears at the end
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(Array.from({ length: 200 }, (_, i) => `Line ${i}`).join("\n"));
  const scrolled = await page.locator("#editor-container").evaluate(el => {
    el.scrollTop = 0;
    const before = el.scrollHeight > el.clientHeight;
    el.scrollTop = 400;
    return before && el.scrollTop > 0;
  });
  expect(scrolled).toBe(true);
  const afterBox = await page.locator(".cm-editor").boundingBox();
  expect(afterBox.y).toBeLessThan(container.y);
  await page.locator("#editor-container").evaluate(el => { el.scrollTop = el.scrollHeight; });
  const endBox = await page.locator(".cm-editor").boundingBox();
  expect(endBox.y + endBox.height).toBeGreaterThanOrEqual(container.y + container.height - 1);
});

test("full width page has no desk margins", async ({ page }) => {
  await page.goto("/");
  await openView(page);
  await viewItem(page, "set-page-width", "100").click();
  const container = await page.locator("#editor-container").boundingBox();
  const editor = await page.locator(".cm-editor").boundingBox();
  expect(Math.abs(editor.y - container.y)).toBeLessThan(1);
});

test("clicking the empty lower part of the page focuses the editor", async ({ page }) => {
  await page.goto("/");
  const editor = await page.locator(".cm-editor").boundingBox();
  await page.mouse.click(editor.x + editor.width / 2, editor.y + editor.height - 20);
  await page.keyboard.type(" The end.");
  await expect(page.locator(".cm-content")).toContainText("The end.");
});

// ── US-016: Book project ──

// In-memory fake of the Tauri IPC used by plugin-fs / plugin-dialog / event.
function installFakeTauri() {
  const files = new Map(); // path -> content
  const dirs = new Set(["/books"]);
  window.__fakeFs = { files, dirs };
  let cb = 0;
  window.__TAURI_INTERNALS__ = {
    transformCallback: () => ++cb,
    unregisterCallback: () => {},
    convertFileSrc: (p) => p,
    invoke: async (cmd, args, options) => {
      switch (cmd) {
        case "plugin:dialog|open": return "/books";
        case "plugin:event|listen": return ++cb;
        case "plugin:fs|mkdir": {
          if (dirs.has(args.path)) throw new Error("File exists");
          dirs.add(args.path);
          return null;
        }
        case "plugin:fs|write_text_file": {
          files.set(decodeURIComponent(options.headers.path), new TextDecoder().decode(args));
          return null;
        }
        case "plugin:fs|read_text_file": {
          if (!files.has(args.path)) throw new Error("not found");
          return Array.from(new TextEncoder().encode(files.get(args.path)));
        }
        case "plugin:fs|read_dir": {
          if (!dirs.has(args.path.replace(/\/$/, ""))) throw new Error("No such file or directory");
          const prefix = args.path.replace(/\/$/, "") + "/";
          const children = new Map();
          for (const d of dirs) if (d.startsWith(prefix) && !d.slice(prefix.length).includes("/")) children.set(d.slice(prefix.length), true);
          for (const f of files.keys()) if (f.startsWith(prefix) && !f.slice(prefix.length).includes("/")) children.set(f.slice(prefix.length), false);
          return [...children].map(([name, isDirectory]) => ({ name, isDirectory, isFile: !isDirectory, isSymlink: false }));
        }
        default: return null;
      }
    },
  };
}

test("File → New Book Project creates the book layout and opens chapter 1", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  await page.goto("/");
  await page.locator(".menu-trigger[data-menu=\"file\"]").click();
  await page.locator("[data-action=\"new-project\"]").click();

  await expect(page.locator(".new-project-modal")).toBeVisible();
  await page.locator("#project-title").fill("My Novel");
  await page.locator(".new-project-modal [data-action=\"browse\"]").click();
  await expect(page.locator("#project-preview")).toHaveText("Creates /books/My Novel");
  await page.locator(".new-project-modal [data-action=\"create\"]").click();

  await expect(page.locator(".new-project-modal")).toHaveCount(0);
  await expect(page.locator(".tab.active .tab-title")).toHaveText("chapter001.md");
  await expect(page.locator(".cm-content")).toContainText("Chapter 1");

  // Sidebar shows the project
  await expect(page.locator(".sidebar")).not.toHaveClass(/collapsed/);
  for (const name of ["Chapters", "Characters", "Plot", "Locations", "ARCHIVE"]) {
    await expect(page.locator(`.sidebar-entry[data-name="${name}"]`)).toBeVisible();
  }

  const created = await page.evaluate(() => [...window.__fakeFs.files.keys()].sort());
  expect(created).toEqual([
    "/books/My Novel/.flaire/dictionary.txt",
    "/books/My Novel/Chapters/chapter001.md",
    "/books/My Novel/Chapters/chapter002.md",
    "/books/My Novel/Chapters/chapter003.md",
    "/books/My Novel/Characters/character01.md",
    "/books/My Novel/Characters/character02.md",
    "/books/My Novel/Locations/location01.md",
    "/books/My Novel/Plot/main.md",
    "/books/My Novel/Plot/subplot01.md",
  ]);
  const archive = await page.evaluate(() => window.__fakeFs.dirs.has("/books/My Novel/ARCHIVE"));
  expect(archive).toBe(true);

  // Navigating into a folder shows its sample files
  await page.locator(".sidebar-entry[data-name=\"Chapters\"]").click();
  await expect(page.locator(".sidebar-entry[data-name=\"chapter002.md\"]")).toBeVisible();
});

test("New Book Project refuses to overwrite an existing folder", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  await page.addInitScript(() => window.__fakeFs.dirs.add("/books/Taken"));
  await page.goto("/");
  await page.locator(".menu-trigger[data-menu=\"file\"]").click();
  await page.locator("[data-action=\"new-project\"]").click();
  await page.locator("#project-title").fill("Taken");
  await page.locator(".new-project-modal [data-action=\"browse\"]").click();
  await page.locator(".new-project-modal [data-action=\"create\"]").click();
  await expect(page.locator("#project-error")).toContainText("already exist");
  await expect(page.locator(".new-project-modal")).toBeVisible();
});

// ── US-018: Spelling & grammar ──

async function typeInEditor(page, text) {
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(text);
}

test("welcome text has no spelling problems", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(1500);
  await expect(page.locator(".cm-lintRange")).toHaveCount(0);
});

test("misspellings and grammar problems are underlined, with quick fixes", async ({ page }) => {
  await page.goto("/");
  await typeInEditor(page, "She opened the the door. It was terible.");
  await expect(page.locator(".cm-lintRange-error")).toHaveText("terible", { timeout: 10000 });
  await expect(page.locator(".cm-lintRange-warning")).toHaveText("the the");

  await page.locator(".cm-lintRange-error").hover();
  const tooltip = page.locator(".cm-tooltip-lint");
  await expect(tooltip).toContainText("Unknown word");
  await tooltip.locator(".cm-diagnosticAction", { hasText: /^terrible$/ }).click();
  await expect(page.locator(".cm-content")).toContainText("It was terrible.");
  await expect(page.locator(".cm-lintRange-error")).toHaveCount(0, { timeout: 10000 });
});

test("View → Spelling & Grammar toggles the underlines and persists", async ({ page }) => {
  await page.goto("/");
  await typeInEditor(page, "Teh storm.");
  await expect(page.locator(".cm-lintRange-error")).toHaveCount(1, { timeout: 10000 });
  await openView(page);
  await expect(viewItem(page, "toggle-spellcheck")).toContainText("✓");
  await viewItem(page, "toggle-spellcheck").click();
  await expect(page.locator(".cm-lintRange")).toHaveCount(0);

  await page.reload();
  await typeInEditor(page, "Teh storm.");
  await page.waitForTimeout(1200);
  await expect(page.locator(".cm-lintRange")).toHaveCount(0);
  await openView(page);
  await expect(viewItem(page, "toggle-spellcheck")).not.toContainText("✓");
});

test("Add to my dictionary accepts the word everywhere, also after restart", async ({ page }) => {
  await page.goto("/");
  await typeInEditor(page, "Elowen waited.");
  await expect(page.locator(".cm-lintRange-error")).toHaveText("Elowen", { timeout: 10000 });
  await page.locator(".cm-lintRange-error").hover();
  await page.locator(".cm-tooltip-lint .cm-diagnosticAction", { hasText: "Add to my dictionary" }).click();
  await expect(page.locator(".cm-lintRange-error")).toHaveCount(0, { timeout: 10000 });

  await page.reload();
  await typeInEditor(page, "Elowen ran.");
  await page.waitForTimeout(1200);
  await expect(page.locator(".cm-lintRange-error")).toHaveCount(0);
});

test("Add to project writes the book's .flaire/dictionary.txt", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  await page.goto("/");
  await page.locator(".menu-trigger[data-menu=\"file\"]").click();
  await page.locator("[data-action=\"new-project\"]").click();
  await page.locator("#project-title").fill("Novel");
  await page.locator(".new-project-modal [data-action=\"browse\"]").click();
  await page.locator(".new-project-modal [data-action=\"create\"]").click();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("chapter001.md");
  // The .flaire folder is created but hidden from the explorer
  await expect(page.locator(".sidebar-entry[data-name=\".flaire\"]")).toHaveCount(0);

  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText("Brannoch rode north.");
  await expect(page.locator(".cm-lintRange-error")).toHaveText("Brannoch", { timeout: 10000 });
  await page.locator(".cm-lintRange-error").hover();
  await page.locator(".cm-tooltip-lint .cm-diagnosticAction", { hasText: "Add to project" }).click();
  await expect(page.locator(".cm-lintRange-error")).toHaveCount(0, { timeout: 10000 });

  const dict = await page.evaluate(() => window.__fakeFs.files.get("/books/Novel/.flaire/dictionary.txt"));
  expect(dict).toContain("\nBrannoch\n");
});

test("Problems List shows every issue", async ({ page }) => {
  await page.goto("/");
  await typeInEditor(page, "Teh storm was a awful.");
  await expect(page.locator(".cm-lintRange")).toHaveCount(2, { timeout: 10000 });
  await openView(page);
  await viewItem(page, "open-problems").click();
  const panel = page.locator(".cm-panel-lint");
  await expect(panel).toBeVisible();
  await expect(panel.locator("li")).toHaveCount(2);
});
