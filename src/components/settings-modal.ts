import { getSettings, setTheme, setFontSize, setAutoSaveInterval, setAiUrl, setAiKey, Theme } from "../state/settings";

export function openSettingsModal(): void {
  const settings = getSettings();

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";

  overlay.innerHTML = `
    <div class="modal settings-modal">
      <h2>Settings</h2>

      <div class="settings-section">
        <h3>Appearance</h3>
        <label>Theme
          <select id="setting-theme">
            <option value="system" ${settings.theme === "system" ? "selected" : ""}>System</option>
            <option value="light" ${settings.theme === "light" ? "selected" : ""}>Light</option>
            <option value="dark" ${settings.theme === "dark" ? "selected" : ""}>Dark</option>
          </select>
        </label>
      </div>

      <div class="settings-section">
        <h3>Editor</h3>
        <label>Font Size
          <input type="number" id="setting-font-size" value="${settings.fontSize}" min="10" max="36">
        </label>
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

  // Preview: apply theme immediately as user selects
  themeSelect.addEventListener("change", () => {
    setTheme(themeSelect.value as Theme);
  });

  // Preview: apply font size immediately
  fontSizeInput.addEventListener("input", () => {
    document.documentElement.style.setProperty("--editor-font-size", `${fontSizeInput.value}px`);
  });

  overlay.querySelectorAll("[data-action]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const action = (e.target as HTMLElement).getAttribute("data-action");

      if (action === "save") {
        const newTheme = themeSelect.value as Theme;
        const newFontSize = parseInt(fontSizeInput.value, 10) || 14;
        const autoSaveVal = parseInt((overlay.querySelector("#setting-auto-save") as HTMLInputElement).value, 10) || 0;
        const aiUrl = (overlay.querySelector("#setting-ai-url") as HTMLInputElement).value;
        const aiKey = (overlay.querySelector("#setting-ai-key") as HTMLInputElement).value;

        setTheme(newTheme);
        setFontSize(newFontSize);
        setAutoSaveInterval(autoSaveVal * 1000);
        setAiUrl(aiUrl);
        setAiKey(aiKey);

        // Apply editor font size
        document.documentElement.style.setProperty("--editor-font-size", `${newFontSize}px`);
      } else {
        // Cancel: restore original theme
        const orig = getSettings();
        setTheme(orig.theme);
        document.documentElement.style.setProperty("--editor-font-size", `${orig.fontSize}px`);
      }

      overlay.remove();
    });
  });

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) {
      const orig = getSettings();
      setTheme(orig.theme);
      document.documentElement.style.setProperty("--editor-font-size", `${orig.fontSize}px`);
      overlay.remove();
    }
  });

  document.body.appendChild(overlay);
}

function escapeAttr(str: string): string {
  return str.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
