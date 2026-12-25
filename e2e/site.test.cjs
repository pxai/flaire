// US-017: public homepage (docs/index.html, served by GitHub Pages)
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PAGE = "file://" + path.join(ROOT, "docs/index.html");
const RELEASE = "https://github.com/pxai/flaire/releases/download/latest-build/";

// The stable installer names produced by the build workflow
const collectScript = fs.readFileSync(path.join(ROOT, "scripts/collect-artifacts.sh"), "utf8");
const BUILT_ASSETS = [...collectScript.matchAll(/"(Flaire-[^"]+)"/g)].map(m => m[1]).sort();

const UA = {
  macos: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
  windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
  linux: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
};

async function open(page) {
  // No network to GitHub's API in tests: the page must work with static links alone
  await page.route("https://api.github.com/**", r => r.abort());
  await page.goto(PAGE);
}

test.describe("homepage content", () => {
  test("has title, description, screenshot and features", async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle(/Flaire/);
    await expect(page.locator("h1")).toHaveText("Flaire");
    await expect(page.locator(".hero .lead")).toContainText("desktop editor");
    const shot = page.locator("#screenshot");
    await expect(shot).toBeVisible();
    expect(await shot.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
    // Not distorted: rendered aspect ratio matches the image
    const ratio = await shot.evaluate(img => (img.clientWidth / img.clientHeight) / (img.naturalWidth / img.naturalHeight));
    expect(ratio).toBeCloseTo(1, 2);
    expect(await page.locator("#features .feature").count()).toBeGreaterThanOrEqual(6);
  });

  test("shows the AI review and grammar tools with screenshots", async ({ page }) => {
    await page.goto(PAGE);
    const shots = page.locator("#editorial .showcase img");
    await expect(page.locator("#editorial .showcase h3")).toHaveCount(2);
    await expect(page.locator("#editorial")).toContainText("LanguageTool");
    await expect(page.locator("#editorial")).toContainText("Story, Character, Immersion, Dialogue, Pacing, Style and Grammar");
    await expect(page.locator('.nav-links a[href="#editorial"]')).toBeVisible();
    for (const img of await shots.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth > 0)).toBe(true);
    }
  });

  test("links to the online demo", async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator("#hero-try")).toHaveAttribute("href", "demo/");
    await expect(page.locator('.nav-links a[href="demo/"]')).toHaveText("Try online");
  });

  test("has a download button in the navbar and in the centre of the page", async ({ page }) => {
    await open(page);
    await expect(page.locator(".nav #nav-download")).toBeVisible();
    await expect(page.locator(".hero #hero-download")).toBeVisible();
  });

  test("every local image, font and icon exists", async () => {
    const html = fs.readFileSync(path.join(ROOT, "docs/index.html"), "utf8");
    const refs = [...html.matchAll(/(?:src|href|srcset)="(assets\/[^"]+)"|url\((assets\/[^)]+)\)/g)].map(m => m[1] || m[2]);
    expect(refs.length).toBeGreaterThan(5);
    for (const ref of refs) expect(fs.existsSync(path.join(ROOT, "docs", ref)), ref).toBe(true);
  });
});

test.describe("download links", () => {
  test("link every installer the build workflow publishes, and nothing else", async ({ page }) => {
    await open(page);
    const links = await page.locator(".file[data-asset]").evaluateAll(els => els.map(a => [a.dataset.asset, a.href]));
    expect(links.map(([name]) => name).sort()).toEqual(BUILT_ASSETS);
    for (const [name, href] of links) expect(href).toBe(RELEASE + name);
    expect(BUILT_ASSETS.length).toBe(5);
  });

  test("checksums are linked", async ({ page }) => {
    await open(page);
    await expect(page.locator(`#build-info a[href="${RELEASE}SHA256SUMS.txt"]`)).toBeVisible();
  });
});

const PRIMARY = {
  macos: ["Flaire-macos-universal.dmg", "Download for macOS"],
  windows: ["Flaire-windows-x64-setup.exe", "Download for Windows"],
  linux: ["Flaire-linux-x86_64.AppImage", "Download for Linux"],
};

for (const [os, [asset, label]] of Object.entries(PRIMARY)) {
  test.describe(`on ${os}`, () => {
    test.use({ userAgent: UA[os] });
    test(`download buttons point at the ${os} installer`, async ({ page }) => {
      await page.addInitScript(() => {
        // Make navigator.platform agree with the user agent
        Object.defineProperty(navigator, "platform", { get: () => "" });
        Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
      });
      await open(page);
      for (const id of ["#nav-download", "#hero-download"]) {
        await expect(page.locator(id)).toHaveAttribute("href", RELEASE + asset);
        await expect(page.locator(id)).toContainText(label);
      }
      await expect(page.locator(`.platform[data-os="${os}"]`)).toHaveClass(/recommended/);
    });
  });
}

test.describe("on a phone", () => {
  test.use({ userAgent: UA.iphone, viewport: { width: 390, height: 844 } });
  test("download buttons go to the list of all platforms", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "platform", { get: () => "iPhone" });
    });
    await open(page);
    await expect(page.locator("#nav-download")).toHaveAttribute("href", "#download");
    await expect(page.locator("#hero-download")).toHaveAttribute("href", "#download");
    await expect(page.locator(".platform.recommended")).toHaveCount(0);
  });
});

test("shows build date and file sizes when the GitHub API answers", async ({ page }) => {
  await page.route("https://api.github.com/repos/pxai/flaire/releases/tags/latest-build", r => r.fulfill({
    contentType: "application/json",
    body: JSON.stringify({
      published_at: "2026-12-24T10:00:00Z",
      assets: [{ name: "Flaire-macos-universal.dmg", size: 12 * 1048576 }],
    }),
  }));
  await page.goto(PAGE);
  await expect(page.locator('.file[data-asset="Flaire-macos-universal.dmg"] [data-size]')).toContainText("12.0 MB");
  await expect(page.locator("#build-info")).toContainText("Built");
});
