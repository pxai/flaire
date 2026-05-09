import { getRecentFiles } from "../state/recent-files";
import { isSidebarOpen } from "../state/sidebar";
import { isAiSidebarOpen } from "../state/ai-sidebar";

let onAction: ((action: string, payload?: string) => void) | null = null;
let lineNumbersVisible = true;
let statusBarVisible = true;

export function renderMenuBar(
  container: HTMLElement,
  actionHandler: (action: string, payload?: string) => void,
  lnVisible?: boolean,
  sbVisible?: boolean,
): void {
  onAction = actionHandler;
  if (lnVisible !== undefined) lineNumbersVisible = lnVisible;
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

  container.innerHTML = `
    <div class="menu-bar-inner">
      <div class="menu-dropdown">
        <button class="menu-trigger" data-menu="file">File</button>
        <div class="menu-panel" data-panel="file">
          <div class="menu-item" data-action="new">New<span class="menu-shortcut">⌘N</span></div>
          <div class="menu-item" data-action="open">Open...<span class="menu-shortcut">⌘O</span></div>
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
        <button class="menu-trigger" data-menu="view">View</button>
        <div class="menu-panel" data-panel="view">
          <div class="menu-item" data-action="toggle-sidebar">${isSidebarOpen() ? "✓ " : ""}Toggle Sidebar<span class="menu-shortcut">⌘B</span></div>
          <div class="menu-item" data-action="toggle-ai-sidebar">${isAiSidebarOpen() ? "✓ " : ""}Toggle AI Tools</div>
          <div class="menu-item" data-action="toggle-statusbar">${statusBarVisible ? "✓ " : ""}Toggle Status Bar</div>
          <div class="menu-separator"></div>
          <div class="menu-item" data-action="toggle-line-numbers">${lineNumbersVisible ? "✓ " : ""}Toggle Line Numbers</div>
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

      // Close panel
      const panel = container.querySelector(".menu-panel") as HTMLElement;
      if (panel) panel.style.display = "none";

      if (onAction) onAction(action, path);
    });
  });

  // Close on outside click
  document.addEventListener("click", (e) => {
    if (!container.contains(e.target as Node)) {
      const panel = container.querySelector(".menu-panel") as HTMLElement;
      if (panel) panel.style.display = "none";
    }
  });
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
