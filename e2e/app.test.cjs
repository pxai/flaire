const { test, expect } = require("@playwright/test");
const { startGitServer } = require("./git-server.cjs");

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
  const files = new Map(); // path -> string (text) or Uint8Array (binary, e.g. git objects)
  const dirs = new Set(["/books"]);
  const mtimes = new Map();
  let clock = Date.now();
  window.__fakeFs = { files, dirs };
  let cb = 0;
  const parent = p => p.replace(/\/[^/]*$/, "") || "/";
  const missing = p => { throw new Error(`No such file or directory (os error 2): ${p}`); };
  const touch = p => mtimes.set(p, (clock += 1000)); // distinct mtimes, like a real disk
  const put = (p, value) => {
    if (dirs.has(p)) throw new Error(`Is a directory (os error 21): ${p}`);
    if (!dirs.has(parent(p))) missing(p);
    files.set(p, value);
    touch(p);
  };
  const bytes = v => (typeof v === "string" ? new TextEncoder().encode(v) : v);
  const under = (p, prefix) => p === prefix || p.startsWith(prefix + "/");
  window.__TAURI_INTERNALS__ = {
    transformCallback: () => ++cb,
    unregisterCallback: () => {},
    convertFileSrc: (p) => p,
    invoke: async (cmd, args, options) => {
      switch (cmd) {
        case "plugin:dialog|open": return "/books";
        case "plugin:dialog|save": return window.__savePath || null;
        case "plugin:event|listen": return ++cb;
        case "plugin:fs|mkdir": {
          const p = args.path.replace(/\/$/, "");
          if (args.options && args.options.recursive) {
            for (let d = p; d !== "/" && !dirs.has(d); d = parent(d)) dirs.add(d);
            return null;
          }
          if (dirs.has(p) || files.has(p)) throw new Error("File exists (os error 17)");
          if (!dirs.has(parent(p))) missing(p);
          dirs.add(p);
          return null;
        }
        case "plugin:fs|write_text_file":
          put(decodeURIComponent(options.headers.path), new TextDecoder().decode(args));
          return null;
        case "plugin:fs|write_file":
          put(decodeURIComponent(options.headers.path), new Uint8Array(args));
          return null;
        case "plugin:fs|read_text_file": {
          if (!files.has(args.path)) missing(args.path);
          return Array.from(bytes(files.get(args.path)));
        }
        case "plugin:fs|read_file": {
          if (!files.has(args.path)) missing(args.path);
          return Array.from(bytes(files.get(args.path)));
        }
        case "plugin:fs|exists":
          return files.has(args.path) || dirs.has(args.path.replace(/\/$/, ""));
        case "plugin:fs|stat":
        case "plugin:fs|lstat": {
          const p = args.path.replace(/\/$/, "");
          const isDir = dirs.has(p);
          if (!isDir && !files.has(p)) missing(p);
          return {
            isFile: !isDir, isDirectory: isDir, isSymlink: false,
            size: isDir ? 0 : bytes(files.get(p)).length,
            mtime: isDir ? 0 : mtimes.get(p) || 0, atime: null, birthtime: null,
            readonly: false, fileAttributes: null, dev: 1, ino: 0, mode: isDir ? 0o40755 : 0o100644,
            nlink: 1, uid: 0, gid: 0, rdev: 0, blksize: 0, blocks: 0,
          };
        }
        case "plugin:fs|remove": {
          const p = args.path.replace(/\/$/, "");
          if (files.delete(p)) return null;
          if (!dirs.has(p)) missing(p);
          const children = [...files.keys(), ...dirs].filter(x => x !== p && under(x, p));
          if (children.length && !(args.options && args.options.recursive)) throw new Error("Directory not empty (os error 66)");
          for (const c of children) { files.delete(c); dirs.delete(c); }
          dirs.delete(p);
          return null;
        }
        case "plugin:fs|rename": {
          const from = args.oldPath, to = args.newPath;
          if (files.has(from)) { put(to, files.get(from)); files.delete(from); return null; }
          if (!dirs.has(from)) missing(from);
          for (const d of [...dirs]) if (under(d, from)) { dirs.delete(d); dirs.add(to + d.slice(from.length)); }
          for (const [f, v] of [...files]) if (under(f, from)) { files.delete(f); files.set(to + f.slice(from.length), v); }
          return null;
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

  // The book's history (US-021) is checked in its own tests
  const created = await page.evaluate(() =>
    [...window.__fakeFs.files.keys()].filter(f => !f.includes("/.git/") && !f.endsWith("/.gitignore")).sort());
  expect(created).toEqual([
    "/books/My Novel/.flaire/dictionary.txt",
    "/books/My Novel/.flaire/project.json",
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

  // The tree shows the book's title and opens Chapters, with chapter 1 marked as open
  await expect(page.locator(".sidebar-root .sidebar-path")).toHaveText("My Novel");
  await expect(page.locator(".sidebar-entry[data-name=\"chapter002.md\"]")).toBeVisible();
  await expect(page.locator(".sidebar-entry.active")).toHaveAttribute("data-name", "chapter001.md");
  // Folders fold away in place
  await page.locator(".sidebar-entry[data-name=\"Chapters\"]").click();
  await expect(page.locator(".sidebar-entry[data-name=\"chapter002.md\"]")).toHaveCount(0);
  await expect(page.locator(".sidebar-entry[data-name=\"Plot\"]")).toBeVisible();
});

test("characters, words and paragraphs are counted in the status bar, the explorer and Tools → Stats", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  await page.goto("/");
  await page.locator(".menu-trigger[data-menu=\"file\"]").click();
  await page.locator("[data-action=\"new-project\"]").click();
  await page.locator("#project-title").fill("Counted");
  await page.locator(".new-project-modal [data-action=\"browse\"]").click();
  await page.locator(".new-project-modal [data-action=\"create\"]").click();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("chapter001.md");

  // Each new chapter is "# Chapter N": the # isn't a word
  const count = name => page.locator(`.sidebar-entry[data-name="${name}"] .sidebar-count`);
  await expect(count("Chapters")).toHaveText("6");
  await expect(count("chapter001.md")).toHaveText("2");
  await expect(count("chapter001.md")).toHaveAttribute("title", "2 words");
  await expect(page.locator(".sidebar-entry[data-name=\"Characters\"] .sidebar-count")).toHaveCount(0);

  // Typing updates the status bar, the chapter and its folder
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("The keeper climbed the stairs.");
  await expect(page.locator("#word-count")).toContainText("Characters: 39 · Words: 7 · Paragraphs: 2");
  await expect(count("chapter001.md")).toHaveText("7");
  await expect(count("Chapters")).toHaveText("11");

  // The chart button by the book's title opens the stats, unsaved text included
  await page.locator(".sidebar-root .sidebar-stats").click();
  const dialog = page.locator(".stats-modal");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("h2")).toHaveText("Stats: Counted");
  await expect(dialog.locator(".stats-value")).toHaveText(["57", "11", "4"]);
  await expect(dialog.locator("tbody tr")).toHaveCount(3);
  await expect(dialog.locator("tbody tr").first()).toContainText("Chapter 1");
  await expect(dialog.locator("tbody tr").first().locator("td")).toHaveText(["39", "7", "2"]);
  await expect(dialog.locator("tfoot td")).toHaveText(["57", "11", "4"]);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  // And from the Tools menu
  await page.locator(".menu-trigger[data-menu=\"tools\"]").click();
  await page.locator("[data-action=\"open-stats\"]").click();
  await expect(dialog).toBeVisible();
  await dialog.locator("[data-action=close]").click();
  await expect(dialog).toHaveCount(0);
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

// ── US-019: AI revision ──

/** Store AI settings before the app loads. */
async function configureAi(page, ai) {
  await page.addInitScript(s => {
    localStorage.setItem("flaire-settings", JSON.stringify({ version: 2, ...s }));
  }, ai);
}

/** A Messages API streaming reply whose text is `text`. */
function anthropicStream(text) {
  const events = [
    ["message_start", { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }],
    ["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
    ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }],
    ["content_block_stop", { type: "content_block_stop", index: 0 }],
    ["message_delta", { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } }],
    ["message_stop", { type: "message_stop" }],
  ];
  return events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join("");
}

const CHAPTER = "The storm had been building since noon. Mara stood at the top of the the stairs with a oil lamp in both hands.";
const GRAMMAR_REVIEW = {
  summary: "Two small slips in an otherwise clean opening.",
  issues: [
    { extract: "the the stairs", issue: "Repeated word.", category: "grammar", severity: "low", suggestion: "Write “the stairs”." },
    { extract: "a oil lamp", issue: "Use “an” before a vowel sound.", category: "grammar", severity: "medium", suggestion: "an oil lamp" },
  ],
};

async function openAiTools(page) {
  await page.locator("#tab-bar-ai-toggle").click();
  await expect(page.locator("#ai-sidebar")).toBeVisible();
}

test("AI tools ask for a provider when none is set up", async ({ page }) => {
  await page.goto("/");
  await openAiTools(page);
  await expect(page.locator(".ai-provider")).toContainText("No AI provider set up");
  await page.locator('.ai-tool-btn[data-tool="story"]').click();
  await expect(page.locator(".ai-error")).toContainText("No AI provider is configured");
  await page.locator('.ai-error [data-ai-action="settings"]').click();
  await expect(page.locator("#setting-ai-url")).toBeVisible();
});

test("Settings shows which provider the URL points at", async ({ page }) => {
  await page.goto("/");
  await page.locator(".menu-trigger[data-menu=\"file\"]").click();
  await page.locator("[data-action=\"settings\"]").click();
  await page.locator("#setting-ai-url").fill("https://openrouter.ai/api/v1");
  await expect(page.locator("#setting-ai-detected")).toContainText("Detected: OpenRouter");
  await page.locator("#setting-ai-url").fill("https://api.anthropic.com");
  await expect(page.locator("#setting-ai-detected")).toContainText("Leave the model empty to use claude-opus-5-5");
  await page.locator("#setting-ai-model").fill("claude-sonnet-5-5");
  await page.locator(".modal-actions [data-action=\"save\"]").click();
  await openAiTools(page);
  await expect(page.locator(".ai-provider")).toHaveText("Anthropic (Claude) · claude-sonnet-5-5");
});

test("a Claude review underlines passages and explains them in bubbles", async ({ page }) => {
  await configureAi(page, { aiUrl: "https://api.anthropic.com", aiKey: "sk-ant-test", aiModel: "" });
  let request = null;
  await page.route("https://api.anthropic.com/v1/messages*", async route => {
    request = route.request().postDataJSON();
    await new Promise(r => setTimeout(r, 300));
    await route.fulfill({ status: 200, contentType: "text/event-stream", body: anthropicStream(JSON.stringify(GRAMMAR_REVIEW)) });
  });

  await page.goto("/");
  await typeInEditor(page, CHAPTER);
  await openAiTools(page);
  await expect(page.locator(".ai-provider")).toHaveText("Anthropic (Claude) · claude-opus-5-5");
  await page.locator('.ai-tool-btn[data-tool="grammar"]').click();
  await expect(page.locator(".ai-loading")).toContainText("Grammar review of Untitled-1");

  await expect(page.locator(".ai-issue")).toHaveCount(2);
  expect(request.model).toBe("claude-opus-5-5");
  expect(request.system).toContain("# AGENT_EDITOR.md");
  expect(request.messages[0].content[0].text).toContain(CHAPTER);
  expect(request.messages[0].content[1].text).toContain("# GRAMMAR.md");

  await expect(page.locator(".ai-summary")).toHaveText(GRAMMAR_REVIEW.summary);
  await expect(page.locator(".cm-ai-issue")).toHaveText(["the the stairs", "a oil lamp"]);

  // Bubble → passage
  await page.locator('.ai-issue', { hasText: "Use “an”" }).click();
  await expect(page.locator(".cm-ai-active")).toHaveText("a oil lamp");
  // Passage → bubble
  await page.locator(".cm-ai-issue", { hasText: "the the stairs" }).click();
  await expect(page.locator(".ai-issue.active")).toContainText("Repeated word.");

  // Dismiss removes the bubble and its underline
  await page.locator('.ai-issue.active [data-ai-action="dismiss"]').click();
  await expect(page.locator(".ai-issue")).toHaveCount(1);
  await expect(page.locator(".cm-ai-issue")).toHaveText(["a oil lamp"]);
});

test("an OpenRouter review goes through chat completions", async ({ page }) => {
  await configureAi(page, { aiUrl: "https://openrouter.ai/api/v1", aiKey: "sk-or-test", aiModel: "vendor/some-model" });
  let request = null;
  await page.route("https://openrouter.ai/api/v1/chat/completions", async route => {
    request = { body: route.request().postDataJSON(), auth: route.request().headers()["authorization"] };
    const content = "Here is the review:\n```json\n" + JSON.stringify(GRAMMAR_REVIEW) + "\n```";
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { content }, finish_reason: "stop" }] }) });
  });

  await page.goto("/");
  await typeInEditor(page, CHAPTER);
  await openAiTools(page);
  await page.locator('.ai-tool-btn[data-tool="story"]').click();
  await expect(page.locator(".cm-ai-issue")).toHaveCount(2);
  expect(request.auth).toBe("Bearer sk-or-test");
  expect(request.body.model).toBe("vendor/some-model");
  expect(request.body.messages[1].content).toContain("PASS 1 — Story & Structure");
  await expect(page.locator(".ai-model-note")).toHaveText("OpenRouter · vendor/some-model");
});

test("a review stays with its tab", async ({ page }) => {
  await configureAi(page, { aiUrl: "https://api.anthropic.com", aiKey: "sk-ant-test", aiModel: "" });
  await page.route("https://api.anthropic.com/v1/messages*", route =>
    route.fulfill({ status: 200, contentType: "text/event-stream", body: anthropicStream(JSON.stringify(GRAMMAR_REVIEW)) }));

  await page.goto("/");
  await typeInEditor(page, CHAPTER);
  await openAiTools(page);
  await page.locator('.ai-tool-btn[data-tool="grammar"]').click();
  await expect(page.locator(".cm-ai-issue")).toHaveCount(2);

  await page.locator(".tab-bar-add").click();
  await expect(page.locator(".cm-ai-issue")).toHaveCount(0);
  await expect(page.locator(".ai-placeholder")).toBeVisible();

  await page.locator(".tab").first().click();
  await expect(page.locator(".cm-ai-issue")).toHaveCount(2);
  await expect(page.locator(".ai-issue")).toHaveCount(2);
});

test("API errors are explained in the AI tools bar", async ({ page }) => {
  await configureAi(page, { aiUrl: "https://api.anthropic.com", aiKey: "sk-ant-bad", aiModel: "" });
  await page.route("https://api.anthropic.com/v1/messages*", route => route.fulfill({
    status: 401, contentType: "application/json",
    body: JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }),
  }));
  await page.goto("/");
  await openAiTools(page);
  await page.locator('.ai-tool-btn[data-tool="pacing"]').click();
  await expect(page.locator(".ai-error")).toContainText("Anthropic rejected the API key");
});

test("switching and closing tabs shows each tab's own text", async ({ page }) => {
  await page.goto("/");
  await typeInEditor(page, "First tab text.");
  await page.locator(".tab-bar-add").click();
  await page.locator(".cm-content").click();
  await page.keyboard.insertText("Second tab text.");

  await page.locator(".tab").first().click();
  await expect(page.locator(".cm-content")).toHaveText("First tab text.");
  await page.locator(".tab").nth(1).click();
  await expect(page.locator(".cm-content")).toHaveText("Second tab text.");

  // Close the active (second) tab without saving: the first tab's text comes back
  await page.locator(".tab.active .tab-close").click();
  await page.locator(".modal [data-action=\"close\"]").click();
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.locator(".cm-content")).toHaveText("First tab text.");
});

test("AI Prompts menu opens the bundled editorial guides", async ({ page }) => {
  await page.goto("/");
  await page.locator(".menu-item[data-action=\"open-prompt\"][data-path=\"AGENT_EDITOR\"]").evaluate(el => el.click());
  await expect(page.locator(".cm-content")).toContainText("AGENT_EDITOR.md");
  await expect(page.locator(".cm-content")).toContainText("Before analyzing the chapter");
});

// ── US-020: LanguageTool ──

/** A fake LanguageTool server: flags "teh" (spelling) and "It were" (grammar). Records requests. */
async function fakeLanguageTool(page, url = /https:\/\/api\.languagetool(plus)?\.(org|com)\/v2\/check/, status = 200) {
  const requests = [];
  await page.route(url, async route => {
    const params = new URLSearchParams(route.request().postData() || "");
    requests.push({ url: route.request().url(), params: Object.fromEntries(params) });
    if (status !== 200) return route.fulfill({ status, body: "Error: denied" });
    const parts = JSON.parse(params.get("data")).annotation;
    const text = parts.map(p => p.text ?? p.markup).join("");
    const matches = [];
    for (const m of text.matchAll(/\bteh\b/g)) {
      matches.push({ message: "Possible spelling mistake found.", offset: m.index, length: 3, replacements: [{ value: "the" }, { value: "ten" }],
        rule: { id: "MORFOLOGIK_RULE_EN_US", issueType: "misspelling", category: { id: "TYPOS", name: "Possible Typo" } } });
    }
    for (const m of text.matchAll(/\bIt were\b/g)) {
      matches.push({ message: "The verb ‘were’ does not agree with ‘It’.", offset: m.index + 3, length: 4, replacements: [{ value: "was" }],
        rule: { id: "IT_VBZ", issueType: "grammar", category: { id: "GRAMMAR", name: "Grammar" } } });
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ matches }) });
  });
  return requests;
}

test("LanguageTool can be turned on from the View menu and lists problems in the right sidebar", async ({ page }) => {
  const requests = await fakeLanguageTool(page);
  await page.goto("/");
  await typeInEditor(page, "She saw teh light. It were late.");
  await openView(page);
  await viewItem(page, "toggle-languagetool").click();

  await expect(page.locator("#ai-sidebar")).toBeVisible();
  await expect(page.locator(".right-tab.active")).toHaveText("LanguageTool");
  await expect(page.locator(".lt-issue")).toHaveCount(2, { timeout: 10000 });
  await expect(page.locator("#lt-panel .ai-provider")).toHaveText("LanguageTool (free)");
  await expect(page.locator(".lt-status")).toHaveText("2 problems");

  // Underlined in the text; the built-in checker is replaced, so nothing is underlined twice
  await expect(page.locator(".cm-lintRange.cm-lt-spelling")).toHaveText("teh");
  await expect(page.locator(".cm-lintRange.cm-lt-grammar")).toHaveText("were");
  await expect(page.locator("[class*='cm-spell-']")).toHaveCount(0);

  const sent = requests[0].params;
  expect(sent.language).toBe("auto");
  expect(sent.preferredVariants).toBe("en-US");
  expect(sent.username).toBeUndefined();

  await openView(page);
  await expect(viewItem(page, "toggle-languagetool")).toContainText("✓");
  await expect(viewItem(page, "toggle-spellcheck")).toContainText("LanguageTool on");
});

test("fixes from the LanguageTool panel change the text, and the choice persists", async ({ page }) => {
  await fakeLanguageTool(page);
  await page.addInitScript(() => localStorage.setItem("flaire-settings", JSON.stringify({ version: 2, ltEnabled: true })));
  await page.goto("/");
  await typeInEditor(page, "She saw teh light. It were late.");
  await page.locator("#tab-bar-ai-toggle").click();
  await page.locator('.right-tab[data-pane="lt"]').click();
  await expect(page.locator(".lt-issue")).toHaveCount(2, { timeout: 10000 });

  await page.locator(".lt-issue.lt-spelling .lt-fix", { hasText: "the" }).first().click();
  await expect(page.locator(".cm-content")).toContainText("She saw the light.");
  await expect(page.locator(".lt-issue")).toHaveCount(1, { timeout: 10000 });

  // Ignore the grammar problem
  await page.locator(".lt-issue.lt-grammar [data-lt-action=\"ignore\"]").click();
  await expect(page.locator(".lt-issue")).toHaveCount(0, { timeout: 10000 });
  await expect(page.locator(".lt-status")).toHaveText("No problems found");
});

test("a LanguageTool Premium account is configured in Settings", async ({ page }) => {
  const requests = await fakeLanguageTool(page);
  await page.goto("/");
  await page.locator(".menu-trigger[data-menu=\"file\"]").click();
  await page.locator("[data-action=\"settings\"]").click();
  await expect(page.locator("#setting-lt-service")).toContainText("Uses LanguageTool (free)");
  await page.locator("#setting-lt-username").fill("writer@example.org");
  await expect(page.locator("#setting-lt-service")).toContainText("needs both the username and the API key");
  await page.locator("#setting-lt-key").fill("premium-key");
  await expect(page.locator("#setting-lt-service")).toContainText("Uses LanguageTool Premium");
  await page.locator("#setting-lt-language").selectOption("en-GB");
  await page.locator("#setting-lt-enabled").check();
  await page.locator(".modal-actions [data-action=\"save\"]").click();

  await typeInEditor(page, "She saw teh light.");
  await expect(page.locator(".lt-issue")).toHaveCount(1, { timeout: 10000 });
  const last = requests[requests.length - 1];
  expect(last.url).toBe("https://api.languagetoolplus.com/v2/check");
  expect(last.params).toMatchObject({ username: "writer@example.org", apiKey: "premium-key", language: "en-GB" });
  await expect(page.locator("#lt-panel .ai-provider")).toHaveText("LanguageTool Premium");
});

test("LanguageTool errors are explained, and turning it off brings back the built-in check", async ({ page }) => {
  await fakeLanguageTool(page, /https:\/\/api\.languagetool(plus)?\.(org|com)\//, 403);
  await page.addInitScript(() => localStorage.setItem("flaire-settings", JSON.stringify({ version: 2, ltEnabled: true, ltUsername: "a@b.c", ltApiKey: "wrong" })));
  await page.goto("/");
  await typeInEditor(page, "Teh storm.");
  await page.locator("#tab-bar-ai-toggle").click();
  await page.locator('.right-tab[data-pane="lt"]').click();
  await expect(page.locator("#lt-panel .ai-error")).toContainText("rejected the username or API key", { timeout: 10000 });

  await openView(page);
  await viewItem(page, "toggle-languagetool").click();
  await expect(page.locator("#lt-panel")).toContainText("LanguageTool is off.");
  await expect(page.locator(".cm-lintRange.cm-spell-spelling")).toHaveText("Teh", { timeout: 10000 });
});


// ── US-021: book history ──

async function createBook(page, title = "My Novel") {
  await page.addInitScript(installFakeTauri);
  await page.goto("/");
  await page.locator(".menu-trigger[data-menu=\"file\"]").click();
  await page.locator("[data-action=\"new-project\"]").click();
  await page.locator("#project-title").fill(title);
  await page.locator(".new-project-modal [data-action=\"browse\"]").click();
  await page.locator(".new-project-modal [data-action=\"create\"]").click();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("chapter001.md");
}

async function openChanges(page) {
  await page.locator('.left-tab[data-pane="changes"]').click();
  await expect(page.locator("#changes-pane")).toBeVisible();
}

test("a new book keeps a history: each save is listed in Changes with its differences", async ({ page }) => {
  await createBook(page);
  await openChanges(page);
  await expect(page.locator(".change-summary")).toHaveText(["Started the book"]);
  await expect(page.locator(".changes-day")).toHaveText("Today");

  await typeInEditor(page, "# Chapter 1\n\nThe storm came at noon.\n\nShe was afraid.\n\nThe door banged.\n");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.locator(".change-summary").first()).toHaveText("Saved chapter001.md");

  await typeInEditor(page, "# Chapter 1\n\nThe storm came at dusk.\n\nThe door banged.\n");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.locator(".change-summary")).toHaveCount(3);
  const head = await page.evaluate(() => window.__fakeFs.files.get("/books/My Novel/.git/HEAD"));
  expect(head).toBe("ref: refs/heads/main\n");

  // Open the latest change and its file
  await page.locator(".change-head").first().click();
  await expect(page.locator(".change-file")).toHaveCount(1);
  await expect(page.locator(".change-file .change-badge")).toHaveText("M");
  await page.locator(".change-file-open").click();
  const viewer = page.locator(".diff-modal");
  await expect(viewer.locator("h2")).toHaveText("Chapters/chapter001.md");
  await expect(viewer.locator("del")).toHaveText(["noon", /She was afraid\./]);
  await expect(viewer.locator("ins")).toHaveText(["dusk"]);

  // Put the deleted paragraph back: the editor changes, unsaved and undoable
  const putBack = viewer.locator(".diff-change").nth(1).locator('[data-diff-action="put-back"]');
  await putBack.click();
  await expect(putBack).toHaveText("Put back ✓");
  await expect(page.locator(".cm-content")).toContainText("She was afraid.");
  await expect(page.locator(".cm-content")).toContainText("The storm came at dusk.");
  await expect(page.locator(".tab.active")).toContainText("chapter001.md *");

  await page.keyboard.press("Escape");
  await expect(page.locator(".diff-overlay")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.locator(".change-summary")).toHaveCount(4);
});

// ── US-021: a git remote for the book ──

/** Send https://git.example.test/… to a real local git server, as a remote host would answer. */
async function routeGitHost(page, server) {
  const target = new URL(server.url).origin;
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "authorization, content-type, accept, git-protocol, user-agent",
    "access-control-expose-headers": "*",
  };
  await page.route("https://git.example.test/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const url = new URL(request.url());
    const response = await route.fetch({ url: target + url.pathname.replace(/^\/me/, "") + url.search });
    return route.fulfill({ response, headers: { ...response.headers(), ...cors } });
  });
}

test("a book's history can be pushed to a remote set at the bottom of Changes", async ({ page }) => {
  const server = await startGitServer({ username: "writer", password: "tok3n" });
  try {
    await routeGitHost(page, server);
    await createBook(page);
    await openChanges(page);
    const bar = page.locator(".changes-remote");
    await expect(bar.locator(".changes-remote-url")).toHaveText("No remote");
    await expect(bar.locator(".changes-push")).toBeDisabled();
    await expect(bar.locator(".changes-push")).toHaveAttribute("title", "Set a remote to push the history");

    await bar.locator(".changes-remote-edit").click();
    const dialog = page.locator(".remote-dialog");
    await expect(dialog.locator("h2")).toHaveText("Remote repository");
    await dialog.locator("#remote-url").fill("git@git.example.test:me/book.git");
    await dialog.locator('[data-action="save"]').click();
    await expect(dialog.locator(".remote-error")).toContainText("SSH addresses (git@…) can't be used");
    await dialog.locator("#remote-url").fill("https://git.example.test/me/book.git");
    await dialog.locator("#remote-username").fill("writer");
    await dialog.locator("#remote-token").fill("wrong");
    await dialog.locator("#remote-token").press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(bar.locator(".changes-remote-url")).toHaveText("git.example.test/me/book");
    await expect(page.locator("#word-count")).toHaveText("Remote set to git.example.test/me/book");
    // The address is in the book's git config; the token stays in Flaire's settings
    const config = await page.evaluate(() => window.__fakeFs.files.get("/books/My Novel/.git/config"));
    expect(config).toContain("url = https://git.example.test/me/book.git");
    expect(config).not.toContain("wrong");

    await bar.locator(".changes-push").click();
    await expect(page.locator("#word-count")).toHaveText("git.example.test/me/book refused the username or token. Check them in the remote settings.");
    await expect(page.locator("#word-count")).toHaveClass(/error/);
    expect(server.head()).toBeNull();

    await bar.locator(".changes-remote-edit").click();
    await expect(dialog.locator("#remote-username")).toHaveValue("writer");
    await dialog.locator("#remote-token").fill("tok3n");
    await dialog.locator('[data-action="save"]').click();
    await bar.locator(".changes-push").click();
    await expect(page.locator("#word-count")).toHaveText("Pushed the history to git.example.test/me/book");
    const local = await page.evaluate(() => window.__fakeFs.files.get("/books/My Novel/.git/refs/heads/main"));
    expect(server.head()).toBe(String(local).trim());
    expect(server.lastMessage()).toMatch(/· Started the book$/);

    // Later saves go up with the next push
    await typeInEditor(page, "# Chapter 1\n\nThe storm came.\n");
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.locator(".change-summary").first()).toHaveText("Saved chapter001.md");
    await bar.locator(".changes-push").click();
    await expect.poll(() => server.lastMessage()).toMatch(/· Saved Chapters\/chapter001\.md$/);

    // Removing the remote turns Push off again
    await bar.locator(".changes-remote-edit").click();
    await dialog.locator('[data-action="remove"]').click();
    await expect(bar.locator(".changes-remote-url")).toHaveText("No remote");
    await expect(bar.locator(".changes-push")).toBeDisabled();
  } finally {
    await server.close();
  }
});

test("deleted files can be recovered from Changes", async ({ page }) => {
  await createBook(page);
  await page.locator('.sidebar-entry[data-name="chapter002.md"]').hover();
  await page.locator('.sidebar-entry[data-name="chapter002.md"] .sidebar-delete').click();
  await expect(page.locator(".explorer-confirm p")).toHaveText("Delete “chapter002.md”? You can get it back from Changes.");
  await page.locator('.explorer-confirm [data-action="confirm"]').click();
  await expect(page.locator('.sidebar-entry[data-name="chapter002.md"]')).toHaveCount(0);

  await openChanges(page);
  await expect(page.locator(".change-summary").first()).toHaveText("Deleted chapter002.md");
  await page.locator(".change-head").first().click();
  await expect(page.locator(".change-file.change-deleted .change-badge")).toHaveText("D");
  await page.locator(".change-recover").click();

  await expect(page.locator(".tab.active .tab-title")).toHaveText("chapter002.md");
  await expect(page.locator(".cm-content")).toContainText("Chapter 2");
  await expect(page.locator(".change-summary").first()).toHaveText("Recovered chapter002.md");
  await page.locator('.left-tab[data-pane="explorer"]').click();
  await expect(page.locator('.sidebar-entry[data-name="chapter002.md"]')).toBeVisible();
});

test("renames are recorded, and a folder that isn't a book can start a history", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  await page.addInitScript(() => {
    window.__fakeFs.dirs.add("/books/Notes");
    window.__fakeFs.files.set("/books/Notes/ideas.md", "# Ideas\n");
  });
  await page.goto("/");
  await page.locator(".menu-trigger[data-menu=\"file\"]").click();
  await page.locator("[data-action=\"open-folder\"]").click();
  await page.locator('.convert-modal [data-action="plain"]').click();
  await page.locator('.sidebar-entry[data-name="Notes"]').click();

  await openView(page);
  await viewItem(page, "open-changes").click();
  await expect(page.locator("#changes-pane")).toContainText("This folder isn't a book project");
  await page.locator(".changes-turn-on").click();
  await expect(page.locator(".change-summary")).toHaveText(["Started keeping history"]);

  await page.locator('.left-tab[data-pane="explorer"]').click();
  await page.locator('.sidebar-entry[data-name="ideas.md"]').dblclick();
  await page.locator(".sidebar-name-input").fill("plot-ideas.md");
  await page.locator(".sidebar-name-input").press("Enter");
  await expect(page.locator('.sidebar-entry[data-name="plot-ideas.md"]')).toBeVisible();
  await openChanges(page);
  await expect(page.locator(".change-summary").first()).toHaveText("Renamed ideas.md to plot-ideas.md");
});

test("history can be turned off in Settings", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("flaire-settings", JSON.stringify({ version: 2, historyEnabled: false })));
  await createBook(page);
  await openChanges(page);
  await expect(page.locator("#changes-pane")).toContainText("History is turned off.");
  const gitFiles = await page.evaluate(() => [...window.__fakeFs.files.keys()].filter(f => f.includes("/.git/")));
  expect(gitFiles).toEqual([]);
  await page.locator('[data-changes-action="settings"]').click();
  await expect(page.locator("#setting-history")).not.toBeChecked();
});

// ── US-022: full screen ──

test("full screen shows only the page, and Esc brings everything back", async ({ page }) => {
  await page.goto("/");
  await typeInEditor(page, "# Chapter 1\n\nThe storm had been building since noon.\n");
  const chrome = [".menu-bar", ".tab-bar", ".status-bar"];

  await openView(page);
  await expect(viewItem(page, "toggle-full-screen")).toContainText("⇧⌘F");
  await viewItem(page, "toggle-full-screen").click();
  await expect(page.locator("body")).toHaveClass(/full-screen/);
  for (const sel of chrome) await expect(page.locator(sel)).toBeHidden();
  await expect(page.locator(".full-screen-hint")).toHaveText("Press Esc to leave full screen");
  await expect(page.locator(".editor-container .cm-editor")).toBeVisible();

  // The page fills the screen, and writing goes on
  const desk = await page.locator(".editor-container").boundingBox();
  const viewport = page.viewportSize();
  expect(desk.width).toBe(viewport.width);
  expect(desk.height).toBe(viewport.height);
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText("Mara climbed.");
  await expect(page.locator(".cm-content")).toContainText("Mara climbed.");

  await page.keyboard.press("Escape");
  await expect(page.locator("body")).not.toHaveClass(/full-screen/);
  for (const sel of chrome) await expect(page.locator(sel)).toBeVisible();
  await expect(page.locator(".full-screen-hint")).toHaveCount(0);
});

test("full screen toggles with the keyboard, and Esc closes the search panel first", async ({ page }) => {
  await page.goto("/");
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+Shift+F");
  await expect(page.locator("body")).toHaveClass(/full-screen/);

  await page.keyboard.press("ControlOrMeta+f");
  await expect(page.locator(".cm-search")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".cm-search")).toHaveCount(0);
  await expect(page.locator("body")).toHaveClass(/full-screen/);

  await page.keyboard.press("F11");
  await expect(page.locator("body")).not.toHaveClass(/full-screen/);
});

// ── US-024: productivity tools ──

function seedStats(page, days) {
  return page.addInitScript(d => {
    const now = new Date();
    const stored = {};
    d.forEach(([ago, minutes, lines, words]) => {
      const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago);
      const key = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
      stored[key] = { minutes, lines, words, pomodoros: 0 };
    });
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("flaire-productivity", JSON.stringify({ days: stored }));
      sessionStorage.setItem("seeded", "1");
    }
  }, days);
}

test("the Writing Forest doesn't show on a first start, and opens from Tools", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".cm-content")).toBeVisible();
  await expect(page.locator("#forest-page")).toHaveCount(0);

  // Writing grows today's tree
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("\nThe storm had been building since noon.\nMara climbed.");
  await page.locator('.menu-trigger[data-menu="tools"]').click();
  await page.locator('[data-action="open-forest"]').click();
  await expect(page.locator("#forest-page")).toBeVisible();
  await expect(page.locator('[data-stat="today-lines"] .forest-tile-value')).toHaveText("2");
  await expect(page.locator('[data-stat="today-words"] .forest-tile-value')).toHaveText("9");
  await expect(page.locator('[data-stat="today-minutes"] .forest-tile-value')).toHaveText(/^[12]$/);
  await expect(page.locator(".forest-tree").last().locator(".pine-tier")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("#forest-page")).toHaveCount(0);
});

test("the Writing Forest greets you on the first start of the day once you have written", async ({ page }) => {
  await seedStats(page, [[1, 45, 33, 900], [2, 10, 2, 120], [4, 60, 61, 1500]]);
  await page.goto("/");
  await expect(page.locator("#forest-page")).toBeVisible();
  await expect(page.locator(".forest-tree")).toHaveCount(14);
  await expect(page.locator(".forest-tree").nth(12).locator(".pine-tier")).toHaveCount(4); // 33 lines yesterday
  await expect(page.locator(".forest-tree").nth(9).locator(".pine-tier")).toHaveCount(6);
  await expect(page.locator(".forest-tree").nth(10).locator(".pine-seed")).toHaveCount(1); // nothing 3 days ago
  await expect(page.locator('[data-stat="streak"] .forest-tile-value')).toHaveText("2");
  await expect(page.locator('[data-stat="week-words"] .forest-tile-value')).toHaveText("2,520");
  await expect(page.locator(".forest-chart")).toHaveCount(2);

  await page.locator(".forest-chart").first().locator(".chart-col").nth(12).hover();
  await expect(page.locator(".forest-tooltip")).toContainText("900 words");

  await page.locator(".forest-write").click();
  await expect(page.locator("#forest-page")).toHaveCount(0);
  // Not again the same day
  await page.reload();
  await expect(page.locator(".cm-content")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator("#forest-page")).toHaveCount(0);

  // Turned off, it doesn't show the next day either
  await page.evaluate(() => localStorage.removeItem("flaire-forest-shown"));
  await page.reload();
  await expect(page.locator("#forest-page")).toBeVisible();
  await page.locator(".forest-on-start").uncheck();
  await page.locator(".forest-write").click();
  await page.evaluate(() => localStorage.removeItem("flaire-forest-shown"));
  await page.reload();
  await expect(page.locator(".cm-content")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator("#forest-page")).toHaveCount(0);
});

test("a pomodoro runs from the Tools menu, with a tomato while it runs", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  const tools = () => page.locator('.menu-trigger[data-menu="tools"]').click();
  const toolItems = page.locator('[data-panel="tools"] .menu-item');

  await tools();
  await expect(toolItems).toHaveText(["Start Pomodoro25 min", "Stop Pomodoro", "Pomodoro Settings…", "Background Sounds…", "Stats…", "Writing Forest & Stats", "Tasks…books only", "Advanced Formatting", "Show Markdown Source"]);
  await expect(toolItems.nth(1)).toHaveClass(/menu-item-muted/);
  await expect(page.locator("#pomodoro-timer")).toBeHidden();
  await toolItems.nth(0).click();
  await expect(page.locator("#pomodoro-timer .tomato-icon")).toBeVisible();
  await expect(page.locator("#pomodoro-timer")).toHaveText("25:00");

  await page.clock.runFor(61000);
  await expect(page.locator("#pomodoro-timer")).toHaveText("23:59");
  await tools();
  await expect(toolItems.nth(0)).toHaveClass(/menu-item-muted/);
  await expect(page.locator('[data-action="stop-pomodoro"]')).toContainText("left");
  await page.keyboard.press("Escape");

  await page.clock.runFor(24 * 60000);
  await expect(page.locator("#pomodoro-timer")).toBeHidden();
  await expect(page.locator(".status-bar")).toContainText("Pomodoro done: 25 minutes");
  await tools();
  await page.locator('[data-action="open-forest"]').click();
  await expect(page.locator('[data-stat="today-pomodoros"] .forest-tile-value')).toHaveText("1");
});

test("Pomodoro Settings sets the length, and the timer stops from Tools or the tomato", async ({ page }) => {
  await page.goto("/");
  const tools = () => page.locator('.menu-trigger[data-menu="tools"]').click();
  await tools();
  await page.locator('[data-action="pomodoro-settings"]').click();
  await expect(page.locator("#setting-pomodoro")).toHaveValue("25");
  await page.locator("#setting-pomodoro").fill("50");
  await page.locator('.modal [data-action="save"]').click();

  await tools();
  await expect(page.locator('[data-action="start-pomodoro"]')).toContainText("50 min");
  await page.locator('[data-action="start-pomodoro"]').click();
  await expect(page.locator("#pomodoro-timer")).toHaveText(/^(50:00|49:5\d)$/);
  await tools();
  await page.locator('[data-action="stop-pomodoro"]').click();
  await expect(page.locator("#pomodoro-timer")).toBeHidden();

  await tools();
  await page.locator('[data-action="start-pomodoro"]').click();
  await page.locator("#pomodoro-timer").click();
  await expect(page.locator("#pomodoro-timer")).toBeHidden();
});


test("the interface language changes from Settings, live", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".menu-trigger").first()).toHaveText("File");
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="settings"]').click();
  await expect(page.locator("#setting-ui-language option")).toHaveText([/^Same as the system/, "English", "Español", "Français", "Deutsch", "Italiano", "Português", "Euskara"]);
  await expect(page.locator("#setting-lt-language option")).toHaveCount(50); // "auto" and 49 languages
  await page.locator("#setting-ui-language").selectOption("es");
  await page.locator('.modal-actions [data-action="save"]').click();

  await expect(page.locator(".menu-trigger")).toHaveText(["Archivo", "Edición", "Herramientas", "Ver"]);
  await expect(page.locator("#word-count")).toContainText("Palabras:");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await page.locator('.menu-trigger[data-menu="edit"]').click();
  await page.locator('[data-action="find"]').click();
  await expect(page.locator(".cm-search [name=search]")).toHaveAttribute("placeholder", "Buscar");

  // The choice is kept, and other languages work too
  await page.reload();
  await expect(page.locator(".menu-trigger").first()).toHaveText("Archivo");
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="settings"]').click();
  await expect(page.locator(".modal h2")).toHaveText("Ajustes");
  await page.locator("#setting-ui-language").selectOption("de");
  await page.locator('.modal-actions [data-action="save"]').click();
  await expect(page.locator(".menu-trigger").first()).toHaveText("Datei");
});

test("the interface follows the system language, with Spanish spelling", async ({ browser }) => {
  const context = await browser.newContext({ locale: "es-ES" });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator(".menu-trigger").first()).toHaveText("Archivo");
  await typeInEditor(page, "¿Dónde está el faro? El perro perro corría por el kampo.");
  await expect(page.locator(".cm-lintRange-error")).toHaveText("kampo", { timeout: 15000 });
  await expect(page.locator(".cm-lintRange-warning")).toHaveText("perro perro");
  await page.locator(".cm-lintRange-error").hover();
  await expect(page.locator(".cm-tooltip-lint")).toContainText("Palabra desconocida");
  await expect(page.locator(".cm-tooltip-lint .cm-diagnosticAction", { hasText: /^campo$/ })).toBeVisible();
  await context.close();
});

// US-031: Basque
test("in a Basque system the interface is in Basque, with Basque spelling from Hunspell", async ({ browser }) => {
  const context = await browser.newContext({ locale: "eu-ES" });
  const page = await context.newPage();
  // (Tauri isn't there in these tests: only the spelling engine's errors count)
  const errors = [];
  page.on("console", m => { if (m.type() === "error" && /spell|wasm|hunspell/i.test(m.text())) errors.push(m.text()); });
  await page.goto("/");
  await expect(page.locator(".menu-trigger")).toHaveText(["Fitxategia", "Editatu", "Tresnak", "Ikusi"]);
  await expect(page.locator("html")).toHaveAttribute("lang", "eu");
  await typeInEditor(page, "Ekaitza eguerditik ari zen indartzen. Gizonarekn hitz egin zuen etxeetako atarian.");
  await expect(page.locator(".cm-lintRange-error")).toHaveText("Gizonarekn", { timeout: 20000 });
  await page.locator(".cm-lintRange-error").hover();
  await expect(page.locator(".cm-tooltip-lint")).toContainText("Hitz ezezaguna: “Gizonarekn”");
  await page.locator(".cm-tooltip-lint .cm-diagnosticAction", { hasText: /^Gizonarekin$/ }).click();
  await expect(page.locator(".cm-content")).toContainText("Gizonarekin hitz egin zuen");
  await expect(page.locator(".cm-lintRange-error")).toHaveCount(0);

  // Settings: Basque is a built-in dictionary, and LanguageTool's lack of Basque is explained
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="settings"]').click();
  await expect(page.locator(".modal h2")).toHaveText("Ezarpenak");
  await expect(page.locator("#setting-spell-language")).toHaveValue("eu");
  await expect(page.locator("#setting-spell-language option:checked")).toHaveText("Euskara");
  await expect(page.locator(".settings-hint", { hasText: "LanguageToolek ez du euskara onartzen" })).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});

// US-032: background sounds
test("Tools → Background Sounds… mixes sounds that keep playing while you write", async ({ page }) => {
  await page.goto("/");
  await page.locator('.menu-trigger[data-menu="tools"]').click();
  await page.locator('[data-action="open-sounds"]').click();
  const dialog = page.locator(".sounds-modal");
  await expect(dialog.locator("h2")).toHaveText("Background Sounds");
  await expect(dialog.locator(".sounds-group h3")).toHaveText(["Nature", "Indoors", "Noise", "Binaural beats"]);
  await expect(dialog.locator(".sound-toggle")).toHaveCount(16);
  await expect(dialog.locator(".sounds-play")).toBeDisabled(); // nothing on yet

  // Turning a sound on plays it
  const rain = dialog.locator('.sound-toggle[data-sound="rain"]');
  await rain.click();
  await expect(rain).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.locator(".sounds-play")).toHaveText("Pause");
  await expect(page.locator("#sounds-status")).toBeVisible();
  // It really makes sound: the level meter moves
  await expect.poll(() => dialog.locator(".sounds-meter-fill").evaluate(el => parseFloat(el.style.width) || 0), { timeout: 5000 }).toBeGreaterThan(0);

  // A ready-made mix replaces what's on
  await dialog.locator('.sounds-mix[data-mix="seaside"]').click();
  await expect(dialog.locator('.sound-toggle[aria-pressed="true"]')).toHaveCount(3);
  await expect(dialog.locator('.sounds-mix[data-mix="seaside"]')).toHaveAttribute("aria-pressed", "true");
  await dialog.locator('.sound-volume[data-sound="waves"]').fill("30");

  // Closing the window keeps the sounds; the menu says so and can pause them
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#sounds-status")).toBeVisible();
  await page.locator('.menu-trigger[data-menu="tools"]').click();
  await expect(page.locator('[data-action="open-sounds"]')).toHaveText("Background Sounds…playing");
  await page.locator('[data-action="pause-sounds"]').click();
  await expect(page.locator("#sounds-status")).toBeHidden();

  // The mix is kept, but sound never starts by itself
  await page.reload();
  await expect(page.locator("#sounds-status")).toBeHidden();
  await page.locator('.menu-trigger[data-menu="tools"]').click();
  await page.locator('[data-action="open-sounds"]').click();
  await expect(page.locator('.sound-toggle[aria-pressed="true"]')).toHaveCount(3);
  await expect(page.locator('.sound-volume[data-sound="waves"]')).toHaveValue("30");
  await expect(page.locator(".sounds-play")).toHaveText("Play");
  await page.locator(".sounds-play").click();
  await expect(page.locator("#sounds-status")).toBeVisible();
  await page.locator(".sounds-all-off").click();
  await expect(page.locator("#sounds-status")).toBeHidden();
  await expect(page.locator(".sounds-play")).toBeDisabled();
});

test("every background sound renders: not silent, not clipping, and about as loud as the others", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/");
  const levels = await page.evaluate(async () => {
    const { SOUND_IDS, startVoice } = await import("/src/sounds/voices.ts");
    const out = {};
    for (const id of SOUND_IDS) {
      const seconds = id === "storm" ? 14 : 8; // thunder comes after a few seconds
      const ctx = new OfflineAudioContext(2, 22050 * seconds, 22050);
      startVoice(id, ctx, ctx.destination, { horizon: seconds });
      const buffer = await ctx.startRendering();
      let sum = 0, peak = 0, bad = 0;
      for (let ch = 0; ch < 2; ch++) {
        for (const v of buffer.getChannelData(ch)) {
          if (!Number.isFinite(v)) bad++;
          sum += v * v;
          peak = Math.max(peak, Math.abs(v));
        }
      }
      out[id] = { dB: 20 * Math.log10(Math.sqrt(sum / (2 * buffer.length))), peak, bad };
    }
    return out;
  });
  expect(Object.keys(levels)).toHaveLength(16);
  for (const [id, { dB, peak, bad }] of Object.entries(levels)) {
    expect(bad, id).toBe(0);
    expect(peak, id).toBeLessThan(1);
    expect(dB, id).toBeGreaterThan(-34);
    expect(dB, id).toBeLessThan(-12);
  }
});

// US-026: formatting and appearance
test("the format bar has an em dash button for dialogue", async ({ page }) => {
  await page.goto("/");
  const dash = page.locator('.format-button[data-format="em-dash"]');
  await expect(dash).toHaveText("—");
  await expect(dash).toHaveAttribute("title", "Em dash, for dialogue");
  await expect(dash).not.toHaveAttribute("aria-pressed", /.*/);
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await dash.click();
  await page.keyboard.insertText("Who's there? ");
  await dash.click();
  await page.keyboard.insertText("she asked.");
  await expect(page.locator(".cm-content")).toContainText("—Who's there? —she asked.");
  // The text keeps the focus, so typing goes on
  await expect(page.locator(".cm-content")).toBeFocused();
});

test("the format bar writes Markdown and the page shows it formatted", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".format-bar .format-button")).toHaveCount(6);
  // (Keys that move the cursor the same way on macOS, Windows and Linux)
  await typeInEditor(page, "Chapter one\n\nThe storm");

  // Heading from the bar, on the first line
  await page.keyboard.press("ControlOrMeta+Home");
  await page.locator('.format-button[data-format="h2"]').click();
  await expect(page.locator('.format-button[data-format="h2"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".cm-line.cm-md-h2")).toHaveText("## Chapter one"); // the cursor is on it: marks show

  // Bold with the shortcut, on a selected word
  await page.keyboard.press("ControlOrMeta+End");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(page.locator('.format-button[data-format="bold"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('.format-button[data-format="italic"]').click();

  // Away from the cursor the marks are hidden
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(" came.\n\nThen rain.");
  await expect(page.locator(".cm-line.cm-md-h2")).toHaveText("Chapter one");
  await expect(page.locator(".cm-md-strong")).toHaveText("storm");
  await expect(page.locator(".cm-md-em")).toHaveText("storm");

  // Tools → Show Markdown Source shows the marks, and is remembered
  await page.locator('.menu-trigger[data-menu="tools"]').click();
  await page.locator('[data-action="toggle-markdown-source"]').click();
  await expect(page.locator(".cm-content")).toContainText("## Chapter one");
  await expect(page.locator(".cm-content")).toContainText("The ***storm*** came.Then rain.");
  await page.locator('.menu-trigger[data-menu="tools"]').click();
  await expect(page.locator('[data-action="toggle-markdown-source"]')).toContainText("✓");
});

test("advanced formatting adds quote, lists, link and scene break to the bar", async ({ page }) => {
  await page.goto("/");
  await page.locator('.menu-trigger[data-menu="tools"]').click();
  await page.locator('[data-action="toggle-advanced-format"]').click();
  await expect(page.locator(".format-bar .format-button")).toHaveCount(13);

  await typeInEditor(page, "Keep the light burning.");
  await page.locator('.format-button[data-format="quote"]').click();
  await page.keyboard.press("End");
  await page.locator('.format-button[data-format="scene-break"]').click();
  await page.keyboard.insertText("oil");
  await page.locator('.format-button[data-format="bullet"]').click();
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".cm-line.cm-md-quote")).toHaveText("Keep the light burning.");
  await expect(page.locator(".cm-md-scene-break")).toHaveCount(1);
  await expect(page.locator(".cm-md-bullet")).toHaveCount(1); // the cursor is off the list line
  await page.keyboard.press("ControlOrMeta+End");
  await expect(page.locator(".cm-md-bullet")).toHaveCount(0); // on it, the "-" shows
});

test("the format bar can be hidden from the View menu", async ({ page }) => {
  await page.goto("/");
  await page.locator('.menu-trigger[data-menu="view"]').click();
  await page.locator('[data-action="toggle-format-bar"]').click();
  await expect(page.locator(".format-bar")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".format-bar")).toHaveCount(0);
  await expect(page.locator(".menu-trigger").first()).toHaveText("File");
});

test("View → Appearance sets page and background colours and the font, with a live preview", async ({ page }) => {
  await page.goto("/");
  await page.locator('.menu-trigger[data-menu="view"]').click();
  await page.locator('[data-action="open-appearance"]').click();
  const dialog = page.locator(".appearance-modal");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#setting-fonts-status")).toContainText(/Fonts on this computer: \d+|^$/);

  await dialog.locator('[data-swatch="page"][data-value="#f4ecd8"]').click();
  await dialog.locator('[data-swatch="desk"][data-value="#3b4048"]').click();
  await expect(page.locator(".cm-editor")).toHaveCSS("background-color", "rgb(244, 236, 216)");
  await expect(page.locator("#editor-container")).toHaveCSS("background-color", "rgb(59, 64, 72)");

  await dialog.locator("#setting-font-family").selectOption("__other__");
  await dialog.locator("#setting-font-other").fill("Palatino");
  await dialog.locator("#setting-font-size").fill("28");
  await dialog.locator('[data-action="save"]').click();
  await expect(dialog).toHaveCount(0);

  await page.reload();
  await expect(page.locator("#editor-container")).toHaveCSS("background-color", "rgb(59, 64, 72)");
  await expect(page.locator(".cm-scroller")).toHaveCSS("font-family", /Palatino/);
  await expect(page.locator(".cm-editor")).toHaveCSS("font-size", "28px");

  // Cancel puts things back
  await page.locator('.menu-trigger[data-menu="view"]').click();
  await page.locator('[data-action="open-appearance"]').click();
  await dialog.locator('[data-swatch="desk"][data-value="#d9e2d3"]').click();
  await expect(page.locator("#editor-container")).toHaveCSS("background-color", "rgb(217, 226, 211)");
  await page.keyboard.press("Escape");
  await expect(page.locator("#editor-container")).toHaveCSS("background-color", "rgb(59, 64, 72)");
});

test("⌘\\ shows and hides the sidebar (⌘B is bold now)", async ({ page }) => {
  await page.goto("/");
  const sidebar = page.locator("#sidebar");
  const before = await sidebar.evaluate(el => el.classList.contains("collapsed"));
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+Backslash");
  await expect(sidebar).toHaveClass(before ? /^(?!.*collapsed)/ : /collapsed/);
  await page.keyboard.press("ControlOrMeta+Backslash");
  await expect(sidebar).toHaveClass(before ? /collapsed/ : /^(?!.*collapsed)/);
});

test("Open Folder offers to make a plain folder a book and sorts its files", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  await page.addInitScript(() => {
    const fs = window.__fakeFs;
    fs.files.set("/books/chapter-01.md", "# One\n");
    fs.files.set("/books/chapter-02.md", "# Two\n");
    fs.files.set("/books/mara.md", "# Mara\n");
    fs.files.set("/books/notes.md", "# Notes\n");
    fs.dirs.add("/books/Drafts");
  });
  await page.goto("/");
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="open-folder"]').click();

  const dialog = page.locator(".convert-modal");
  await expect(dialog.locator("#convert-title")).toHaveText("Make “books” a Flaire book?");
  await expect(dialog.locator('[data-file="/books/chapter-01.md"]')).toHaveValue("Chapters");
  await expect(dialog.locator('[data-file="/books/notes.md"]')).toHaveValue("");
  await dialog.locator('[data-file="/books/mara.md"]').selectOption("Characters");
  await dialog.locator('[data-section="ARCHIVE"]').uncheck();
  await dialog.locator('[data-action="convert"]').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#word-count")).toContainText("“books” is now a Flaire book");

  const disk = await page.evaluate(() => ({
    dirs: [...window.__fakeFs.dirs].filter(d => d.startsWith("/books/") && !d.includes("/.git")).sort(),
    files: [...window.__fakeFs.files.keys()].filter(f => f.startsWith("/books/") && !f.includes("/.git")).sort(),
  }));
  expect(disk.dirs).toEqual([
    "/books/.flaire", "/books/Chapters", "/books/Characters", "/books/Drafts", "/books/Locations", "/books/Plot",
  ]);
  expect(disk.files).toEqual([
    "/books/.flaire/dictionary.txt", "/books/.flaire/project.json",
    "/books/Chapters/chapter-01.md", "/books/Chapters/chapter-02.md", "/books/Characters/mara.md", "/books/notes.md",
  ]);

  // The explorer shows it as a book, sections first; Changes keeps its history
  await expect(page.locator(".sidebar-root.is-book .sidebar-path")).toHaveText("books");
  await expect(page.locator(".sidebar-tree > .sidebar-entry")).toHaveText(["Chapters", "Characters", "Plot", "Locations", "Drafts", "notes.md"].map(n => new RegExp(n)));
  await openChanges(page);
  await expect(page.locator(".change-summary")).toHaveText(["Started the book"]);

  // Opening it again doesn't ask
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="open-folder"]').click();
  await page.waitForTimeout(300);
  await expect(page.locator(".convert-modal")).toHaveCount(0);
});

test("Open as a plain folder is remembered", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  await page.addInitScript(() => window.__fakeFs.files.set("/books/a.md", "A"));
  await page.goto("/");
  const openFolder = async () => {
    await page.locator('.menu-trigger[data-menu="file"]').click();
    await page.locator('[data-action="open-folder"]').click();
  };
  await openFolder();
  await page.locator('.convert-modal [data-action="plain"]').click();
  await expect(page.locator(".sidebar-root")).not.toHaveClass(/is-book/);
  await expect(page.locator('.sidebar-entry[data-name="a.md"]')).toBeVisible();
  expect(await page.evaluate(() => window.__fakeFs.dirs.has("/books/.flaire"))).toBe(false);
  await openFolder();
  await page.waitForTimeout(300);
  await expect(page.locator(".convert-modal")).toHaveCount(0);
});

test("files can be dragged into another folder, and open tabs follow them", async ({ page }) => {
  await createBook(page);
  await page.locator('.sidebar-entry[data-name="Plot"]').click();
  await expect(page.locator('.sidebar-entry[data-name="main.md"]')).toBeVisible();
  await page.locator('.sidebar-entry[data-name="chapter001.md"]').dragTo(page.locator('.sidebar-entry[data-name="Plot"]'));
  await expect(page.locator('.sidebar-entry[data-path="/books/My Novel/Plot/chapter001.md"]')).toBeVisible();
  await expect(page.locator('.sidebar-entry[data-path="/books/My Novel/Chapters/chapter001.md"]')).toHaveCount(0);
  // The open tab now saves to the new place
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(" Moved.");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.locator(".tab.active .tab-title")).toHaveText("chapter001.md");
  const saved = await page.evaluate(() => ({
    moved: window.__fakeFs.files.get("/books/My Novel/Plot/chapter001.md"),
    old: window.__fakeFs.files.has("/books/My Novel/Chapters/chapter001.md"),
  }));
  expect(saved.moved).toContain("Moved.");
  expect(saved.old).toBe(false);
  await openChanges(page);
  await expect(page.locator(".change-summary").nth(1)).toHaveText("Moved chapter001.md to Plot");
});

test("the explorer adds, renames, moves and deletes files and folders without browser dialogs", async ({ page }) => {
  await createBook(page);
  // The desktop app's web view never shows these, so the explorer must not need them
  page.on("dialog", d => { throw new Error(`unexpected browser dialog: ${d.message()}`); });
  const entry = (path) => page.locator(`.sidebar-entry[data-path="/books/My Novel/${path}"]`);
  const box = page.locator(".sidebar-name-input");

  // New folder from the header, typed in place
  await page.locator(".sidebar-root").click();
  await page.locator(".sidebar-new-dir").click();
  await expect(box).toBeFocused();
  await box.fill("Research");
  await box.press("Enter");
  await expect(entry("Research")).toBeVisible();

  // New file inside it from the right-click menu; no extension → Markdown, and it opens
  await entry("Research").click({ button: "right" });
  await page.locator('.explorer-menu-item[data-action="new-file"]').click();
  await box.fill("Lighthouses");
  await box.press("Enter");
  await expect(entry("Research/Lighthouses.md")).toBeVisible();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("Lighthouses.md");
  await page.locator(".cm-content").click();
  await page.keyboard.insertText("Fresnel lenses.");
  await page.keyboard.press("ControlOrMeta+s");

  // A name that's taken is refused in the tree
  await entry("Research").click({ button: "right" });
  await page.locator('.explorer-menu-item[data-action="new-file"]').click();
  await box.fill("lighthouses.md");
  await box.press("Enter");
  await expect(page.locator(".sidebar-name-error")).toHaveText("There's already a “lighthouses.md” here.");
  await box.press("Escape");
  await expect(box).toHaveCount(0);

  // Rename the file with F2; its tab follows
  await entry("Research/Lighthouses.md").focus();
  await page.keyboard.press("F2");
  await expect(box).toHaveValue("Lighthouses.md");
  await page.keyboard.type("Lamps"); // replaces the selected name, keeps .md
  await page.keyboard.press("Enter");
  await expect(entry("Research/Lamps.md")).toBeVisible();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("Lamps.md");

  // Rename the folder from the ⋯ button
  await entry("Research").hover();
  await entry("Research").locator(".sidebar-more").click();
  await page.locator('.explorer-menu-item[data-action="rename"]').click();
  await box.fill("Notes on lights");
  await box.press("Enter");
  await expect(entry("Notes on lights/Lamps.md")).toBeVisible();

  // Move the folder into Plot with Move to…
  await entry("Notes on lights").click({ button: "right" });
  await page.locator('.explorer-menu-item[data-action="move"]').click();
  const picker = page.locator(".explorer-move");
  await expect(picker.locator(".explorer-move-folder").first()).toHaveText("My Novel");
  await expect(picker.locator(".explorer-move-folder").first()).toBeDisabled();
  await picker.locator('.explorer-move-folder[data-path="/books/My Novel/Plot"]').click();
  await picker.locator('[data-action="move"]').click();
  await expect(entry("Plot/Notes on lights")).toBeVisible();
  const fs = await page.evaluate(() => ({
    lamps: window.__fakeFs.files.get("/books/My Novel/Plot/Notes on lights/Lamps.md"),
    old: window.__fakeFs.dirs.has("/books/My Novel/Research"),
  }));
  expect(fs.lamps).toContain("Fresnel lenses.");
  expect(fs.old).toBe(false);

  // Delete the folder: asks first, Cancel keeps it, Delete removes it and closes its tab
  await entry("Plot/Notes on lights").click({ button: "right" });
  await page.locator('.explorer-menu-item[data-action="delete"]').click();
  await expect(page.locator(".explorer-confirm h2")).toHaveText("Delete folder");
  await page.keyboard.press("Escape");
  await expect(entry("Plot/Notes on lights")).toBeVisible();
  await entry("Plot/Notes on lights").focus();
  await page.keyboard.press("Delete");
  await page.locator('.explorer-confirm [data-action="confirm"]').click();
  await expect(entry("Plot/Notes on lights")).toHaveCount(0);
  await expect(page.locator(".tab-title", { hasText: "Lamps.md" })).toHaveCount(0);
  expect(await page.evaluate(() => window.__fakeFs.dirs.has("/books/My Novel/Plot/Notes on lights"))).toBe(false);
});

test("opening a file inside a book shows the whole book in the explorer", async ({ page }) => {
  await createBook(page);
  // The file dialog answers with window.__dialogPath
  await page.evaluate(() => {
    window.__fakeFs.dirs.add("/elsewhere");
    window.__fakeFs.files.set("/elsewhere/a.md", "A");
    const invoke = window.__TAURI_INTERNALS__.invoke;
    window.__TAURI_INTERNALS__.invoke = (cmd, args, options) =>
      cmd === "plugin:dialog|open" ? Promise.resolve(window.__dialogPath) : invoke(cmd, args, options);
  });
  const pick = (action, path) => page.evaluate(p => { window.__dialogPath = p; }, path)
    .then(() => page.locator('.menu-trigger[data-menu="file"]').click())
    .then(() => page.locator(`[data-action="${action}"]`).click());

  await pick("open-folder", "/elsewhere");
  await page.locator('.convert-modal [data-action="plain"]').click();
  await expect(page.locator(".sidebar-root .sidebar-path")).toHaveText("elsewhere");

  await pick("open", "/books/My Novel/Characters/character01.md");
  await expect(page.locator(".tab.active .tab-title")).toHaveText("character01.md");
  await expect(page.locator(".sidebar-root .sidebar-path")).toHaveText("My Novel");
  await expect(page.locator(".sidebar-entry.active")).toHaveAttribute("data-path", "/books/My Novel/Characters/character01.md");
  await expect(page.locator('.sidebar-entry[data-name="Characters"]')).toHaveAttribute("aria-expanded", "true");
});

test("Markdown in a .txt file is shown formatted, like in .md", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  await page.addInitScript(() => {
    window.__fakeFs.dirs.add("/books/Plain");
    window.__fakeFs.files.set("/books/Plain/draft.txt", "# The Storm\n\nIt was **very** dark.\n");
  });
  await page.goto("/");
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="open-folder"]').click();
  await page.locator('.convert-modal [data-action="plain"]').click();
  await page.locator('.sidebar-entry[data-name="Plain"]').click();
  await expect(page.locator('.sidebar-entry[data-name="draft.txt"] .sidebar-icon svg')).toHaveClass(/lucide-file-text/);
  await page.locator('.sidebar-entry[data-name="draft.txt"]').click();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("draft.txt");
  // The heading is styled as one (its # shows only while the cursor is on it), ** is hidden
  await expect(page.locator(".cm-line.cm-md-h1")).toContainText("The Storm");
  await expect(page.locator(".cm-content")).not.toContainText("**");
});

test("View → Themes… shows previews and applies a theme from a code editor", async ({ page }) => {
  await page.goto("/");
  await typeInEditor(page, "# The Storm\n\nIt was **very** dark.\n\nEnd.");
  await openView(page);
  await viewItem(page, "open-themes").click();

  const gallery = page.locator(".themes-modal");
  await expect(gallery).toBeVisible();
  await expect(gallery.locator("h3")).toHaveText(["Light", "Dark"]);
  for (const name of ["Solarized Light", "GitHub Light", "Dracula", "Nord", "Monokai", "One Dark", "Tokyo Night"]) {
    await expect(gallery.locator(".theme-name", { hasText: name })).toBeVisible();
  }
  await expect(gallery.locator('.theme-card[data-theme-id="light"]')).toHaveAttribute("aria-pressed", "true");

  await gallery.locator('.theme-card[data-theme-id="dracula"]').click();
  await expect(gallery.locator('.theme-card[data-theme-id="dracula"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  // The page and the formatted Markdown take Dracula's colours
  await expect(page.locator(".cm-editor")).toHaveCSS("background-color", "rgb(40, 42, 54)");
  await expect(page.locator(".cm-line.cm-md-h1 span").last()).toHaveCSS("color", "rgb(189, 147, 249)");
  await page.keyboard.press("Escape");
  await expect(gallery).toHaveCount(0);

  // Kept after a reload, and the dark toggle goes back to the built-in Light
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme-id", "dracula");
  await openView(page);
  await viewItem(page, "toggle-dark-theme").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme-id", "light");
});

// ── US-029: Export ──

test("File → Export… writes the chosen chapters as an EPUB and a PDF", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  await page.addInitScript(() => {
    const fs = window.__fakeFs;
    fs.dirs.add("/books/.flaire");
    fs.dirs.add("/books/Chapters");
    fs.files.set("/books/.flaire/project.json", JSON.stringify({ title: "The Storm", created: "2026-01-01T00:00:00.000Z" }));
    fs.files.set("/books/Chapters/chapter10.md", "# Ten\n\nThe end of it.");
    fs.files.set("/books/Chapters/chapter1.md", "# One\n\nIt was a *dark* night, in Łódź.");
    fs.files.set("/books/Chapters/chapter2.md", "# Two\n\nAnd then the morning.");
  });
  await page.goto("/");
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="open-folder"]').click();
  await expect(page.locator(".sidebar-root.is-book")).toBeVisible();

  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('.menu-item[data-action="export"]').click();
  const dialog = page.locator(".export-modal");
  await expect(dialog.locator("#export-title")).toHaveValue("The Storm");
  await expect(dialog.locator(".export-chapter-title")).toHaveText(["One", "Two", "Ten"]);
  await expect(dialog.locator(".export-summary")).toHaveText("3 of 3 · 18 words");
  await dialog.locator(".export-chapter input").nth(1).uncheck();
  await dialog.locator("#export-author").fill("Ada Writer");
  await dialog.locator('input[name="export-format"][value="epub"]').check();
  await expect(dialog.locator(".export-pdf-options")).toBeHidden();

  await page.evaluate(() => { window.__savePath = "/books/The Storm.epub"; });
  await dialog.locator('[data-action="export"]').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#word-count")).toContainText("Exported The Storm.epub");
  const epub = await page.evaluate(() => {
    const bytes = window.__fakeFs.files.get("/books/The Storm.epub");
    const text = new TextDecoder("latin1").decode(bytes);
    return { zip: text.startsWith("PK"), mimetype: text.slice(30, 58), one: text.includes("chapter-001.xhtml"), three: text.includes("chapter-003.xhtml") };
  });
  expect(epub).toEqual({ zip: true, mimetype: "mimetypeapplication/epub+zip", one: true, three: false });

  // PDF, from the keyboard: the book fonts load and the file is a PDF
  await page.keyboard.press("ControlOrMeta+Shift+E");
  await expect(dialog.locator('input[name="export-format"][value="epub"]')).toBeChecked();
  await expect(dialog.locator("#export-author")).toHaveValue("Ada Writer");
  await dialog.locator('input[name="export-format"][value="pdf"]').check();
  await dialog.locator("#export-page-size").selectOption("a5");
  await page.evaluate(() => { window.__savePath = "/books/The Storm"; });
  await dialog.locator('[data-action="export"]').click();
  await expect(page.locator("#word-count")).toContainText("Exported The Storm.pdf", { timeout: 20_000 });
  const pdf = await page.evaluate(() => {
    const bytes = window.__fakeFs.files.get("/books/The Storm.pdf");
    const text = new TextDecoder("latin1").decode(bytes);
    return { header: text.slice(0, 5), size: bytes.length };
  });
  expect(pdf.header).toBe("%PDF-");
  // Font dictionaries sit in compressed streams; the embedded fonts show in the size (~2 KB without)
  expect(pdf.size).toBeGreaterThan(10_000);
});

// ── US-030: Tasks ──

test("task cards move between columns by dragging, even where HTML drag and drop never arrives", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  // Like the desktop app's web view, which keeps drag events for files dropped on the window
  await page.addInitScript(() => {
    for (const type of ["dragstart", "dragenter", "dragover", "drop", "dragend"]) {
      window.addEventListener(type, e => { e.stopImmediatePropagation(); e.preventDefault(); }, true);
    }
  });
  await page.goto("/");
  await page.evaluate(() => {
    window.__fakeFs.dirs.add("/books/.flaire");
    window.__fakeFs.files.set("/books/.flaire/project.json", JSON.stringify({ title: "The Storm", created: "2026-01-01T00:00:00.000Z" }));
  });
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="open-folder"]').click();
  await expect(page.locator(".sidebar-root.is-book")).toBeVisible();
  await page.locator('.menu-trigger[data-menu="tools"]').click();
  await page.locator('[data-action="open-tasks"]').click();

  const board = page.locator(".tasks-page");
  const column = (i) => board.locator(".tasks-column").nth(i);
  const titles = (i) => column(i).locator(".tasks-card-title");
  for (const [i, names] of [[0, ["One", "Two"]], [1, ["Alpha", "Beta"]]]) {
    for (const name of names) {
      await column(i).locator(".tasks-add-card input").fill(name);
      await column(i).locator(".tasks-add-card input").press("Enter");
    }
  }
  await expect(titles(0)).toHaveText(["One", "Two"]);
  await expect(titles(1)).toHaveText(["Alpha", "Beta"]);

  /** Press on a card, move in steps (as a hand does), let go over a point. */
  const dragCard = async (card, to, { release = true } = {}) => {
    const from = await card.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    if (release) await page.mouse.up();
  };

  // Between Alpha and Beta in Doing: the bar shows where, and it lands there
  const beta = await column(1).locator(".tasks-card").nth(1).boundingBox();
  await dragCard(column(0).locator(".tasks-card").first(), { x: beta.x + beta.width / 2, y: beta.y + 10 }, { release: false });
  await expect(board.locator(".tasks-card-ghost")).toHaveCount(1);
  await expect(column(1).locator(".tasks-drop")).toHaveCount(1);
  await page.mouse.up();
  await expect(titles(1)).toHaveText(["Alpha", "One", "Beta"]);
  await expect(titles(0)).toHaveText(["Two"]);
  await expect(board.locator(".tasks-card-ghost, .tasks-drop")).toHaveCount(0);
  // Letting go didn't open the card
  await expect(page.locator(".task-editor")).toHaveCount(0);

  // Into the empty Done column
  const done = await column(2).locator(".tasks-cards").boundingBox();
  await dragCard(column(1).locator(".tasks-card").first(), { x: done.x + done.width / 2, y: done.y + 6 });
  await expect(titles(2)).toHaveText(["Alpha"]);

  // Escape while dragging puts the card back
  const todo = await column(0).locator(".tasks-cards").boundingBox();
  await dragCard(column(2).locator(".tasks-card").first(), { x: todo.x + todo.width / 2, y: todo.y + 4 }, { release: false });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(titles(2)).toHaveText(["Alpha"]);
  await expect(board).toBeVisible(); // Escape cancelled the drag, not the board

  // A plain click still opens a card
  await column(0).locator(".tasks-card").first().click();
  await expect(page.locator(".task-editor")).toBeVisible();
  await page.keyboard.press("Escape");

  // Saved in the book
  await page.keyboard.press("Escape");
  await expect(board).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(window.__fakeFs.files.get("/books/.flaire/tasks.json")));
  expect(saved.columns.map(c => c.cards.map(card => card.title))).toEqual([["Two"], ["One", "Beta"], ["Alpha"]]);
});

test("Tools → Tasks… keeps a task board in the book", async ({ page }) => {
  await page.addInitScript(installFakeTauri);
  await page.goto("/");
  const openTools = () => page.locator('.menu-trigger[data-menu="tools"]').click();

  // No book open: the board isn't offered
  await openTools();
  await expect(page.locator('.menu-panel[data-panel="tools"] .menu-item', { hasText: "Tasks…" })).toHaveClass(/menu-item-muted/);
  await page.keyboard.press("Escape");

  // A book: open it, then the board
  await page.evaluate(() => {
    window.__fakeFs.dirs.add("/books/.flaire");
    window.__fakeFs.files.set("/books/.flaire/project.json", JSON.stringify({ title: "The Storm", created: "2026-01-01T00:00:00.000Z" }));
  });
  await page.locator('.menu-trigger[data-menu="file"]').click();
  await page.locator('[data-action="open-folder"]').click();
  await expect(page.locator(".sidebar-root.is-book")).toBeVisible();
  await openTools();
  await page.locator('[data-action="open-tasks"]').click();

  const board = page.locator(".tasks-page");
  await expect(board.locator(".tasks-book")).toContainText("The Storm");
  await expect(board.locator(".tasks-column-title")).toHaveText(["Todo", "Doing", "Done"]);

  const todo = board.locator(".tasks-column").nth(0);
  const doing = board.locator(".tasks-column").nth(1);
  await todo.locator(".tasks-add-card input").fill("Rewrite the storm");
  await page.keyboard.press("Enter");
  await page.keyboard.type("A very long card title that goes on and on, well past what a card of this size can show in two lines");
  await page.keyboard.press("Enter");
  await expect(todo.locator(".tasks-card")).toHaveCount(2);
  // Cards are all the same size, however long their text
  const [a, b] = await todo.locator(".tasks-card").evaluateAll(cards => cards.map(c => c.getBoundingClientRect().height));
  expect(a).toBeCloseTo(b, 2); // (layout can differ by a fraction of a pixel)

  // Drag the first card to Doing
  await todo.locator(".tasks-card").first().dragTo(doing.locator(".tasks-cards"));
  await expect(doing.locator(".tasks-card-title")).toHaveText(["Rewrite the storm"]);

  // Edit it: description and a checklist
  await doing.locator(".tasks-card").first().click();
  const editor = page.locator(".task-editor");
  await editor.locator(".task-editor-desc").fill("Less weather, more sound.");
  await editor.locator(".task-editor-add-item input").fill("List the sounds");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Draft the page");
  await page.keyboard.press("Enter");
  await editor.locator(".task-item input[type=checkbox]").first().check();
  await expect(editor.locator(".task-editor-progress")).toHaveText("1/2");
  await page.keyboard.press("Escape");
  await expect(editor).toHaveCount(0);
  await expect(doing.locator(".tasks-card-check")).toHaveText("1/2");

  // Escape closes the board; it's saved in the book
  await page.keyboard.press("Escape");
  await expect(board).toHaveCount(0);
  const saved = await page.evaluate(async () => {
    for (let i = 0; i < 50 && !window.__fakeFs.files.has("/books/.flaire/tasks.json"); i++) await new Promise(r => setTimeout(r, 50));
    return JSON.parse(window.__fakeFs.files.get("/books/.flaire/tasks.json"));
  });
  expect(saved.columns.map(c => c.title)).toEqual(["Todo", "Doing", "Done"]);
  expect(saved.columns[1].cards[0]).toMatchObject({ title: "Rewrite the storm", description: "Less weather, more sound." });
  expect(saved.columns[1].cards[0].checklist.map(i => [i.text, i.done])).toEqual([["List the sounds", true], ["Draft the page", false]]);

  // Opening it again shows the same board
  await openTools();
  await page.locator('[data-action="open-tasks"]').click();
  await expect(board.locator(".tasks-column").nth(1).locator(".tasks-card-title")).toHaveText(["Rewrite the storm"]);
});
