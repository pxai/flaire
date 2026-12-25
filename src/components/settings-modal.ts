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
        <h3>History</h3>
        <label class="settings-inline">
          <input type="checkbox" id="setting-history" ${settings.historyEnabled ? "checked" : ""}>
          Keep a history of book projects
        </label>
        <p class="settings-hint">Every save, rename and delete is recorded with git in the book's <code>.git</code> folder, so you can see what changed and get back deleted files and text. Nothing leaves your computer.</p>
      </div>

      <div class="settings-section">
        <h3>Productivity</h3>
        <label>Pomodoro length (minutes)
          <input type="number" id="setting-pomodoro" min="1" max="180" value="${settings.pomodoroMinutes}">
        </label>
        <label class="settings-inline">
          <input type="checkbox" id="setting-forest-on-start" ${settings.forestOnStart ? "checked" : ""}>
          Show the Writing Forest when Flaire first opens each day
        </label>
      </div>

      <div class="settings-section">
        <h3>LanguageTool</h3>
        <label class="settings-inline">
          <input type="checkbox" id="setting-lt-enabled" ${settings.ltEnabled ? "checked" : ""}>
          Check with LanguageTool (replaces the built-in check)
        </label>
        <label>Server URL
          <input type="text" id="setting-lt-url" value="${escapeAttr(settings.ltUrl)}" placeholder="languagetool.org">
        </label>
        <label>Username (e-mail)
          <input type="text" id="setting-lt-username" value="${escapeAttr(settings.ltUsername)}" placeholder="Premium only" autocomplete="off">
        </label>
        <label>API Key
          <input type="password" id="setting-lt-key" value="${escapeAttr(settings.ltApiKey)}" placeholder="Premium only">
        </label>
        <label>Language
          <select id="setting-lt-language">${LT_LANGUAGES.map(l =>
            `<option value="${l.code}" ${settings.ltLanguage === l.code ? "selected" : ""}>${l.label}</option>`).join("")}</select>
        </label>
        <p class="settings-hint" id="setting-lt-service"></p>
        <p class="settings-hint">While it is on, your text is sent to that LanguageTool server as you write. Without an account the free service has limits (about 20 requests a minute). Your dictionaries apply too.</p>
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
          <input type="text" id="setting-ai-url" value="${escapeAttr(settings.aiUrl)}" placeholder="https://api.anthropic.com">
        </label>
        <label>API Key
          <input type="password" id="setting-ai-key" value="${escapeAttr(settings.aiKey)}" placeholder="sk-...">
        </label>
        <label>Model
          <input type="text" id="setting-ai-model" value="${escapeAttr(settings.aiModel)}">
        </label>
        <p class="settings-hint" id="setting-ai-detected"></p>${import.meta.env.MODE === "demo" ? `
        <p class="settings-hint" id="setting-demo-keys">In the online demo, requests go straight from your browser to the provider. Your key is stored in this browser for this website until you delete it here. Use a key with a spending limit.</p>` : ""}
        <p class="settings-hint">Works with Anthropic (Claude), OpenRouter, OpenAI, OpenCode Zen, Google Gemini, Ollama and other OpenAI-compatible servers; the provider is detected from the URL. The key is stored on this computer and sent only to that URL.</p>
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

  const aiUrlInput = overlay.querySelector("#setting-ai-url") as HTMLInputElement;
  const aiKeyInput = overlay.querySelector("#setting-ai-key") as HTMLInputElement;
  const aiModelInput = overlay.querySelector("#setting-ai-model") as HTMLInputElement;
  const aiDetected = overlay.querySelector("#setting-ai-detected") as HTMLElement;
  const updateDetected = () => {
    const id = detectProvider(aiUrlInput.value, aiKeyInput.value);
    if (!id) {
      aiDetected.textContent = "Enter the API URL of your AI provider to use the AI tools.";
      aiModelInput.placeholder = "";
      return;
    }
    const p = PROVIDERS[id];
    aiDetected.textContent = `Detected: ${p.label}${aiUrlInput.value.trim() ? "" : ` (${p.defaultUrl})`}` +
      (p.defaultModel ? `. Leave the model empty to use ${p.defaultModel}.` : ". Enter a model.");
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
    ltService.textContent = `Uses ${ep.label}${ep.service === "custom" ? "" : ` (${ep.url.replace(/\/v2\/check$/, "")})`}.` +
      (partial ? " Premium needs both the username and the API key." : "");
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
