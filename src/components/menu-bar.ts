import { getRecentFiles } from "../state/recent-files";
import { t } from "../i18n";
import { isFullScreen } from "./full-screen";
import { isSidebarOpen } from "../state/sidebar";
import { getPomodoro, formatRemaining } from "../productivity/pomodoro";
import { getMixer } from "../sounds/mixer";
import { getBookRoot } from "../state/book";
import { isAiSidebarOpen } from "../state/ai-sidebar";
import { getSettings, getResolvedTheme } from "../state/settings";
import { FONT_FAMILIES, BACKGROUNDS, PAGE_WIDTHS } from "../themes/presets";
import { BASIC_FORMATS, CHARACTER_FORMATS, ADVANCED_FORMATS, FORMAT_SHORTCUTS, type Format } from "../editor/markdown-format";

let onAction: ((action: string, payload?: string) => void) | null = null;
let statusBarVisible = true;
/** Formats at the cursor, shown as pressed buttons; kept across re-renders */
let activeFormats: Set<string> = new Set();

export function renderMenuBar(
  container: HTMLElement,
  actionHandler: (action: string, payload?: string) => void,
  sbVisible?: boolean,
): void {
  onAction = actionHandler;
  if (sbVisible !== undefined) statusBarVisible = sbVisible;
  refresh(container);
}

function refresh(container: HTMLElement): void {
  const recent = getRecentFiles();

  const recentItems = recent.length > 0
    ? recent.map((p, i) => `
        <div class="menu-item" data-action="open-recent" data-path="${escapeAttr(p)}">
          ${i + 1}. ${escapeHtml(p.split("/").pop() || p)}
        </div>
      `).join("")
    : `<div class="menu-item menu-item-disabled">${t("menu.noRecent")}</div>`;

  const settings = getSettings();
  const check = (on: boolean) => (on ? "✓ " : "");


  const fontItems = [
    `<div class="menu-item" data-action="set-font-family" data-path="">${check(settings.fontFamily === null)}${t("menu.themeDefault")}</div>`,
    ...FONT_FAMILIES.map(f => `
          <div class="menu-item" data-action="set-font-family" data-path="${escapeAttr(f.id)}">${check(settings.fontFamily === f.value)}${escapeHtml(f.label)}</div>`),
  ].join("");

  const customBg = settings.editorBackground !== null && !BACKGROUNDS.some(b => b.value === settings.editorBackground);
  const bgItems = [
    `<div class="menu-item" data-action="set-background" data-path="">${check(settings.editorBackground === null)}${t("menu.themeDefault")}</div>`,
    ...BACKGROUNDS.map(b => `
          <div class="menu-item" data-action="set-background" data-path="${escapeAttr(b.id)}"><span>${check(settings.editorBackground === b.value)}<span class="menu-swatch" style="background:${escapeAttr(b.value)}"></span>${escapeHtml(b.label)}</span></div>`),
    `<div class="menu-item" data-action="pick-background">${check(customBg)}${t("menu.custom")}</div>`,
  ].join("");

  const pageItems = PAGE_WIDTHS.map(w => `
          <div class="menu-item" data-action="set-page-width" data-path="${w}">${check(settings.pageWidth === w)}${w === 100 ? t("menu.fullWidth") : `${w}%`}</div>`).join("");

  container.innerHTML = `
    <div class="menu-bar-inner">
      <div class="menu-dropdown">
        <button class="menu-trigger" data-menu="file">${t("menu.file")}</button>
        <div class="menu-panel" data-panel="file">
          <div class="menu-item" data-action="new">${t("menu.new")}<span class="menu-shortcut">⌘N</span></div>
          <div class="menu-item" data-action="open">${t("menu.open")}<span class="menu-shortcut">⌘O</span></div>
          <div class="menu-item" data-action="new-project">${t("menu.newProject")}</div>
          <div class="menu-item" data-action="open-folder">${t("menu.openFolder")}</div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="save">${t("menu.save")}<span class="menu-shortcut">⌘S</span></div>
          <div class="menu-item" data-action="save-as">${t("menu.saveAs")}<span class="menu-shortcut">⇧⌘S</span></div>
          <div class="menu-item" data-action="export">${t("menu.export")}<span class="menu-shortcut">⇧⌘E</span></div>
          <div class="menu-separator"></div>
          <div class="menu-item-label">${t("menu.recentFiles")}</div>
          ${recentItems}
          <div class="menu-separator"></div>
          <div class="menu-item-label">${t("menu.aiPrompts")}</div>
          <div class="menu-item" data-action="open-prompt" data-path="AGENT_EDITOR">${t("prompt.agentEditor")}</div>
          <div class="menu-item" data-action="open-prompt" data-path="STORY">${t("review.story")}</div>
          <div class="menu-item" data-action="open-prompt" data-path="CHARACTER">${t("review.character")}</div>
          <div class="menu-item" data-action="open-prompt" data-path="IMMERSION">${t("review.immersion")}</div>
          <div class="menu-item" data-action="open-prompt" data-path="DIALOGUE">${t("review.dialogue")}</div>
          <div class="menu-item" data-action="open-prompt" data-path="PACING">${t("review.pacing")}</div>
          <div class="menu-item" data-action="open-prompt" data-path="STYLE">${t("review.style")}</div>
          <div class="menu-item" data-action="open-prompt" data-path="GRAMMAR">${t("review.grammar")}</div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="settings">${t("menu.settings")}</div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="quit">${t("menu.quit")}<span class="menu-shortcut">⌘Q</span></div>
        </div>
      </div>
      <div class="menu-dropdown">
        <button class="menu-trigger" data-menu="edit">${t("menu.edit")}</button>
        <div class="menu-panel" data-panel="edit">
          <div class="menu-item" data-action="undo">${t("menu.undo")}<span class="menu-shortcut">⌘Z</span></div>
          <div class="menu-item" data-action="redo">${t("menu.redo")}<span class="menu-shortcut">⇧⌘Z</span></div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="cut">${t("menu.cut")}<span class="menu-shortcut">⌘X</span></div>
          <div class="menu-item" data-action="copy">${t("menu.copy")}<span class="menu-shortcut">⌘C</span></div>
          <div class="menu-item" data-action="paste">${t("menu.paste")}<span class="menu-shortcut">⌘V</span></div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="find">${t("menu.find")}<span class="menu-shortcut">⌘F</span></div>
          <div class="menu-item" data-action="find-replace">${t("menu.findReplace")}<span class="menu-shortcut">⌘H</span></div>
        </div>
      </div>
      <div class="menu-dropdown">
        <button class="menu-trigger" data-menu="tools">${t("menu.tools")}</button>
        <div class="menu-panel" data-panel="tools">
          ${toolsItems()}
        </div>
      </div>
      <div class="menu-dropdown">
        <button class="menu-trigger" data-menu="view">${t("menu.view")}</button>
        <div class="menu-panel menu-panel-scroll" data-panel="view">
          <div class="menu-item" data-action="toggle-sidebar">${isSidebarOpen() ? "✓ " : ""}${t("menu.toggleSidebar")}<span class="menu-shortcut">⌘\\</span></div>
          <div class="menu-item" data-action="open-changes">${t("menu.changes")}</div>
          <div class="menu-item" data-action="toggle-ai-sidebar">${isAiSidebarOpen() ? "✓ " : ""}${t("menu.toggleAi")}</div>
          <div class="menu-item" data-action="toggle-format-bar">${check(settings.formatBar)}${t("menu.formatBar")}</div>
          <div class="menu-item" data-action="toggle-statusbar">${statusBarVisible ? "✓ " : ""}${t("menu.toggleStatusBar")}</div>
          <div class="menu-item" data-action="toggle-full-screen">${isFullScreen() ? "✓ " : ""}${t("menu.fullScreen")}<span class="menu-shortcut">⇧⌘F</span></div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="toggle-line-numbers">${check(settings.showLineNumbers)}${t("menu.lineNumbers")}</div>
          <div class="menu-item${settings.ltEnabled ? " menu-item-muted" : ""}" data-action="toggle-spellcheck"${settings.ltEnabled ? ` title="${t("menu.ltCheckingInstead")}"` : ""}>${check(settings.spellcheck)}${t("menu.spelling")}${settings.ltEnabled ? `<span class="menu-shortcut">${t("menu.ltOn")}</span>` : ""}</div>
          <div class="menu-item" data-action="toggle-languagetool">${check(settings.ltEnabled)}LanguageTool</div>
          <div class="menu-item" data-action="open-languagetool">${t("menu.ltPanel")}</div>
          <div class="menu-item" data-action="open-problems">${t("menu.problems")}<span class="menu-shortcut">⇧⌘M</span></div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="open-appearance">${t("menu.appearance")}</div>
          <div class="menu-separator"></div>
          <div class="menu-item-label">${t("menu.pageWidth")}</div>
          ${pageItems}
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="toggle-dark-theme">${check(getResolvedTheme() === "dark")}${t("menu.darkTheme")}</div>
          <div class="menu-item" data-action="open-themes">${t("menu.themesDialog")}</div>
          <div class="menu-separator"></div>
          <div class="menu-item-label">${t("menu.font")}</div>
          <div class="menu-item" data-action="font-increase">${t("menu.fontIncrease")}<span class="menu-shortcut">⌘=</span></div>
          <div class="menu-item" data-action="font-decrease">${t("menu.fontDecrease")}<span class="menu-shortcut">⌘-</span></div>
          <div class="menu-item" data-action="font-reset">${t("menu.fontReset")}<span class="menu-shortcut">⌘0</span></div>
          ${fontItems}
          <div class="menu-separator"></div>
          <div class="menu-item-label">${t("menu.background")}</div>
          ${bgItems}
        </div>
      </div>
      ${settings.formatBar ? formatBar(settings.advancedFormat) : ""}
    </div>
  `;

  // Menu toggle
  container.querySelectorAll(".menu-trigger").forEach(trigger => {
    trigger.addEventListener("click", (e) => {
      const menuName = (e.currentTarget as HTMLElement).getAttribute("data-menu");
      const panel = container.querySelector(`[data-panel="${menuName}"]`) as HTMLElement;
      if (panel) {
        // Close all other panels
        container.querySelectorAll(".menu-panel").forEach(p => {
          if (p !== panel) (p as HTMLElement).style.display = "none";
        });
        const isOpen = panel.style.display === "block";
        panel.style.display = isOpen ? "none" : "block";
      }
    });
  });

  // Format buttons: keep the editor's selection (mousedown would take the focus)
  container.querySelectorAll<HTMLButtonElement>(".format-button").forEach(button => {
    button.addEventListener("mousedown", e => e.preventDefault());
    button.addEventListener("click", () => onAction?.("format", button.dataset.format));
  });
  showActiveFormats(container);

  // Menu item clicks
  container.querySelectorAll(".menu-item[data-action]").forEach(item => {
    item.addEventListener("click", () => {
      const action = item.getAttribute("data-action")!;
      const path = item.getAttribute("data-path") || undefined;

      // Close all panels
      container.querySelectorAll(".menu-panel").forEach(p => {
        (p as HTMLElement).style.display = "none";
      });

      if (onAction) onAction(action, path);
    });
  });

  // Close on outside click (register once per container; refresh() re-renders often)
  if (!outsideClickBound.has(container)) {
    outsideClickBound.add(container);
    document.addEventListener("click", (e) => {
      if (!container.contains(e.target as Node)) {
        container.querySelectorAll(".menu-panel").forEach(p => {
          (p as HTMLElement).style.display = "none";
        });
      }
    });
  }
}

const outsideClickBound = new WeakSet<HTMLElement>();

function toolsItems(): string {
  const settings = getSettings();
  const p = getPomodoro();
  const item = (action: string, label: string, enabled: boolean, note = "") =>
    `<div class="menu-item${enabled ? "" : " menu-item-muted"}" data-action="${enabled ? action : ""}">${label}${note ? `<span class="menu-shortcut">${note}</span>` : ""}</div>`;
  return `
          ${item("start-pomodoro", t("tools.startPomodoro"), !p.running, t("tools.minutes", { n: settings.pomodoroMinutes }))}
          ${item("stop-pomodoro", t("tools.stopPomodoro"), p.running, p.running ? t("tools.left", { time: formatRemaining(p.remaining) }) : "")}
          <div class="menu-item" data-action="pomodoro-settings">${t("tools.pomodoroSettings")}</div>
          <div class="menu-separator"></div>
          ${item("open-sounds", t("tools.sounds"), true, getMixer().isPlaying() ? t("tools.soundsOn") : "")}
          ${getMixer().isPlaying() ? item("pause-sounds", t("tools.pauseSounds"), true) : ""}
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="open-stats">${t("tools.stats")}</div>
          <div class="menu-item" data-action="open-forest">${t("tools.forest")}</div>
          ${item("open-tasks", t("tools.tasks"), !!getBookRoot(), getBookRoot() ? "" : t("tools.booksOnly"))}
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="toggle-advanced-format">${settings.advancedFormat ? "✓ " : ""}${t("tools.advancedFormat")}</div>
          <div class="menu-item" data-action="toggle-markdown-source">${settings.markdownSource ? "✓ " : ""}${t("tools.markdownSource")}</div>`;
}

/** Monochrome icons; text labels where a letter says it better (H1, B, I). */
const FORMAT_ICONS: Record<Format, string> = {
  h1: "H1",
  h2: "H2",
  h3: "H3",
  bold: "<b>B</b>",
  italic: "<i>I</i>",
  strike: "<s>S</s>",
  code: svg('<path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/>'),
  quote: svg('<path d="M5 5v14"/><path d="M10 8h9M10 12h9M10 16h6"/>'),
  bullet: svg('<circle cx="5" cy="7" r="1.2" fill="currentColor"/><circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="5" cy="17" r="1.2" fill="currentColor"/><path d="M10 7h10M10 12h10M10 17h10"/>'),
  numbered: svg('<path d="M4 5h1.5v4"/><path d="M4 9h3"/><path d="M4 14.5c0-.8.7-1.5 1.5-1.5S7 13.7 7 14.5c0 .9-3 2-3 3.5h3"/><path d="M11 7h9M11 12h9M11 17h9"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  "scene-break": "⁂",
  "em-dash": "—",
};

function svg(paths: string): string {
  return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function formatBar(advanced: boolean): string {
  const button = (f: Format) => {
    const shortcut = FORMAT_SHORTCUTS[f];
    const label = t(`format.${f}` as "format.bold");
    // A character is typed, not switched on and off, so it has no pressed state
    const pressed = CHARACTER_FORMATS.includes(f) ? "" : ` aria-pressed="false"`;
    return `<button type="button" class="format-button" data-format="${f}"${pressed} aria-label="${label}" title="${label}${shortcut ? ` (${shortcut})` : ""}">${FORMAT_ICONS[f]}</button>`;
  };
  return `
      <div class="format-bar" role="toolbar" aria-label="${t("format.toolbar")}">
        ${BASIC_FORMATS.map(button).join("")}
        <span class="format-separator" aria-hidden="true"></span>${CHARACTER_FORMATS.map(button).join("")}
        ${advanced ? `<span class="format-separator" aria-hidden="true"></span>${ADVANCED_FORMATS.map(button).join("")}` : ""}
      </div>`;
}

function showActiveFormats(container: ParentNode): void {
  container.querySelectorAll<HTMLButtonElement>(".format-button[aria-pressed]").forEach(b => {
    b.setAttribute("aria-pressed", String(activeFormats.has(b.dataset.format ?? "")));
  });
}

/** Press the buttons for the formats at the cursor. */
export function setActiveFormats(container: HTMLElement, formats: Set<string>): void {
  activeFormats = formats;
  showActiveFormats(container);
}

export function refreshMenuBar(container: HTMLElement): void {
  refresh(container);
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str: string): string {
  return str.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
