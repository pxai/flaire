import {
  getSettings,
  setTheme,
  setFontSize,
  setFontFamily,
  setEditorBackground,
  setPageWidth,
  setShowLineNumbers,
  clampPageWidth,
  setAutoSaveInterval,
  setSpellcheck,
  setSpellLanguage,
  setAiUrl,
  setAiKey,
  applyTheme,
  clampFontSize,
  getAvailableThemes,
  getResolvedFontSize,
  getResolvedEditorBackground,
  type Settings,
  type Theme,
} from "../state/settings";
import { SPELL_LANGUAGES, type SpellLanguage } from "../spellcheck/dictionary";
import { getUserWords, setUserWords } from "../spellcheck/dictionaries";
import { FONT_FAMILIES, MIN_FONT_SIZE, MAX_FONT_SIZE, MIN_PAGE_WIDTH, MAX_PAGE_WIDTH } from "../themes/presets";

export function openSettingsModal(onSaved?: () => void): void {
  const settings = getSettings();

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";

  const themeOptions = [
    `<option value="system" ${settings.theme === "system" ? "selected" : ""}>System</option>`,
    ...getAvailableThemes().map(t =>
      `<option value="${escapeAttr(t.id)}" ${settings.theme === t.id ? "selected" : ""}>${escapeAttr(t.name)}</option>`),
  ].join("");

  const fontOptions = [
    `<option value="" ${settings.fontFamily === null ? "selected" : ""}>Theme default</option>`,
    ...FONT_FAMILIES.map(f =>
      `<option value="${escapeAttr(f.value)}" ${settings.fontFamily === f.value ? "selected" : ""}>${escapeAttr(f.label)}</option>`),
  ].join("");

  const bgValue = getResolvedEditorBackground();

  overlay.innerHTML = `
    <div class="modal settings-modal">
      <h2>Settings</h2>

      <div class="settings-section">
        <h3>Appearance</h3>
        <label>Theme
          <select id="setting-theme">${themeOptions}</select>
        </label>
        <label>Editor Background
          <input type="color" id="setting-background" value="${/^#[0-9a-f]{6}$/i.test(bgValue) ? bgValue : "#fffff0"}">
        </label>
        <label class="settings-inline">
          <input type="checkbox" id="setting-background-default" ${settings.editorBackground === null ? "checked" : ""}>
          Use theme background
        </label>
      </div>

      <div class="settings-section">
        <h3>Editor</h3>
        <label>Font Family
          <select id="setting-font-family">${fontOptions}</select>
        </label>
        <label>Font Size
          <input type="number" id="setting-font-size" value="${getResolvedFontSize()}" min="${MIN_FONT_SIZE}" max="${MAX_FONT_SIZE}">
        </label>
        <label>Page Width (%)
          <input type="number" id="setting-page-width" value="${settings.pageWidth}" min="${MIN_PAGE_WIDTH}" max="${MAX_PAGE_WIDTH}" step="5">
        </label>
        <label class="settings-inline">
          <input type="checkbox" id="setting-line-numbers" ${settings.showLineNumbers ? "checked" : ""}>
          Show line numbers
        </label>
      </div>

      <div class="settings-section">
        <h3>Spelling &amp; Grammar</h3>
        <label class="settings-inline">
          <input type="checkbox" id="setting-spellcheck" ${settings.spellcheck ? "checked" : ""}>
          Underline spelling and grammar problems
        </label>
        <label>Language
          <select id="setting-spell-language">${SPELL_LANGUAGES.map(l =>
            `<option value="${l.id}" ${settings.spellLanguage === l.id ? "selected" : ""}>${l.label}</option>`).join("")}</select>
        </label>
        <label class="settings-stacked">My dictionary <small>(one word per line, used in every file)</small>
          <textarea id="setting-user-words" rows="4" spellcheck="false">${escapeAttr(getUserWords().join("\n"))}</textarea>
        </label>
        <p class="settings-hint">Words for one book are kept in <code>.flaire/dictionary.txt</code> in the book's folder.</p>
      </div>

      <div class="settings-section">
        <h3>Auto-save</h3>
        <label>Interval (seconds, 0 = off)
          <input type="number" id="setting-auto-save" value="${Math.floor(settings.autoSaveInterval / 1000)}" min="0" max="600">
        </label>
      </div>

      <div class="settings-section">
        <h3>AI Configuration</h3>
        <label>API URL
          <input type="text" id="setting-ai-url" value="${escapeAttr(settings.aiUrl)}" placeholder="https://api.example.com/v1">
        </label>
        <label>API Key
          <input type="password" id="setting-ai-key" value="${escapeAttr(settings.aiKey)}" placeholder="sk-...">
        </label>
      </div>

      <div class="modal-actions">
        <button data-action="cancel">Cancel</button>
        <button class="primary" data-action="save">Save</button>
      </div>
    </div>
  `;

  const themeSelect = overlay.querySelector("#setting-theme") as HTMLSelectElement;
  const fontSizeInput = overlay.querySelector("#setting-font-size") as HTMLInputElement;
  const fontFamilySelect = overlay.querySelector("#setting-font-family") as HTMLSelectElement;
  const bgInput = overlay.querySelector("#setting-background") as HTMLInputElement;
  const bgDefault = overlay.querySelector("#setting-background-default") as HTMLInputElement;

  const pageWidthInput = overlay.querySelector("#setting-page-width") as HTMLInputElement;
  const lineNumbersInput = overlay.querySelector("#setting-line-numbers") as HTMLInputElement;

  const readForm = (): Partial<Settings> => {
    const size = parseInt(fontSizeInput.value, 10);
    const width = parseInt(pageWidthInput.value, 10);
    return {
      pageWidth: Number.isNaN(width) ? settings.pageWidth : clampPageWidth(width),
      theme: themeSelect.value as Theme,
      fontSize: Number.isNaN(size) ? null : clampFontSize(size),
      fontFamily: fontFamilySelect.value || null,
      editorBackground: bgDefault.checked ? null : bgInput.value,
    };
  };

  // Live preview without persisting
  const preview = () => applyTheme(readForm());
  themeSelect.addEventListener("change", () => {
    // A new theme brings its own background
    bgDefault.checked = true;
    preview();
  });
  fontSizeInput.addEventListener("input", preview);
  pageWidthInput.addEventListener("input", preview);
  fontFamilySelect.addEventListener("change", preview);
  bgInput.addEventListener("input", () => { bgDefault.checked = false; preview(); });
  bgDefault.addEventListener("change", preview);

  const close = () => {
    applyTheme();
    overlay.remove();
  };

  overlay.querySelectorAll("[data-action]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const action = (e.target as HTMLElement).getAttribute("data-action");

      if (action === "save") {
        const form = readForm();
        const autoSaveVal = parseInt((overlay.querySelector("#setting-auto-save") as HTMLInputElement).value, 10) || 0;
        const aiUrl = (overlay.querySelector("#setting-ai-url") as HTMLInputElement).value;
        const aiKey = (overlay.querySelector("#setting-ai-key") as HTMLInputElement).value;

        setTheme(form.theme!);
        setFontFamily(form.fontFamily ?? null);
        // Only store an override if it differs from what the theme provides
        setFontSize(settings.fontSize === null && form.fontSize === getResolvedFontSize() ? null : form.fontSize ?? null);
        setEditorBackground(form.editorBackground ?? null);
        setPageWidth(form.pageWidth ?? settings.pageWidth);
        setShowLineNumbers(lineNumbersInput.checked);
        setAutoSaveInterval(autoSaveVal * 1000);
        setSpellcheck((overlay.querySelector("#setting-spellcheck") as HTMLInputElement).checked);
        setSpellLanguage((overlay.querySelector("#setting-spell-language") as HTMLSelectElement).value as SpellLanguage);
        setUserWords((overlay.querySelector("#setting-user-words") as HTMLTextAreaElement).value.split(/\r?\n/));
        setAiUrl(aiUrl);
        setAiKey(aiKey);
        onSaved?.();
      }

      close();
    });
  });

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });

  document.body.appendChild(overlay);
}

function escapeAttr(str: string): string {
  return str.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
