import { getTabs, getActiveTabId, switchTab, closeTab, isTabDirty, Tab } from "../state/tabs";
import { t } from "../i18n";
import { isSidebarOpen, toggleSidebar } from "../state/sidebar";
import { isAiSidebarOpen, toggleAiSidebar } from "../state/ai-sidebar";
import { menuIcon, botIcon, refreshIcons } from "../utils/icons";

let container: HTMLElement | null = null;
let onSaveTab: ((id: string) => Promise<boolean>) | null = null;
let onNewTab: (() => void) | null = null;
let onSwitchTab: ((id: string) => void) | null = null;
let onTabClosed: (() => void) | null = null;

/**
 * `switchFn` must load the chosen tab into the editor (after keeping the current tab's text);
 * `closedFn` runs after a tab is closed, so the app can load the tab that became active.
 */
export function renderTabBar(
  parent: HTMLElement,
  saveFn: (id: string) => Promise<boolean>,
  newTabFn: () => void,
  switchFn?: (id: string) => void,
  closedFn?: () => void,
): void {
  container = parent;
  onSaveTab = saveFn;
  onNewTab = newTabFn;
  onSwitchTab = switchFn ?? null;
  onTabClosed = closedFn ?? null;
  refresh();
}

/** Close a tab without asking (its file is gone). */
export function closeTabNow(id: string): void {
  closeAndReload(id);
}

function closeAndReload(id: string): void {
  closeTab(id);
  onTabClosed?.();
  refresh();
}

export function refresh(): void {
  if (!container) return;
  const tabs = getTabs();
  const activeId = getActiveTabId();

  container.innerHTML = `
    <button class="tab-bar-toggle" id="tab-bar-toggle" title="${t("menu.toggleSidebar")}">${menuIcon()}</button>
    <div class="tab-bar-inner">
      ${tabs.map(tab => renderTab(tab, tab.id === activeId)).join("")}
      <button class="tab-bar-add" id="tab-bar-add" title="${t("tabs.newTab")}">+</button>
    </div>
    <button class="tab-bar-toggle" id="tab-bar-ai-toggle" title="${t("menu.toggleAi")}">${botIcon()}</button>
  `;

  container.querySelector("#tab-bar-add")?.addEventListener("click", () => {
    if (onNewTab) onNewTab();
  });

  container.querySelector("#tab-bar-toggle")?.addEventListener("click", () => {
    toggleSidebar();
    const sidebar = document.getElementById("sidebar");
    if (sidebar) sidebar.classList.toggle("collapsed", !isSidebarOpen());
  });

  container.querySelector("#tab-bar-ai-toggle")?.addEventListener("click", () => {
    toggleAiSidebar();
    const aiSidebar = document.getElementById("ai-sidebar");
    if (aiSidebar) aiSidebar.classList.toggle("collapsed", !isAiSidebarOpen());
  });

  container.querySelectorAll(".tab").forEach(el => {
    const id = el.getAttribute("data-tab-id")!;
    el.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;
      if (target.classList.contains("tab-close")) {
        e.stopPropagation();
        handleCloseTab(id);
      } else if (id !== getActiveTabId()) {
        if (onSwitchTab) onSwitchTab(id);
        else switchTab(id);
        refresh();
      }
    });
  });

  refreshIcons();
}

function renderTab(tab: Tab, isActive: boolean): string {
  const dirty = isTabDirty(tab.id);
  const marker = dirty ? " *" : "";
  const activeClass = isActive ? "active" : "";
  const tooltip = tab.filePath ?? tab.title;

  return `
    <div class="tab ${activeClass}" data-tab-id="${tab.id}" title="${escapeAttr(tooltip)}">
      <span class="tab-title">${escapeHtml(tab.title)}${marker}</span>
      <button class="tab-close" title="${t("common.close")}">×</button>
    </div>
  `;
}

function handleCloseTab(id: string): void {
  if (isTabDirty(id)) {
    showCloseModal(id);
  } else {
    closeAndReload(id);
  }
}

function showCloseModal(id: string): void {
  const tab = getTabs().find(t => t.id === id);
  const name = tab?.title ?? t("tabs.thisTab");

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";

  overlay.innerHTML = `
    <div class="modal">
      <p>${t("tabs.saveBeforeClosing", { name: `<strong>${escapeHtml(name)}</strong>` })}</p>
      <div class="modal-actions">
        <button class="danger" data-action="close">${t("tabs.dontSave")}</button>
        <button data-action="cancel">${t("common.cancel")}</button>
        <button class="primary" data-action="save">${t("menu.save")}</button>
      </div>
    </div>
  `;

  overlay.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      const action = (e.target as HTMLElement).getAttribute("data-action");
      overlay.remove();

      if (action === "save" && onSaveTab) {
        const saved = await onSaveTab(id);
        if (saved) closeAndReload(id);
      } else if (action === "close") {
        closeAndReload(id);
      }
    });
  });

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });

  document.body.appendChild(overlay);
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str: string): string {
  return str.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
