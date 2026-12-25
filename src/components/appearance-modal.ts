import { t } from "../i18n";
import {
  getSettings,
  setTheme,
  setFontSize,
  setFontFamily,
  setEditorBackground,
  setDeskBackground,
  setPageWidth,
  clampPageWidth,
  clampFontSize,
  applyTheme,
  getAvailableThemes,
  getResolvedFontSize,
  getResolvedEditorBackground,
  type Settings,
  type Theme,
} from "../state/settings";
import {
  FONT_FAMILIES,
  BACKGROUNDS,
  DESK_BACKGROUNDS,
  MIN_FONT_SIZE,
  MAX_FONT_SIZE,
  MIN_PAGE_WIDTH,
  MAX_PAGE_WIDTH,
  systemFontValue,
  type Preset,
} from "../themes/presets";
import { listSystemFonts } from "../utils/system-fonts";

const OTHER_FONT = "__other__";
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * View → Appearance…: theme, page colour, the colour around the page, font and page width.
 * Changes show on the page as you make them; Cancel puts everything back.
 */
export function openAppearanceModal(onSaved?: () => void): void {
  document.querySelector(".appearance-overlay")?.remove();
  const settings = getSettings();
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay appearance-overlay";

  const themeOptions = [
    `<option value="system" ${settings.theme === "system" ? "selected" : ""}>${t("settings.system")}</option>`,
    ...(["light", "dark"] as const).map(type => `<optgroup label="${escapeAttr(t(type === "light" ? "themes.light" : "themes.dark"))}">${
      getAvailableThemes().filter(theme => theme.type === type).map(theme =>
        `<option value="${escapeAttr(theme.id)}" ${settings.theme === theme.id ? "selected" : ""}>${escapeHtml(theme.name)}</option>`).join("")
    }</optgroup>`),
  ].join("");

  const swatches = (name: string, presets: Preset[], current: string | null) => presets.map(p => `
          <button type="button" class="swatch${current === p.value ? " selected" : ""}" data-swatch="${name}" data-value="${escapeAttr(p.value)}"
            style="background:${escapeAttr(p.value)}" title="${escapeAttr(p.label)}" aria-label="${escapeAttr(p.label)}"></button>`).join("");

  const pageColor = getResolvedEditorBackground();
  const deskColor = settings.deskBackground ?? "#e8e2d0";

  overlay.innerHTML = `
    <div class="modal appearance-modal" role="dialog" aria-labelledby="appearance-title">
      <h2 id="appearance-title">${t("appearance.title")}</h2>

      <div class="settings-section">
        <label>${t("settings.theme")}
          <select id="setting-theme">${themeOptions}</select>
        </label>
      </div>

      <div class="settings-section">
        <h3>${t("appearance.pageColor")}</h3>
        <div class="swatches" data-group="page">
          ${swatches("page", BACKGROUNDS, settings.editorBackground)}
          <input type="color" id="setting-background" value="${HEX.test(pageColor) ? pageColor : "#fffff0"}" title="${t("appearance.customColor")}" aria-label="${t("appearance.customColor")}">
        </div>
        <label class="settings-inline">
          <input type="checkbox" id="setting-background-default" ${settings.editorBackground === null ? "checked" : ""}>
          ${t("settings.useThemeBackground")}
        </label>
      </div>

      <div class="settings-section">
        <h3>${t("appearance.deskColor")}</h3>
        <div class="swatches" data-group="desk">
          ${swatches("desk", DESK_BACKGROUNDS, settings.deskBackground)}
          <input type="color" id="setting-desk" value="${HEX.test(deskColor) ? deskColor : "#e8e2d0"}" title="${t("appearance.customColor")}" aria-label="${t("appearance.customColor")}">
        </div>
        <label class="settings-inline">
          <input type="checkbox" id="setting-desk-default" ${settings.deskBackground === null ? "checked" : ""}>
          ${t("appearance.deskAuto")}
        </label>
      </div>

      <div class="settings-section">
        <h3>${t("menu.font")}</h3>
        <label>${t("settings.fontFamily")}
          <select id="setting-font-family"></select>
        </label>
        <label id="setting-font-other-row" hidden>${t("appearance.otherFont")}
          <input type="text" id="setting-font-other" placeholder="${t("appearance.otherFontPlaceholder")}" spellcheck="false">
        </label>
        <p class="settings-hint" id="setting-fonts-status"></p>
        <label>${t("settings.fontSize")}
          <span class="range-row">
            <input type="range" id="setting-font-size-range" min="${MIN_FONT_SIZE}" max="${MAX_FONT_SIZE}" value="${getResolvedFontSize()}">
            <input type="number" id="setting-font-size" value="${getResolvedFontSize()}" min="${MIN_FONT_SIZE}" max="${MAX_FONT_SIZE}">
          </span>
        </label>
        <label>${t("settings.pageWidth")}
          <span class="range-row">
            <input type="range" id="setting-page-width-range" min="${MIN_PAGE_WIDTH}" max="${MAX_PAGE_WIDTH}" step="5" value="${settings.pageWidth}">
            <input type="number" id="setting-page-width" value="${settings.pageWidth}" min="${MIN_PAGE_WIDTH}" max="${MAX_PAGE_WIDTH}" step="5">
          </span>
        </label>
      </div>

      <div class="modal-actions">
        <button data-action="reset" class="modal-action-left">${t("appearance.reset")}</button>
        <button data-action="cancel">${t("common.cancel")}</button>
        <button class="primary" data-action="save">${t("menu.save")}</button>
      </div>
    </div>
  `;

  const $ = <T extends HTMLElement>(sel: string) => overlay.querySelector(sel) as T;
  const themeSelect = $<HTMLSelectElement>("#setting-theme");
  const pageInput = $<HTMLInputElement>("#setting-background");
  const pageDefault = $<HTMLInputElement>("#setting-background-default");
  const deskInput = $<HTMLInputElement>("#setting-desk");
  const deskDefault = $<HTMLInputElement>("#setting-desk-default");
  const fontSelect = $<HTMLSelectElement>("#setting-font-family");
  const fontOtherRow = $<HTMLElement>("#setting-font-other-row");
  const fontOther = $<HTMLInputElement>("#setting-font-other");
  const fontsStatus = $<HTMLElement>("#setting-fonts-status");
  const sizeInput = $<HTMLInputElement>("#setting-font-size");
  const sizeRange = $<HTMLInputElement>("#setting-font-size-range");
  const widthInput = $<HTMLInputElement>("#setting-page-width");
  const widthRange = $<HTMLInputElement>("#setting-page-width-range");

  // Colours picked from a swatch or the colour input; null = the default
  let page: string | null = settings.editorBackground;
  let desk: string | null = settings.deskBackground;

  // Fonts: the book fonts now, the computer's fonts once they are found
  let systemFonts: string[] = [];
  const renderFonts = () => {
    const chosen = fontSelect.value || settings.fontFamily || "";
    const isPreset = FONT_FAMILIES.some(f => f.value === chosen);
    const isSystem = systemFonts.some(name => systemFontValue(name) === chosen);
    const option = (value: string, label: string, family = value) =>
      `<option value="${escapeAttr(value)}" style="font-family:${escapeAttr(family)}">${escapeHtml(label)}</option>`;
    fontSelect.innerHTML = `
      <option value="">${t("menu.themeDefault")}</option>
      <optgroup label="${t("appearance.bookFonts")}">${FONT_FAMILIES.map(f => option(f.value, f.label)).join("")}</optgroup>
      ${systemFonts.length ? `<optgroup label="${t("appearance.systemFonts")}">${systemFonts.map(n => option(systemFontValue(n), n)).join("")}</optgroup>` : ""}
      <option value="${OTHER_FONT}">${t("appearance.otherFont")}</option>`;
    if (!chosen) fontSelect.value = "";
    else if (isPreset || isSystem) fontSelect.value = chosen;
    else if (chosen !== OTHER_FONT) {
      // A font typed by name earlier
      fontSelect.value = OTHER_FONT;
      fontOther.value = chosen.replace(/^"([^"]*)".*$/, "$1");
    } else fontSelect.value = OTHER_FONT;
    fontOtherRow.hidden = fontSelect.value !== OTHER_FONT;
  };
  renderFonts();
  fontsStatus.textContent = t("appearance.fontsLoading");
  void listSystemFonts().then(names => {
    systemFonts = names;
    fontsStatus.textContent = names.length ? t("appearance.fontsFound", { count: names.length }) : "";
    renderFonts();
  });

  const fontFamily = (): string | null => {
    if (fontSelect.value === OTHER_FONT) return fontOther.value.trim() ? systemFontValue(fontOther.value.trim()) : null;
    return fontSelect.value || null;
  };

  const readForm = (): Partial<Settings> => {
    const size = parseInt(sizeInput.value, 10);
    const width = parseInt(widthInput.value, 10);
    return {
      theme: themeSelect.value as Theme,
      editorBackground: pageDefault.checked ? null : page ?? pageInput.value,
      deskBackground: deskDefault.checked ? null : desk ?? deskInput.value,
      fontFamily: fontFamily(),
      fontSize: Number.isNaN(size) ? null : clampFontSize(size),
      pageWidth: Number.isNaN(width) ? settings.pageWidth : clampPageWidth(width),
    };
  };

  const markSwatches = () => {
    overlay.querySelectorAll<HTMLElement>("[data-swatch]").forEach(sw => {
      const value = sw.dataset.swatch === "page" ? (pageDefault.checked ? null : page) : (deskDefault.checked ? null : desk);
      sw.classList.toggle("selected", sw.dataset.value === value);
    });
  };
  const preview = () => {
    applyTheme(readForm());
    markSwatches();
  };

  themeSelect.addEventListener("change", () => {
    // A new theme brings its own colours
    pageDefault.checked = true;
    deskDefault.checked = true;
    page = desk = null;
    preview();
  });
  overlay.querySelectorAll<HTMLElement>("[data-swatch]").forEach(sw => sw.addEventListener("click", () => {
    if (sw.dataset.swatch === "page") {
      page = sw.dataset.value!;
      pageInput.value = page;
      pageDefault.checked = false;
    } else {
      desk = sw.dataset.value!;
      deskInput.value = desk;
      deskDefault.checked = false;
    }
    preview();
  }));
  pageInput.addEventListener("input", () => { page = pageInput.value; pageDefault.checked = false; preview(); });
  deskInput.addEventListener("input", () => { desk = deskInput.value; deskDefault.checked = false; preview(); });
  pageDefault.addEventListener("change", () => { if (!pageDefault.checked) page ??= pageInput.value; preview(); });
  deskDefault.addEventListener("change", () => { if (!deskDefault.checked) desk ??= deskInput.value; preview(); });
  fontSelect.addEventListener("change", () => {
    fontOtherRow.hidden = fontSelect.value !== OTHER_FONT;
    if (!fontOtherRow.hidden) fontOther.focus();
    preview();
  });
  fontOther.addEventListener("input", preview);
  const pair = (a: HTMLInputElement, b: HTMLInputElement) => {
    a.addEventListener("input", () => { b.value = a.value; preview(); });
    b.addEventListener("input", () => { a.value = b.value; preview(); });
  };
  pair(sizeInput, sizeRange);
  pair(widthInput, widthRange);

  const close = () => {
    applyTheme();
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); close(); }
  };
  document.addEventListener("keydown", onKey, true);

  overlay.querySelectorAll<HTMLButtonElement>("[data-action]").forEach(btn => btn.addEventListener("click", () => {
    const action = btn.dataset.action;
    if (action === "reset") {
      pageDefault.checked = deskDefault.checked = true;
      page = desk = null;
      fontSelect.value = "";
      fontOtherRow.hidden = true;
      sizeInput.value = sizeRange.value = String(getResolvedFontSize({ ...settings, fontSize: null, theme: themeSelect.value }));
      preview();
      return;
    }
    if (action === "save") {
      const form = readForm();
      const themeChanged = form.theme !== settings.theme;
      setTheme(form.theme!); // also clears the colours…
      setEditorBackground(form.editorBackground ?? null); // …so set them after
      setDeskBackground(form.deskBackground ?? null);
      setFontFamily(form.fontFamily ?? null);
      // Only store a size if it differs from what the theme gives
      const themeSize = getResolvedFontSize({ ...getSettings(), fontSize: null });
      setFontSize(form.fontSize === themeSize && (settings.fontSize === null || themeChanged) ? null : form.fontSize ?? null);
      setPageWidth(form.pageWidth ?? settings.pageWidth);
      onSaved?.();
    }
    close();
  }));
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });

  document.body.appendChild(overlay);
  themeSelect.focus();
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(str: string): string {
  return escapeHtml(str).replace(/"/g, "&quot;");
}
