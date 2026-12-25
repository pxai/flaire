import { getRecentFiles } from "../state/recent-files";
import { isFullScreen } from "./full-screen";
import { isSidebarOpen } from "../state/sidebar";
import { getPomodoro, formatRemaining } from "../productivity/pomodoro";
import { isAiSidebarOpen } from "../state/ai-sidebar";
import { getSettings, getAvailableThemes, getResolvedTheme } from "../state/settings";
import { FONT_FAMILIES, BACKGROUNDS, PAGE_WIDTHS } from "../themes/presets";

let onAction: ((action: string, payload?: string) => void) | null = null;
let statusBarVisible = true;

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
    : '<div class="menu-item menu-item-disabled">No recent files</div>';

  const settings = getSettings();
  const check = (on: boolean) => (on ? "✓ " : "");

  const themeItems = getAvailableThemes().map(t => `
          <div class="menu-item" data-action="set-theme" data-path="${escapeAttr(t.id)}">${check(settings.theme === t.id)}${escapeHtml(t.name)}</div>`).join("");

  const fontItems = [
    `<div class="menu-item" data-action="set-font-family" data-path="">${check(settings.fontFamily === null)}Theme Default</div>`,
    ...FONT_FAMILIES.map(f => `
          <div class="menu-item" data-action="set-font-family" data-path="${escapeAttr(f.id)}">${check(settings.fontFamily === f.value)}${escapeHtml(f.label)}</div>`),
  ].join("");

  const customBg = settings.editorBackground !== null && !BACKGROUNDS.some(b => b.value === settings.editorBackground);
  const bgItems = [
    `<div class="menu-item" data-action="set-background" data-path="">${check(settings.editorBackground === null)}Theme Default</div>`,
    ...BACKGROUNDS.map(b => `
          <div class="menu-item" data-action="set-background" data-path="${escapeAttr(b.id)}"><span>${check(settings.editorBackground === b.value)}<span class="menu-swatch" style="background:${escapeAttr(b.value)}"></span>${escapeHtml(b.label)}</span></div>`),
    `<div class="menu-item" data-action="pick-background">${check(customBg)}Custom…</div>`,
  ].join("");

  const pageItems = PAGE_WIDTHS.map(w => `
          <div class="menu-item" data-action="set-page-width" data-path="${w}">${check(settings.pageWidth === w)}${w === 100 ? "Full Width" : `${w}%`}</div>`).join("");

  container.innerHTML = `
    <div class="menu-bar-inner">
      <div class="menu-dropdown">
        <button class="menu-trigger" data-menu="file">File</button>
        <div class="menu-panel" data-panel="file">
          <div class="menu-item" data-action="new">New<span class="menu-shortcut">⌘N</span></div>
          <div class="menu-item" data-action="open">Open...<span class="menu-shortcut">⌘O</span></div>
          <div class="menu-item" data-action="new-project">New Book Project...</div>
          <div class="menu-item" data-action="open-folder">Open Folder...</div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="save">Save<span class="menu-shortcut">⌘S</span></div>
          <div class="menu-item" data-action="save-as">Save As...<span class="menu-shortcut">⇧⌘S</span></div>
          <div class="menu-separator"></div>
          <div class="menu-item-label">Recent Files</div>
          ${recentItems}
          <div class="menu-separator"></div>
          <div class="menu-item-label">AI Prompts</div>
          <div class="menu-item" data-action="open-prompt" data-path="AGENT_EDITOR">Agent Editor</div>
          <div class="menu-item" data-action="open-prompt" data-path="STORY">Story</div>
          <div class="menu-item" data-action="open-prompt" data-path="CHARACTER">Character</div>
          <div class="menu-item" data-action="open-prompt" data-path="IMMERSION">Immersion</div>
          <div class="menu-item" data-action="open-prompt" data-path="DIALOGUE">Dialogue</div>
          <div class="menu-item" data-action="open-prompt" data-path="PACING">Pacing</div>
          <div class="menu-item" data-action="open-prompt" data-path="STYLE">Style</div>
          <div class="menu-item" data-action="open-prompt" data-path="GRAMMAR">Grammar</div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="settings">Settings...</div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="quit">Quit<span class="menu-shortcut">⌘Q</span></div>
        </div>
      </div>
      <div class="menu-dropdown">
        <button class="menu-trigger" data-menu="edit">Edit</button>
        <div class="menu-panel" data-panel="edit">
          <div class="menu-item" data-action="undo">Undo<span class="menu-shortcut">⌘Z</span></div>
          <div class="menu-item" data-action="redo">Redo<span class="menu-shortcut">⇧⌘Z</span></div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="cut">Cut<span class="menu-shortcut">⌘X</span></div>
          <div class="menu-item" data-action="copy">Copy<span class="menu-shortcut">⌘C</span></div>
          <div class="menu-item" data-action="paste">Paste<span class="menu-shortcut">⌘V</span></div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="find">Find<span class="menu-shortcut">⌘F</span></div>
          <div class="menu-item" data-action="find-replace">Find &amp; Replace<span class="menu-shortcut">⌘H</span></div>
        </div>
      </div>
      <div class="menu-dropdown">
        <button class="menu-trigger" data-menu="tools">Tools</button>
        <div class="menu-panel" data-panel="tools">
          ${toolsItems()}
        </div>
      </div>
      <div class="menu-dropdown">
        <button class="menu-trigger" data-menu="view">View</button>
        <div class="menu-panel menu-panel-scroll" data-panel="view">
          <div class="menu-item" data-action="toggle-sidebar">${isSidebarOpen() ? "✓ " : ""}Toggle Sidebar<span class="menu-shortcut">⌘B</span></div>
          <div class="menu-item" data-action="open-changes">Changes (History)</div>
          <div class="menu-item" data-action="toggle-ai-sidebar">${isAiSidebarOpen() ? "✓ " : ""}Toggle AI Tools</div>
          <div class="menu-item" data-action="toggle-statusbar">${statusBarVisible ? "✓ " : ""}Toggle Status Bar</div>
          <div class="menu-item" data-action="toggle-full-screen">${isFullScreen() ? "✓ " : ""}Full Screen<span class="menu-shortcut">⇧⌘F</span></div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="toggle-line-numbers">${check(settings.showLineNumbers)}Line Numbers</div>
          <div class="menu-item${settings.ltEnabled ? " menu-item-muted" : ""}" data-action="toggle-spellcheck"${settings.ltEnabled ? ' title="LanguageTool is checking instead"' : ""}>${check(settings.spellcheck)}Spelling &amp; Grammar${settings.ltEnabled ? '<span class="menu-shortcut">LanguageTool on</span>' : ""}</div>
          <div class="menu-item" data-action="toggle-languagetool">${check(settings.ltEnabled)}LanguageTool</div>
          <div class="menu-item" data-action="open-languagetool">LanguageTool Panel</div>
          <div class="menu-item" data-action="open-problems">Problems List<span class="menu-shortcut">⇧⌘M</span></div>
          <div class="menu-separator"></div>
          <div class="menu-item-label">Page Width</div>
          ${pageItems}
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="toggle-dark-theme">${check(getResolvedTheme() === "dark")}Dark Theme</div>
          <div class="menu-item-label">Themes</div>
          ${themeItems}
          <div class="menu-separator"></div>
          <div class="menu-item-label">Font</div>
          <div class="menu-item" data-action="font-increase">Increase Font Size<span class="menu-shortcut">⌘=</span></div>
          <div class="menu-item" data-action="font-decrease">Decrease Font Size<span class="menu-shortcut">⌘-</span></div>
          <div class="menu-item" data-action="font-reset">Reset Font Size<span class="menu-shortcut">⌘0</span></div>
          ${fontItems}
          <div class="menu-separator"></div>
          <div class="menu-item-label">Background</div>
          ${bgItems}
        </div>
      </div>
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
          ${item("start-pomodoro", "Start Pomodoro", !p.running, `${settings.pomodoroMinutes} min`)}
          ${item("stop-pomodoro", "Stop Pomodoro", p.running, p.running ? `${formatRemaining(p.remaining)} left` : "")}
          <div class="menu-item" data-action="pomodoro-settings">Pomodoro Settings…</div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="open-forest">Writing Forest &amp; Stats</div>`;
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
