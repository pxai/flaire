import { createEditor, type EditorConfig } from "../editor/editor";
import { setEditorContent, getEditorContent, undoChange, redoChange, cutSelection, copySelection, pasteClipboard, openFind, getLineColumn, toggleLineNumbers } from "../editor/editor-commands";
import { EditorView } from "codemirror";
import { openFileDialog, loadFile, saveFileDialog, writeFile } from "../utils/file-commands";
import {
  createTab,
  getActiveTab,
  getTabs,
  updateSavedContent,
  setTabFilePath,
  setTabEditorContent,
  isTabDirty,
  hasAnyTab,
  Tab,
} from "../state/tabs";
import { renderTabBar, refresh as refreshTabBar } from "./tab-bar";
import { renderSidebar } from "./sidebar";
import { isSidebarOpen, toggleSidebar, navigateTo } from "../state/sidebar";
import { isAiSidebarOpen, toggleAiSidebar } from "../state/ai-sidebar";
import { addRecentFile } from "../state/recent-files";
import { renderMenuBar, refreshMenuBar } from "./menu-bar";
import { renderAiSidebar } from "./ai-sidebar";
import { openSettingsModal } from "./settings-modal";

let editorView: EditorView | null = null;
let wordCountEl: HTMLElement | null = null;
let appRoot: HTMLElement | null = null;
let menuBarEl: HTMLElement | null = null;

function updateWordCount(text: string): void {
  if (!wordCountEl) return;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  let status = `Words: ${words}`;
  if (editorView) {
    const { line, column } = getLineColumn(editorView);
    status += ` — Ln ${line}, Col ${column}`;
  }
  wordCountEl.textContent = status;
}

function showStatus(message: string, isError: boolean = false): void {
  if (!wordCountEl) return;
  wordCountEl.textContent = message;
  wordCountEl.classList.toggle("error", isError);
}

function clearStatus(): void {
  if (!wordCountEl) return;
  wordCountEl.classList.remove("error");
}

function syncTabContent(): void {
  if (!editorView) return;
  const tab = getActiveTab();
  if (tab) {
    setTabEditorContent(tab.id, getEditorContent(editorView));
  }
}

function loadTabIntoEditor(tab: Tab): void {
  if (!editorView) return;
  setEditorContent(editorView, tab.editorContent);
  updateWordCount(tab.editorContent);
}

export function createApp(root: HTMLElement): void {
  appRoot = root;
  root.innerHTML = `
    <div class="menu-bar" id="menu-bar"></div>
    <div class="tab-bar" id="tab-bar"></div>
    <div class="main-layout">
      <div class="sidebar collapsed" id="sidebar"></div>
      <div class="editor-container" id="editor-container"></div>
      <div class="ai-sidebar collapsed" id="ai-sidebar"></div>
    </div>
    <div class="status-bar">
      <span class="word-count" id="word-count">Words: 0</span>
    </div>
  `;

  const menuEl = root.querySelector("#menu-bar") as HTMLElement;
  menuBarEl = menuEl;
  const tabBarEl = root.querySelector("#tab-bar") as HTMLElement;
  const editorContainer = root.querySelector("#editor-container") as HTMLElement;
  wordCountEl = root.querySelector("#word-count") as HTMLElement;
  const sidebarEl = root.querySelector("#sidebar") as HTMLElement;
  const aiSidebarEl = root.querySelector("#ai-sidebar") as HTMLElement;

  const config: EditorConfig = {
    parent: editorContainer,
    initialContent: "",
    onChange: () => {
      clearStatus();
      syncTabContent();
      if (editorView) updateWordCount(getEditorContent(editorView));
      refreshTabBar();
    },
  };

  editorView = createEditor(config);

  if (!hasAnyTab()) {
    createTab(null, "# Welcome to Flaire\n\nStart writing your book...\n");
  }

  loadTabIntoEditor(getActiveTab()!);
  refreshTabBar();

  renderTabBar(
    tabBarEl,
    async (id: string) => {
      // Save the given tab (used by close modal)
      const tab = getActiveTab();
      if (!tab || !editorView) return false;

      const content = getEditorContent(editorView);
      const path = tab.filePath;

      if (path) {
        const result = await writeFile(path, content);
        if (result.ok) {
          updateSavedContent(id, content);
          showStatus("Saved");
          return true;
        }
        showStatus(result.error, true);
        return false;
      }

      // No path — need save dialog
      const savePath = await saveFileDialog();
      if (!savePath) return false;

      const result = await writeFile(savePath, content);
      if (result.ok) {
        setTabFilePath(id, result.path);
        updateSavedContent(id, content);
        showStatus("Saved");
        return true;
      }
      showStatus(result.error, true);
      return false;
    },
    () => {
      if (editorView) {
        syncTabContent();
        createTab();
        loadTabIntoEditor(getActiveTab()!);
        refreshTabBar();
        clearStatus();
      }
    },
  );

  renderSidebar(sidebarEl);

  renderAiSidebar(aiSidebarEl, () => editorView ? getEditorContent(editorView) : "");

  // HTML menu bar with File dropdown
  renderMenuBar(menuEl, (action, payload) => {
    switch (action) {
      case "new": handleNew(); break;
      case "open": handleOpen(); break;
      case "save": handleSave(); break;
      case "save-as": handleSaveAs(); break;
      case "open-recent":
        if (payload) handleOpenRecent(payload);
        break;
      case "quit":
        handleQuit();
        break;
      case "settings":
        openSettingsModal();
        break;
      case "undo": if (editorView) undoChange(editorView); break;
      case "redo": if (editorView) redoChange(editorView); break;
      case "cut": if (editorView) cutSelection(editorView); break;
      case "copy": if (editorView) copySelection(editorView); break;
      case "paste": if (editorView) pasteClipboard(editorView); break;
      case "find": if (editorView) openFind(editorView); break;
      case "find-replace": if (editorView) openFind(editorView); break;
      case "toggle-sidebar":
        toggleSidebar();
        if (appRoot) {
          const sEl = appRoot.querySelector("#sidebar") as HTMLElement;
          if (sEl) sEl.classList.toggle("collapsed", !isSidebarOpen());
        }
        break;
      case "toggle-ai-sidebar":
        toggleAiSidebar();
        if (appRoot) {
          const aEl = appRoot.querySelector("#ai-sidebar") as HTMLElement;
          if (aEl) aEl.classList.toggle("collapsed", !isAiSidebarOpen());
        }
        break;
      case "toggle-statusbar":
        if (appRoot) {
          const statusBar = appRoot.querySelector(".status-bar") as HTMLElement;
          if (statusBar) statusBar.classList.toggle("hidden");
        }
        break;
      case "toggle-line-numbers":
        if (editorView) toggleLineNumbers(editorView);
        break;
    }
  });

  document.addEventListener("keydown", handleKeyboard);
}

async function handleNew(): Promise<void> {
  if (!editorView) return;
  syncTabContent();
  createTab();
  loadTabIntoEditor(getActiveTab()!);
  refreshTabBar();
  clearStatus();
}

async function handleOpen(): Promise<void> {
  const path = await openFileDialog();
  if (!path) return;

  const result = await loadFile(path);
  if (!result.ok) {
    showStatus(result.error, true);
    return;
  }

  if (!editorView) return;

  syncTabContent();
  const newId = createTab(result.path, result.content);
  setTabFilePath(newId, result.path);
  loadTabIntoEditor(getActiveTab()!);
  refreshTabBar();
  clearStatus();

  addRecentFile(result.path);
  if (menuBarEl) refreshMenuBar(menuBarEl);

  // Show sidebar with the file's parent directory
  const parentDir = result.path.replace(/\/[^/]+$/, "") || "/";
  navigateTo(parentDir);
  if (!isSidebarOpen() && appRoot) {
    toggleSidebar();
    const sidebarEl = appRoot.querySelector("#sidebar") as HTMLElement;
    if (sidebarEl) sidebarEl.classList.remove("collapsed");
  }
}

async function handleSave(): Promise<void> {
  if (!editorView) return;

  const tab = getActiveTab();
  if (!tab) return;

  const path = tab.filePath;
  if (!path) {
    await handleSaveAs();
    return;
  }

  const content = getEditorContent(editorView);
  const result = await writeFile(path, content);

  if (!result.ok) {
    showStatus(result.error, true);
    return;
  }

  updateSavedContent(tab.id, content);
  refreshTabBar();
  showStatus("Saved");
}

async function handleSaveAs(): Promise<void> {
  if (!editorView) return;

  const tab = getActiveTab();
  if (!tab) return;

  const path = await saveFileDialog();
  if (!path) return;

  const content = getEditorContent(editorView);
  const result = await writeFile(path, content);

  if (!result.ok) {
    showStatus(result.error, true);
    return;
  }

  setTabFilePath(tab.id, result.path);
  updateSavedContent(tab.id, content);
  refreshTabBar();
  showStatus("Saved");
}

function handleKeyboard(e: KeyboardEvent): void {
  const mod = e.metaKey || e.ctrlKey;

  if (!mod) return;

  if (e.key === "s") {
    e.preventDefault();
    if (e.shiftKey) handleSaveAs();
    else handleSave();
  } else if (e.key === "n") {
    e.preventDefault();
    handleNew();
  } else if (e.key === "o") {
    e.preventDefault();
    handleOpen();
  } else if (e.key === "q") {
    e.preventDefault();
    handleQuit();
  }
}

async function handleOpenRecent(path: string): Promise<void> {
  if (!editorView) return;

  const result = await loadFile(path);
  if (!result.ok) {
    showStatus(result.error, true);
    return;
  }

  syncTabContent();
  const newId = createTab(result.path, result.content);
  setTabFilePath(newId, result.path);
  loadTabIntoEditor(getActiveTab()!);
  refreshTabBar();
  clearStatus();
  updateWordCount(getEditorContent(editorView));

  if (menuBarEl) refreshMenuBar(menuBarEl);
}

function handleQuit(): void {
  const allTabs = getTabs();
  const dirtyTabs = allTabs.filter(t => isTabDirty(t.id));

  if (dirtyTabs.length > 0) {
    const names = dirtyTabs.map(t => t.title).join(", ");
    const ok = confirm(
      `Unsaved changes in: ${names}\n\nQuit anyway?`,
    );
    if (!ok) return;
  }

  window.close();
}

export function getEditorView(): EditorView | null {
  return editorView;
}
