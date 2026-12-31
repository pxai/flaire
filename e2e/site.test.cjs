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

// Tests never send analytics nor load the Buy Me a Coffee widget: both are blocked, and the
// page must work without them
test.beforeEach(async ({ page }) => {
  await page.route("https://www.googletagmanager.com/**", r => r.abort());
  await page.route("https://*.buymeacoffee.com/**", r => r.abort());
});

test("loads Google Tag Manager for analytics", async ({ page }) => {
  const requested = [];
  await page.route("https://www.googletagmanager.com/**", r => { requested.push(r.request().url()); return r.abort(); });
  await page.goto(PAGE);
  await expect.poll(() => requested).toContain("https://www.googletagmanager.com/gtm.js?id=GTM-TPG6PVRB");
  expect(await page.evaluate(() => Array.isArray(window.dataLayer) && window.dataLayer.length > 0)).toBe(true);
});

const COFFEE = "https://buymeacoffee.com/pelloxabier";

test("loads the Buy Me a Coffee button for pelloxabier", async ({ page }) => {
  const requested = [];
  await page.route("https://cdnjs.buymeacoffee.com/**", r => { requested.push(r.request().url()); return r.abort(); });
  await page.goto(PAGE);
  await expect.poll(() => requested).toContain("https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js");
  const widget = page.locator('script[data-name="BMC-Widget"]');
  await expect(widget).toHaveAttribute("data-id", "pelloxabier");
  await expect(widget).toHaveAttribute("data-position", "Right");
});

test("the footer links to Buy Me a Coffee in every language, and so do the README and GitHub", async ({ page }) => {
  await page.route("https://api.github.com/**", r => r.abort());
  await page.goto(PAGE);
  const link = page.locator("footer a", { hasText: "Buy me a coffee" });
  await expect(link).toHaveAttribute("href", COFFEE);
  await page.goto(PAGE + "?lang=es");
  await expect(page.locator(`footer a[href="${COFFEE}"]`)).toHaveText("Invítame a un café");
  const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  expect(readme).toContain("## Support Flaire");
  expect(readme).toContain(`<a href="${COFFEE}">`);
  const funding = fs.readFileSync(path.join(ROOT, ".github/FUNDING.yml"), "utf8");
  expect(funding.trim()).toBe("buy_me_a_coffee: pelloxabier");
});

async function open(page) {
  // No network to GitHub's API in tests: the page must work with static links alone
  await page.route("https://api.github.com/**", r => r.abort());
  await page.goto(PAGE);
}

// The screenshot each <picture> shows, and the page's background colour
const shownScreenshots = page => page.locator("picture img").evaluateAll(imgs => imgs.map(img => img.currentSrc.split("/").pop()));
const pageBackground = page => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT_SHOTS = ["screenshot-light.png", "ai-review-light.png", "grammar-light.png", "themes-light.png", "tasks-light.png", "sounds-light.png"];
const DARK_SHOTS = LIGHT_SHOTS.map(name => name.replace("-light", "-dark"));
const LIGHT_DESK = "rgb(241, 239, 226)";
const DARK_DESK = "rgb(17, 17, 17)";

async function loadAllScreenshots(page) {
  for (const img of await page.locator("picture img").all()) await img.evaluate(i => { i.loading = "eager"; });
  await expect.poll(() => page.locator("picture img").evaluateAll(imgs => imgs.every(i => i.complete && i.naturalWidth === 2560))).toBe(true);
}

test.describe("light and dark theme", () => {
  test("follows the system, and the button switches the page and its screenshots", async ({ page }) => {
    await open(page);
    await loadAllScreenshots(page);
    expect(await pageBackground(page)).toBe(LIGHT_DESK);
    expect(await shownScreenshots(page)).toEqual(LIGHT_SHOTS);
    const button = page.locator("#site-theme");
    await expect(button).toHaveAccessibleName("Switch to dark theme");
    await expect(button.locator(".i-moon")).toBeVisible();

    await button.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect.poll(() => shownScreenshots(page)).toEqual(DARK_SHOTS);
    expect(await pageBackground(page)).toBe(DARK_DESK);
    await expect(button).toHaveAccessibleName("Switch to light theme");
    await expect(button.locator(".i-sun")).toBeVisible();

    // Remembered on the next visit
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await loadAllScreenshots(page);
    expect(await shownScreenshots(page)).toEqual(DARK_SHOTS);

    // Back to light: the same as the system, so the page follows the system again
    await button.click();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /./);
    expect(await page.evaluate(() => localStorage.getItem("flaire-site-theme"))).toBeNull();
    await expect.poll(() => shownScreenshots(page)).toEqual(LIGHT_SHOTS);
  });

  test("a dark system gets the dark page, and can choose light", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page);
    await loadAllScreenshots(page);
    expect(await pageBackground(page)).toBe(DARK_DESK);
    expect(await shownScreenshots(page)).toEqual(DARK_SHOTS);
    await page.locator("#site-theme").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect.poll(() => shownScreenshots(page)).toEqual(LIGHT_SHOTS);
    expect(await pageBackground(page)).toBe(LIGHT_DESK);
  });

  test("the button's label follows the page language", async ({ page }) => {
    await open(page);
    await page.locator("#site-language").selectOption("es");
    await expect(page.locator("#site-theme")).toHaveAccessibleName("Cambiar al tema oscuro");
    await page.locator("#site-theme").click();
    await expect(page.locator("#site-theme")).toHaveAccessibleName("Cambiar al tema claro");
  });
});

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

  test("explains themes with previews of some of them", async ({ page }) => {
    await page.goto(PAGE);
    const section = page.locator("#themes");
    await expect(section.locator("h3")).toHaveText("Your page, in the colours you like");
    await expect(section).toContainText("View → Themes…");
    await expect(section.locator(".site-theme > span")).toHaveText(["Light (Ivory)", "Sepia", "Solarized Light", "Dracula", "Nord", "Gruvbox Dark"]);
    // Each preview is drawn in its theme's page colour
    await expect(section.locator(".site-theme .tp-page").nth(3)).toHaveCSS("background-color", "rgb(40, 42, 54)");
    await expect(page.locator('.nav-links a[href="#themes"]')).toBeVisible();
    // A screenshot of the Themes gallery, light or dark with the visitor's setting
    const shot = section.locator(".showcase img");
    await expect(shot).toHaveAttribute("src", "assets/themes-light.png");
    await expect(section.locator('.showcase source[srcset="assets/themes-dark.png"]')).toHaveCount(1);
    await shot.scrollIntoViewIfNeeded();
    await expect.poll(() => shot.evaluate(i => i.complete && i.naturalWidth === 2560)).toBe(true);
  });

  test("shows the task board with a screenshot", async ({ page }) => {
    await page.goto(PAGE);
    const section = page.locator("#tasks");
    await expect(section.locator("h3")).toHaveText("Keep track of what the book still needs");
    await expect(section).toContainText("Tools → Tasks…");
    await expect(section.locator(".ticks li")).toHaveCount(4);
    const shot = section.locator(".showcase img");
    await expect(shot).toHaveAttribute("src", "assets/tasks-light.png");
    await expect(section.locator('.showcase source[srcset="assets/tasks-dark.png"]')).toHaveCount(1);
    await shot.scrollIntoViewIfNeeded();
    await expect.poll(() => shot.evaluate(i => i.complete && i.naturalWidth === 2560)).toBe(true);
  });

  test("shows the background sounds with a screenshot", async ({ page }) => {
    await page.goto(PAGE);
    const section = page.locator("#sounds");
    await expect(section.locator("h3")).toHaveText("Rain on the window while you write");
    await expect(section).toContainText("Tools → Background Sounds…");
    await expect(section.locator(".ticks li")).toHaveCount(4);
    await expect(page.locator("#features .feature h3", { hasText: "Background sounds" })).toBeVisible();
    const shot = section.locator(".showcase img");
    await expect(shot).toHaveAttribute("src", "assets/sounds-light.png");
    await expect(section.locator('.showcase source[srcset="assets/sounds-dark.png"]')).toHaveCount(1);
    await shot.scrollIntoViewIfNeeded();
    await expect.poll(() => shot.evaluate(i => i.complete && i.naturalWidth === 2560)).toBe(true);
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

  test("serves the Google Search Console verification file from the site root", () => {
    const name = "google81e01eb8e5a97f07.html";
    expect(fs.readFileSync(path.join(ROOT, "docs", name), "utf8").trim()).toBe(`google-site-verification: ${name}`);
  });

  test("every local image, font and icon exists", async () => {
    const html = fs.readFileSync(path.join(ROOT, "docs/index.html"), "utf8");
    const refs = [...html.matchAll(/(?:src|href|srcset)="(assets\/[^"]+)"|url\((assets\/[^)]+)\)/g)].map(m => m[1] || m[2]);
    expect(refs.length).toBeGreaterThan(5);
    for (const ref of refs) expect(fs.existsSync(path.join(ROOT, "docs", ref)), ref).toBe(true);
  });

  test("publishes the images to share in every interface language, at the sizes the README gives", () => {
    const sizes = { portrait: [2160, 2700], wide: [2400, 1350] };
    for (const [shape, [w, h]] of Object.entries(sizes)) {
      for (const lang of fs.readdirSync(path.join(ROOT, "src/i18n/locales")).map(f => f.replace(/\.ts$/, ""))) {
        const name = `flaire-${shape}-${lang}.png`;
        const file = path.join(ROOT, "docs/assets/promo", name);
        expect(fs.existsSync(file), name).toBe(true);
        const head = fs.readFileSync(file).subarray(0, 24);
        expect(head.subarray(1, 4).toString(), name).toBe("PNG");
        expect([head.readUInt32BE(16), head.readUInt32BE(20)], name).toEqual([w, h]);
        expect(fs.readFileSync(path.join(ROOT, "README.md"), "utf8")).toContain(`https://pxai.github.io/flaire/assets/promo/${name}`);
      }
    }
  });

  test("the MIT licence the footer mentions is in the repository", () => {
    const licence = fs.readFileSync(path.join(ROOT, "LICENSE"), "utf8");
    expect(licence.split("\n")[0]).toBe("MIT License");
    expect(licence).toMatch(/Copyright \(c\) \d{4} /);
    expect(JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).license).toBe("MIT");
    expect(fs.readFileSync(path.join(ROOT, "src-tauri/Cargo.toml"), "utf8")).toMatch(/^license = "MIT"$/m);
    expect(fs.readFileSync(path.join(ROOT, "docs/index.html"), "utf8")).toContain("open source under the MIT licence");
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

test.describe("languages (US-025)", () => {
  const SITE_I18N = (() => {
    const window = {};
    new Function("window", fs.readFileSync(path.join(ROOT, "docs/assets/i18n.js"), "utf8"))(window);
    return window.FLAIRE_SITE_I18N;
  })();

  test("every language translates every text on the page, keeping its markup", async ({ page }) => {
    await open(page);
    const keys = await page.locator("[data-i18n], [data-i18n-alt]").evaluateAll(els => els.map(el => el.dataset.i18n || el.dataset.i18nAlt));
    const english = await page.locator("[data-i18n]").evaluateAll(els => Object.fromEntries(els.map(el => [el.dataset.i18n, el.innerHTML])));
    const tags = s => (s.match(/<[^>]+>/g) || []).sort().join();
    expect(Object.keys(SITE_I18N).sort()).toEqual(["de", "es", "eu", "fr", "it", "pt"]);
    for (const [lang, texts] of Object.entries(SITE_I18N)) {
      for (const key of [...keys, "meta.title", "meta.description", "dl.windows", "dl.macos", "dl.linux", "build.built", "nav.language", "nav.toDark", "nav.toLight"]) {
        expect(texts[key], `${lang} ${key}`).toBeTruthy();
        if (english[key]) expect(tags(texts[key]), `${lang} ${key}`).toBe(tags(english[key].trim()));
      }
    }
  });

  test("the language picker translates the page and remembers the choice", async ({ page }) => {
    await open(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".hero .tagline")).toHaveText("A quiet page for writing your book.");
    await page.locator("#site-language").selectOption("fr");
    await expect(page.locator(".hero .tagline")).toHaveText("Une page calme pour écrire votre livre.");
    await expect(page.locator('.nav-links a[href="demo/"]')).toHaveText("Essayer en ligne");
    await expect(page.locator("#screenshot")).toHaveAttribute("alt", /^Flaire avec un projet de livre/);
    await expect(page).toHaveTitle("Flaire — un éditeur de livres pour les écrivains");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    // Links inside translated text still work
    await expect(page.locator('.hero .other a[href="#download"]')).toHaveText("Tous les téléchargements");

    await page.reload();
    await expect(page.locator("#site-language")).toHaveValue("fr");
    await page.locator("#site-language").selectOption("en");
    await expect(page.locator(".hero .tagline")).toHaveText("A quiet page for writing your book.");
  });

  test("?lang= picks a language", async ({ page }) => {
    await page.route("https://api.github.com/**", r => r.abort());
    await page.goto(PAGE + "?lang=it");
    await expect(page.locator("#editorial h2")).toHaveText("Un editor accanto alla pagina");
  });
});

test.describe("in a Spanish browser on macOS", () => {
  test.use({ locale: "es-ES", userAgent: UA.macos });
  test("the page is in Spanish, with a translated download button and build date", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "platform", { get: () => "MacIntel" }));
    await page.route("https://api.github.com/repos/pxai/flaire/releases/tags/latest-build", r => r.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ published_at: "2026-12-24T10:00:00Z", assets: [] }),
    }));
    await page.goto(PAGE);
    await expect(page.locator("#site-language")).toHaveValue("es");
    await expect(page.locator("#hero-download")).toContainText("Descargar para macOS");
    await expect(page.locator("#features h2")).toHaveText("Todo lo que necesita un manuscrito");
    await expect(page.locator("#build-info")).toContainText("Generada el 24 de diciembre de 2026");
    await page.locator("#site-language").selectOption("de");
    await expect(page.locator("#hero-download")).toContainText("Für macOS herunterladen");
    await expect(page.locator("#build-info")).toContainText("Gebaut am 24. Dezember 2026");
  });
});

test.describe("in a Basque browser", () => {
  test.use({ locale: "eu-ES" });
  test("the page is in Basque", async ({ page }) => {
    await page.route("https://api.github.com/**", r => r.abort());
    await page.goto(PAGE);
    await expect(page.locator("#site-language")).toHaveValue("eu");
    await expect(page.locator("html")).toHaveAttribute("lang", "eu");
    await expect(page.locator(".hero .tagline")).toHaveText("Orri lasai bat zure liburua idazteko.");
    await expect(page.locator("#features h2")).toHaveText("Eskuizkribu batek behar duen guztia");
    await expect(page).toHaveTitle("Flaire — idazleentzako liburu-editorea");
    await expect(page.locator('.hero .other a[href="#download"]')).toHaveText("Deskarga guztiak");
  });
});
