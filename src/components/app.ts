import { createEditor, type EditorConfig } from "../editor/editor";
import { setEditorContent, getEditorContent, undoChange, redoChange, cutSelection, copySelection, pasteClipboard, openFind, getLineColumn, toggleLineNumbers, setReadOnly } from "../editor/editor-commands";
import { EditorView } from "codemirror";
import { openFileDialog, openFolderDialog, loadFile, saveFileDialog, writeFile } from "../utils/file-commands";
import {
  createTab,
  getActiveTab,
  getTabs,
  switchTab,
  updateSavedContent,
  setTabFilePath,
  setTabEditorContent,
  isTabDirty,
  hasAnyTab,
  Tab,
  onChange as onTabsChange,
} from "../state/tabs";
import { renderTabBar, refresh as refreshTabBar } from "./tab-bar";
import { renderSidebar } from "./sidebar";
import { isSidebarOpen, toggleSidebar, navigateTo, loadLastFolder, getCurrentDir } from "../state/sidebar";
import { isAiSidebarOpen, toggleAiSidebar, setInitState, getInitState } from "../state/ai-sidebar";
import { addRecentFile } from "../state/recent-files";
import { renderMenuBar, refreshMenuBar } from "./menu-bar";
import { renderAiSidebar } from "./ai-sidebar";
import { openSettingsModal } from "./settings-modal";
import { listen } from "@tauri-apps/api/event";
import { AI_PROMPTS } from "../data/ai-prompts";
import { initFlaireFolder } from "../utils/init-service";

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
  setReadOnly(editorView, tab.readOnly);
  updateWordCount(tab.editorContent);
}

export function createApp(root: HTMLElement): void {
  appRoot = root;
  root.innerHTML = `
    <div class="menu-bar" id="menu-bar"></div>
    <div class="main-layout">
      <div class="sidebar collapsed" id="sidebar"></div>
      <div class="main-content">
        <div class="tab-bar" id="tab-bar"></div>
        <div class="welcome-screen" id="welcome-screen">
          <h2>Welcome to Flaire</h2>
          <p>Open a folder to get started with AI-powered writing tools.</p>
          <div class="welcome-actions">
            <button id="welcome-open-file">Open File</button>
            <button id="welcome-open-folder">Open Folder</button>
          </div>
        </div>
        <div class="editor-container" id="editor-container"></div>
      </div>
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

  renderSidebar(sidebarEl, (path: string) => {
    if (!editorView) return;

    // Check if this file is already open in a tab
    const existing = getTabs().find(t => t.filePath === path);
    if (existing) {
      syncTabContent();
      switchTab(existing.id);
      loadTabIntoEditor(existing);
      refreshTabBar();
      return;
    }

    loadFile(path).then(result => {
      if (result.ok) {
        syncTabContent();
        const newId = createTab(result.path, result.content);
        setTabFilePath(newId, result.path);
        loadTabIntoEditor(getActiveTab()!);
        refreshTabBar();
        clearStatus();
        addRecentFile(result.path);
      }
    });
  });

  renderAiSidebar(aiSidebarEl, () => editorView ? getEditorContent(editorView) : "", async () => {
    const dir = getCurrentDir();
    if (!dir) return { ok: false, error: "No directory opened" };
    const result = await initFlaireFolder(dir);
    if (result.ok) {
      setInitState("active");
    }
    return result;
  });

  // Welcome screen buttons
  root.querySelector("#welcome-open-file")?.addEventListener("click", handleOpen);
  root.querySelector("#welcome-open-folder")?.addEventListener("click", handleOpenFolder);

  // Update directory-dependent state
  updateDirectoryState();

  // Re-check welcome/editor when tabs change
  onTabsChange(() => updateDirectoryState());

  // HTML menu bar with File dropdown
  renderMenuBar(menuEl, (action, payload) => {
    switch (action) {
      case "new": handleNew(); break;
      case "open": handleOpen(); break;
      case "open-folder": handleOpenFolder(); break;
      case "save": handleSave(); break;
      case "save-as": handleSaveAs(); break;
      case "open-recent":
        if (payload) handleOpenRecent(payload);
        break;
      case "open-prompt":
        if (payload) handleOpenPrompt(payload);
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

  // Auto-load last opened folder on startup
  loadLastFolder().then(loaded => {
    if (loaded && appRoot) {
      toggleSidebar();
      const sidebarEl = appRoot.querySelector("#sidebar") as HTMLElement;
      if (sidebarEl) sidebarEl.classList.remove("collapsed");
      updateDirectoryState();
    }
  });

  // Listen for CLI file/folder open
  listen<string>("cli-open", (event) => {
    const path = event.payload;
    if (!path) return;

    // Check if path is a file or folder by extension
    const ext = path.split(".").pop()?.toLowerCase();
    if (ext && OPENABLE_EXTENSIONS.includes(ext)) {
      // Open as file
      loadFile(path).then(result => {
        if (result.ok && editorView) {
          syncTabContent();
          const newId = createTab(result.path, result.content);
          setTabFilePath(newId, result.path);
          loadTabIntoEditor(getActiveTab()!);
          refreshTabBar();
          const parentDir = result.path.replace(/\/[^/]+$/, "") || "/";
          navigateTo(parentDir);
          updateDirectoryState();
        }
      });
    } else {
      navigateTo(path);
      updateDirectoryState();
      if (!isSidebarOpen() && appRoot) {
        toggleSidebar();
        const sidebarEl = appRoot.querySelector("#sidebar") as HTMLElement;
        if (sidebarEl) sidebarEl.classList.remove("collapsed");
      }
    }
  });
}

const OPENABLE_EXTENSIONS = ["txt", "md"];

function updateDirectoryState(): void {
  const dir = getCurrentDir();
  const hasTabs = hasAnyTab();
  const welcome = document.getElementById("welcome-screen") as HTMLElement;
  const editor = document.getElementById("editor-container") as HTMLElement;

  if (dir || hasTabs) {
    if (welcome) welcome.style.display = "none";
    if (editor) editor.style.display = "";
    if (dir && getInitState() === "disabled") setInitState("init");
  } else {
    if (welcome) welcome.style.display = "";
    if (editor) editor.style.display = "none";
    setInitState("disabled");
  }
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

  const parentDir = result.path.replace(/\/[^/]+$/, "") || "/";
  await navigateTo(parentDir);
  updateDirectoryState();
  if (!isSidebarOpen() && appRoot) {
    toggleSidebar();
    const sidebarEl = appRoot.querySelector("#sidebar") as HTMLElement;
    if (sidebarEl) sidebarEl.classList.remove("collapsed");
  }
}

async function handleOpenFolder(): Promise<void> {
  const path = await openFolderDialog();
  if (!path) return;

  await navigateTo(path);
  updateDirectoryState();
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

function handleOpenPrompt(name: string): void {
  if (!editorView) return;

  const prompt = AI_PROMPTS.find(p => p.name === name);
  if (!prompt) return;

  syncTabContent();
  const newId = createTab(null, prompt.content, true);
  setTabEditorContent(newId, prompt.content);
  loadTabIntoEditor(getActiveTab()!);
  refreshTabBar();
  clearStatus();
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
