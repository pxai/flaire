import { t, LOCALES, languageName, systemLocale } from "../i18n";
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
  setAiModel,
  setLanguageTool,
  setLanguageToolConfig,
  setHistoryEnabled,
  setUiLanguage,
  type UiLanguage,
  setPomodoroMinutes,
  setForestOnStart,
  applyTheme,
  clampFontSize,
  getAvailableThemes,
  getResolvedFontSize,
  getResolvedEditorBackground,
  type Settings,
  type Theme,
} from "../state/settings";
import { detectProvider, PROVIDERS } from "../ai/providers";
import { LT_LANGUAGES, resolveLtEndpoint } from "../languagetool/client";
import { SPELL_LANGUAGES, type SpellLanguage } from "../spellcheck/dictionary";
import { getUserWords, setUserWords } from "../spellcheck/dictionaries";
import { FONT_FAMILIES, MIN_FONT_SIZE, MAX_FONT_SIZE, MIN_PAGE_WIDTH, MAX_PAGE_WIDTH } from "../themes/presets";

export function openSettingsModal(onSaved?: () => void): void {
  const settings = getSettings();

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";

  const themeOptions = [
    `<option value="system" ${settings.theme === "system" ? "selected" : ""}>${t("settings.system")}</option>`,
    ...getAvailableThemes().map(t =>
      `<option value="${escapeAttr(t.id)}" ${settings.theme === t.id ? "selected" : ""}>${escapeAttr(t.name)}</option>`),
  ].join("");

  const fontOptions = [
    `<option value="" ${settings.fontFamily === null ? "selected" : ""}>${t("menu.themeDefault")}</option>`,
    ...FONT_FAMILIES.map(f =>
      `<option value="${escapeAttr(f.value)}" ${settings.fontFamily === f.value ? "selected" : ""}>${escapeAttr(f.label)}</option>`),
  ].join("");

  const bgValue = getResolvedEditorBackground();

  overlay.innerHTML = `
    <div class="modal settings-modal">
      <h2>${t("settings.title")}</h2>

      <div class="settings-section">
        <h3>${t("settings.language")}</h3>
        <label>${t("settings.uiLanguage")}
          <select id="setting-ui-language">
            <option value="auto" ${settings.uiLanguage === "auto" ? "selected" : ""}>${t("settings.systemLanguage", { language: LOCALES.find(l => l.id === systemLocale())!.label })}</option>
            ${LOCALES.map(l => `<option value="${l.id}" ${settings.uiLanguage === l.id ? "selected" : ""}>${l.label}</option>`).join("")}
          </select>
        </label>
      </div>

      <div class="settings-section">
        <h3>${t("settings.appearance")}</h3>
        <label>${t("settings.theme")}
          <select id="setting-theme">${themeOptions}</select>
        </label>
        <label>${t("settings.background")}
          <input type="color" id="setting-background" value="${/^#[0-9a-f]{6}$/i.test(bgValue) ? bgValue : "#fffff0"}">
        </label>
        <label class="settings-inline">
          <input type="checkbox" id="setting-background-default" ${settings.editorBackground === null ? "checked" : ""}>
          ${t("settings.useThemeBackground")}
        </label>
      </div>

      <div class="settings-section">
        <h3>${t("settings.editor")}</h3>
        <label>${t("settings.fontFamily")}
          <select id="setting-font-family">${fontOptions}</select>
        </label>
        <label>${t("settings.fontSize")}
          <input type="number" id="setting-font-size" value="${getResolvedFontSize()}" min="${MIN_FONT_SIZE}" max="${MAX_FONT_SIZE}">
        </label>
        <label>${t("settings.pageWidth")}
          <input type="number" id="setting-page-width" value="${settings.pageWidth}" min="${MIN_PAGE_WIDTH}" max="${MAX_PAGE_WIDTH}" step="5">
        </label>
        <label class="settings-inline">
          <input type="checkbox" id="setting-line-numbers" ${settings.showLineNumbers ? "checked" : ""}>
          ${t("settings.lineNumbers")}
        </label>
      </div>

      <div class="settings-section">
        <h3>${t("menu.spelling")}</h3>
        <label class="settings-inline">
          <input type="checkbox" id="setting-spellcheck" ${settings.spellcheck ? "checked" : ""}>
          ${t("settings.underline")}
        </label>
        <label>${t("settings.spellLanguage")}
          <select id="setting-spell-language">${SPELL_LANGUAGES.map(l =>
            `<option value="${l.id}" ${settings.spellLanguage === l.id ? "selected" : ""}>${languageName(l.id)}</option>`).join("")}</select>
        </label>
        <p class="settings-hint">${t("settings.spellLanguagesHint")}</p>
        <label class="settings-stacked">${t("settings.myDictionary")} <small>${t("settings.myDictionaryNote")}</small>
          <textarea id="setting-user-words" rows="4" spellcheck="false">${escapeAttr(getUserWords().join("\n"))}</textarea>
        </label>
        <p class="settings-hint">${t("settings.projectDictionary", { file: "<code>.flaire/dictionary.txt</code>" })}</p>
      </div>

      <div class="settings-section">
        <h3>${t("settings.history")}</h3>
        <label class="settings-inline">
          <input type="checkbox" id="setting-history" ${settings.historyEnabled ? "checked" : ""}>
          ${t("settings.keepHistory")}
        </label>
        <p class="settings-hint">${t("settings.historyHint", { folder: "<code>.git</code>" })}</p>
      </div>

      <div class="settings-section">
        <h3>${t("settings.productivity")}</h3>
        <label>${t("settings.pomodoroLength")}
          <input type="number" id="setting-pomodoro" min="1" max="180" value="${settings.pomodoroMinutes}">
        </label>
        <label class="settings-inline">
          <input type="checkbox" id="setting-forest-on-start" ${settings.forestOnStart ? "checked" : ""}>
          ${t("settings.forestOnStart")}
        </label>
      </div>

      <div class="settings-section">
        <h3>LanguageTool</h3>
        <label class="settings-inline">
          <input type="checkbox" id="setting-lt-enabled" ${settings.ltEnabled ? "checked" : ""}>
          ${t("settings.ltEnable")}
        </label>
        <label>${t("settings.serverUrl")}
          <input type="text" id="setting-lt-url" value="${escapeAttr(settings.ltUrl)}" placeholder="languagetool.org">
        </label>
        <label>${t("settings.username")}
          <input type="text" id="setting-lt-username" value="${escapeAttr(settings.ltUsername)}" placeholder="${t("settings.premiumOnly")}" autocomplete="off">
        </label>
        <label>${t("settings.apiKey")}
          <input type="password" id="setting-lt-key" value="${escapeAttr(settings.ltApiKey)}" placeholder="${t("settings.premiumOnly")}">
        </label>
        <label>${t("settings.spellLanguage")}
          <select id="setting-lt-language">${LT_LANGUAGES.map(code =>
            `<option value="${code}" ${settings.ltLanguage === code ? "selected" : ""}>${code === "auto" ? t("settings.detectLanguage") : languageName(code)}</option>`).join("")}</select>
        </label>
        <p class="settings-hint" id="setting-lt-service"></p>
        <p class="settings-hint">${t("settings.ltHint")}</p>
      </div>

      <div class="settings-section">
        <h3>${t("settings.autoSave")}</h3>
        <label>${t("settings.autoSaveInterval")}
          <input type="number" id="setting-auto-save" value="${Math.floor(settings.autoSaveInterval / 1000)}" min="0" max="600">
        </label>
      </div>

      <div class="settings-section">
        <h3>${t("settings.ai")}</h3>
        <label>${t("settings.apiUrl")}
          <input type="text" id="setting-ai-url" value="${escapeAttr(settings.aiUrl)}" placeholder="https://api.anthropic.com">
        </label>
        <label>${t("settings.apiKey")}
          <input type="password" id="setting-ai-key" value="${escapeAttr(settings.aiKey)}" placeholder="sk-...">
        </label>
        <label>${t("settings.model")}
          <input type="text" id="setting-ai-model" value="${escapeAttr(settings.aiModel)}">
        </label>
        <p class="settings-hint" id="setting-ai-detected"></p>${import.meta.env.MODE === "demo" ? `
        <p class="settings-hint" id="setting-demo-keys">${t("settings.demoKeys")}</p>` : ""}
        <p class="settings-hint">${t("settings.aiHint")}</p>
      </div>

      <div class="modal-actions">
        <button data-action="cancel">${t("common.cancel")}</button>
        <button class="primary" data-action="save">${t("menu.save")}</button>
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

  const aiUrlInput = overlay.querySelector("#setting-ai-url") as HTMLInputElement;
  const aiKeyInput = overlay.querySelector("#setting-ai-key") as HTMLInputElement;
  const aiModelInput = overlay.querySelector("#setting-ai-model") as HTMLInputElement;
  const aiDetected = overlay.querySelector("#setting-ai-detected") as HTMLElement;
  const updateDetected = () => {
    const id = detectProvider(aiUrlInput.value, aiKeyInput.value);
    if (!id) {
      aiDetected.textContent = t("settings.aiNone");
      aiModelInput.placeholder = "";
      return;
    }
    const p = PROVIDERS[id];
    const provider = `${p.label}${aiUrlInput.value.trim() ? "" : ` (${p.defaultUrl})`}`;
    aiDetected.textContent = p.defaultModel
      ? t("settings.aiDetectedDefault", { provider, model: p.defaultModel })
      : t("settings.aiDetected", { provider });
    aiModelInput.placeholder = p.modelHint;
  };
  aiUrlInput.addEventListener("input", updateDetected);
  aiKeyInput.addEventListener("input", updateDetected);
  updateDetected();

  const ltInputs = ["#setting-lt-url", "#setting-lt-username", "#setting-lt-key", "#setting-lt-language"]
    .map(sel => overlay.querySelector(sel) as HTMLInputElement | HTMLSelectElement);
  const ltValues = () => ({
    url: ltInputs[0].value,
    username: ltInputs[1].value,
    apiKey: ltInputs[2].value,
    language: ltInputs[3].value,
  });
  const ltService = overlay.querySelector("#setting-lt-service") as HTMLElement;
  const updateLtService = () => {
    const v = ltValues();
    const ep = resolveLtEndpoint({ ...v, preferredVariant: "" });
    const partial = (v.username.trim() === "") !== (v.apiKey.trim() === "");
    const service = `${ep.label}${ep.service === "custom" ? "" : ` (${ep.url.replace(/\/v2\/check$/, "")})`}`;
    ltService.textContent = t("settings.ltUses", { service }) + (partial ? ` ${t("settings.ltPartial")}` : "");
  };
  ltInputs.forEach(el => el.addEventListener("input", updateLtService));
  updateLtService();

  overlay.querySelectorAll("[data-action]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const action = (e.target as HTMLElement).getAttribute("data-action");

      if (action === "save") {
        const form = readForm();
        const autoSaveVal = parseInt((overlay.querySelector("#setting-auto-save") as HTMLInputElement).value, 10) || 0;
        const aiUrl = (overlay.querySelector("#setting-ai-url") as HTMLInputElement).value;
        const aiKey = (overlay.querySelector("#setting-ai-key") as HTMLInputElement).value;
        const aiModel = (overlay.querySelector("#setting-ai-model") as HTMLInputElement).value;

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
        setAiModel(aiModel);
        setHistoryEnabled((overlay.querySelector("#setting-history") as HTMLInputElement).checked);
        setUiLanguage((overlay.querySelector("#setting-ui-language") as HTMLSelectElement).value as UiLanguage);
        setPomodoroMinutes(Number((overlay.querySelector("#setting-pomodoro") as HTMLInputElement).value));
        setForestOnStart((overlay.querySelector("#setting-forest-on-start") as HTMLInputElement).checked);
        setLanguageTool((overlay.querySelector("#setting-lt-enabled") as HTMLInputElement).checked);
        setLanguageToolConfig(ltValues());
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
