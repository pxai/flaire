import { t, LOCALES, languageName, systemLocale } from "../i18n";
import {
  getSettings,
  setShowLineNumbers,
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
} from "../state/settings";
import { detectProvider, PROVIDERS } from "../ai/providers";
import { LT_LANGUAGES, resolveLtEndpoint } from "../languagetool/client";
import { SPELL_LANGUAGES, type SpellLanguage } from "../spellcheck/dictionary";
import { getUserWords, setUserWords } from "../spellcheck/dictionaries";
import { openAppearanceModal } from "./appearance-modal";

export function openSettingsModal(onSaved?: () => void): void {
  const settings = getSettings();

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";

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
        <p class="settings-hint">${t("appearance.hint")}</p>
        <button type="button" class="settings-button" data-action="open-appearance">${t("menu.appearance")}</button>
      </div>

      <div class="settings-section">
        <h3>${t("settings.editor")}</h3>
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

  const lineNumbersInput = overlay.querySelector("#setting-line-numbers") as HTMLInputElement;

  const close = () => overlay.remove();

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

      if (action === "open-appearance") {
        close();
        openAppearanceModal(onSaved);
        return;
      }

      if (action === "save") {
        const autoSaveVal = parseInt((overlay.querySelector("#setting-auto-save") as HTMLInputElement).value, 10) || 0;
        const aiUrl = (overlay.querySelector("#setting-ai-url") as HTMLInputElement).value;
        const aiKey = (overlay.querySelector("#setting-ai-key") as HTMLInputElement).value;
        const aiModel = (overlay.querySelector("#setting-ai-model") as HTMLInputElement).value;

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
