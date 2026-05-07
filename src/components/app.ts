import { createEditor, type EditorConfig } from "../editor/editor";
import { setEditorContent, getEditorContent } from "../editor/editor-commands";
import { EditorView } from "codemirror";
import { openFileDialog, loadFile, saveFileDialog, writeFile } from "../utils/file-commands";
import {
  createTab,
  getActiveTab,
  updateSavedContent,
  setTabFilePath,
  setTabEditorContent,
  hasAnyTab,
  Tab,
} from "../state/tabs";
import { renderTabBar, refresh as refreshTabBar } from "./tab-bar";
import { renderSidebar } from "./sidebar";
import { isSidebarOpen, toggleSidebar, navigateTo } from "../state/sidebar";

let editorView: EditorView | null = null;
let wordCountEl: HTMLElement | null = null;
let appRoot: HTMLElement | null = null;

function updateWordCount(text: string): void {
  if (!wordCountEl) return;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  wordCountEl.textContent = `Words: ${words}`;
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
    <div class="toolbar">
      <button id="btn-new">New</button>
      <button id="btn-open">Open</button>
      <button id="btn-save">Save</button>
      <button id="btn-save-as">Save As</button>
      <button class="toggle-sidebar" id="btn-toggle-sidebar" title="Toggle Sidebar">☰</button>
    </div>
    <div class="tab-bar" id="tab-bar"></div>
    <div class="main-layout">
      <div class="sidebar collapsed" id="sidebar"></div>
      <div class="editor-container" id="editor-container"></div>
    </div>
    <div class="status-bar">
      <span class="word-count" id="word-count">Words: 0</span>
    </div>
  `;

  const tabBarEl = root.querySelector("#tab-bar") as HTMLElement;
  const editorContainer = root.querySelector("#editor-container") as HTMLElement;
  wordCountEl = root.querySelector("#word-count") as HTMLElement;
  const sidebarEl = root.querySelector("#sidebar") as HTMLElement;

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
  );

  renderSidebar(sidebarEl);

  // Toggle sidebar button
  root.querySelector("#btn-toggle-sidebar")?.addEventListener("click", () => {
    toggleSidebar();
    sidebarEl.classList.toggle("collapsed", !isSidebarOpen());
  });

  root.querySelector("#btn-new")?.addEventListener("click", handleNew);
  root.querySelector("#btn-open")?.addEventListener("click", handleOpen);
  root.querySelector("#btn-save")?.addEventListener("click", handleSave);
  root.querySelector("#btn-save-as")?.addEventListener("click", handleSaveAs);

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

  if (mod && e.key === "s") {
    e.preventDefault();
    if (e.shiftKey) {
      handleSaveAs();
    } else {
      handleSave();
    }
  }
}

export function getEditorView(): EditorView | null {
  return editorView;
}
