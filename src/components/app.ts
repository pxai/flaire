import { refreshEditorPhrases } from "../i18n/phrases";
import { t, tn, onLocaleChange, formatNumber } from "../i18n";
import { createEditor, type EditorConfig } from "../editor/editor";
import { setEditorContent, getEditorContent, undoChange, redoChange, cutSelection, copySelection, pasteClipboard, openFind, getLineColumn, toggleLineNumbers, setLineNumbers, setReadOnly } from "../editor/editor-commands";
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
  closeTab,
  Tab,
  onChange as onTabsChange,
} from "../state/tabs";
import { getBookRoot, updateBookRoot, onBookChange } from "../state/book";
import { openTasks } from "./tasks-board";
import { readProjectInfo } from "../utils/book-project";
import { renderTabBar, refresh as refreshTabBar, closeTabNow } from "./tab-bar";
import { renderSidebar, onEntryMoved, onEntryDeleted, notifyMoved, reloadProjectInfo, chapterTextChanged, recountChapters } from "./sidebar";
import { openConvertModal, isPlainFolder } from "./convert-modal";
import { listDirectory } from "../utils/directory-commands";
import { isSidebarOpen, toggleSidebar, navigateTo, loadLastFolder, getCurrentDir, refreshCurrentDir, getLeftPane, setLeftPane, onChange as onSidebarChange, setActiveFile, revealPath, isInTree, type LeftPane } from "../state/sidebar";
import { renderChangesPanel, refreshChanges, setChangesVisible } from "./changes-panel";
import { recordChange, commitProject, recordOnClose, findHistoryRoot, forgetProjectRoots } from "../history/service";
import { exists, mkdir, writeTextFile } from "@tauri-apps/plugin-fs";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openNewProjectModal } from "./new-project-modal";
import { isAiSidebarOpen, toggleAiSidebar, setAiSidebarOpen, getRightPane, setRightPane, onChange as onAiSidebarChange, type RightPane } from "../state/ai-sidebar";
import { languageTool, type LanguageToolContext } from "../languagetool/extension";
import { setLtState } from "../languagetool/store";
import { resolveLtEndpoint } from "../languagetool/client";
import { renderLtPanel } from "./lt-panel";
import { addRecentFile } from "../state/recent-files";
import { renderMenuBar, refreshMenuBar, setActiveFormats } from "./menu-bar";
import { openAppearanceModal } from "./appearance-modal";
import { openThemesModal } from "./themes-modal";
import { openExportModal } from "./export-modal";
import { collectBook } from "../export/book";
import { textStats } from "../utils/text-stats";
import { openStatsModal } from "./stats-modal";
import { applyFormat, activeFormats, isFormat } from "../editor/markdown-format";
import { setLivePreview } from "../editor/live-preview";
import { installFullScreen, toggleFullScreen, onFullScreenChange } from "./full-screen";
import { renderAiSidebar, refreshAiReview, selectAiIssue } from "./ai-sidebar";
import { setAiMarks, setActiveAiMark, getAiMarkRange, type AiMark } from "../ai/extension";
import { openSettingsModal } from "./settings-modal";
import { openForest } from "./forest-page";
import { activityTracker } from "../productivity/activity";
import { recordActivity, hasActivity, takeDailyGreeting } from "../productivity/stats";
import { startPomodoro, stopPomodoro, getPomodoro, formatRemaining, onPomodoroTick, onPomodoroFinished, chime, TOMATO_ICON } from "../productivity/pomodoro";
import { openSounds, SOUNDS_ICON } from "./sounds-panel";
import { getMixer } from "../sounds/mixer";
import { listen } from "@tauri-apps/api/event";
import { AI_PROMPTS } from "../data/ai-prompts";
import {
  setTheme,
  toggleDarkTheme,
  changeFontSize,
  setFontSize,
  setFontFamily,
  setEditorBackground,
  setPageWidth,
  getSettings,
  getResolvedEditorBackground,
} from "../state/settings";
import { FONT_FAMILIES, BACKGROUNDS } from "../themes/presets";
import { setSpellcheck, setLanguageTool, setForestOnStart, setFormatBar, setAdvancedFormat, setMarkdownSource } from "../state/settings";
import { spellcheckCompartment, spellcheck, recheckSpelling, type SpellcheckContext } from "../spellcheck/extension";
import { isProjectDictionary, reloadDictionaries } from "../spellcheck/dictionaries";
import { openLintPanel } from "@codemirror/lint";

let editorView: EditorView | null = null;
let wordCountEl: HTMLElement | null = null;
let appRoot: HTMLElement | null = null;
let menuBarEl: HTMLElement | null = null;

function updateWordCount(text: string): void {
  if (!wordCountEl) return;
  const stats = textStats(text);
  let status = [
    t("status.characters", { count: formatNumber(stats.characters) }),
    t("status.words", { count: formatNumber(stats.words) }),
    t("status.paragraphs", { count: formatNumber(stats.paragraphs) }),
  ].join(" · ");
  if (editorView) {
    const { line, column } = getLineColumn(editorView);
    status += ` — ${t("status.position", { line, column })}`;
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

/** The tab whose text is in the editor */
let loadedTabId: string | null = null;

function loadTabIntoEditor(tab: Tab): void {
  if (!editorView) return;
  loadedTabId = tab.id;
  setEditorContent(editorView, tab.editorContent);
  setReadOnly(editorView, tab.readOnly);
  updateWordCount(tab.editorContent);
  setActiveFile(tab.filePath);
  // Replacing the text drops the previous tab's AI underlines; show this tab's review instead
  refreshAiReview(getTabs().map(t => t.id));
}

export interface AppOptions {
  /** A file to open at start, in place of the welcome text (the online demo's first chapter). */
  initialFile?: string;
}

export function createApp(root: HTMLElement, options: AppOptions = {}): void {
  appRoot = root;
  root.innerHTML = `
    <div class="menu-bar" id="menu-bar"></div>
    <div class="main-layout">
      <div class="sidebar collapsed" id="sidebar">
        <div class="left-tabs" id="left-tabs"></div>
        <div class="left-pane" id="explorer-pane"></div>
        <div class="left-pane" id="changes-pane" hidden></div>
      </div>
      <div class="main-content">
        <div class="tab-bar" id="tab-bar"></div>
        <div class="editor-container" id="editor-container"></div>
      </div>
      <div class="ai-sidebar collapsed" id="ai-sidebar">
        <div class="right-tabs" id="right-tabs"></div>
        <div class="right-pane" id="ai-panel"></div>
        <div class="right-pane" id="lt-panel"></div>
      </div>
    </div>
    <div class="status-bar">
      <button class="sounds-status" id="sounds-status" title="${t("status.soundsPlaying")}" aria-label="${t("status.soundsPlaying")}" hidden>${SOUNDS_ICON}</button>
      <button class="pomodoro-timer" id="pomodoro-timer" title="${t("status.pomodoroStop")}" aria-label="${t("status.pomodoroStop")}" hidden></button>
      <span class="word-count" id="word-count">${t("status.words", { count: 0 })}</span>
    </div>
  `;

  const menuEl = root.querySelector("#menu-bar") as HTMLElement;
  menuBarEl = menuEl;
  const tabBarEl = root.querySelector("#tab-bar") as HTMLElement;
  const editorContainer = root.querySelector("#editor-container") as HTMLElement;
  wordCountEl = root.querySelector("#word-count") as HTMLElement;
  const explorerEl = root.querySelector("#explorer-pane") as HTMLElement;
  const changesEl = root.querySelector("#changes-pane") as HTMLElement;
  const aiSidebarEl = root.querySelector("#ai-panel") as HTMLElement;
  const ltPanelEl = root.querySelector("#lt-panel") as HTMLElement;

  const config: EditorConfig = {
    parent: editorContainer,
    initialContent: "",
    checker: checkingExtension(),
    extensions: [
      activityTracker(added => recordActivity(added)),
      // Press the format bar's buttons for the formats at the cursor
      EditorView.updateListener.of(update => {
        if ((update.selectionSet || update.docChanged) && menuBarEl) setActiveFormats(menuBarEl, activeFormats(update.state));
      }),
    ],
    onAiIssueClick: id => {
      showAiSidebar();
      selectAiIssue(id);
    },
    onChange: () => {
      clearStatus();
      syncTabContent();
      if (editorView) {
        const text = getEditorContent(editorView);
        updateWordCount(text);
        const path = getActiveTab()?.filePath;
        if (path) chapterTextChanged(path, text);
      }
      refreshTabBar();
    },
  };

  editorView = createEditor(config);

  if (!hasAnyTab()) {
    createTab(null, t("welcome.text"));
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
        onFileSaved(getTabs().find(t => t.id === id)?.filePath ?? null);
          showStatus(t("status.saved"));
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
        onFileSaved(getTabs().find(t => t.id === id)?.filePath ?? null);
        showStatus(t("status.saved"));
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
    (id: string) => {
      // Keep the current tab's text, then show the chosen tab's
      syncTabContent();
      switchTab(id);
      const tab = getActiveTab();
      if (tab) loadTabIntoEditor(tab);
      clearStatus();
    },
    () => {
      const tab = getActiveTab();
      if (tab && tab.id !== loadedTabId) loadTabIntoEditor(tab);
      else refreshAiReview(getTabs().map(t => t.id));
      recountChapters(); // a closed tab's unsaved words no longer count
    },
  );

  renderSidebar(explorerEl, (path: string) => { void openFileInTab(path); }, () => { void openStatsModal(); });
  // Open tabs follow their files when they are renamed or moved in the explorer
  onEntryMoved((from, to) => {
    for (const tab of getTabs()) {
      const p = tab.filePath;
      if (p && (p === from || p.startsWith(from + "/"))) setTabFilePath(tab.id, to + p.slice(from.length));
    }
    refreshTabBar();
    setActiveFile(getActiveTab()?.filePath ?? null);
  });
  // …and close when they are deleted there
  onEntryDeleted((path) => {
    for (const tab of getTabs()) {
      const p = tab.filePath;
      if (p && (p === path || p.startsWith(path + "/"))) closeTabNow(tab.id);
    }
    setActiveFile(getActiveTab()?.filePath ?? null);
  });

  renderChangesPanel(changesEl, {
    getFolder: () => getCurrentDir() ?? parentDir(getActiveTab()?.filePath ?? null),
    applyText: applyTextToFile,
    recoverFile,
    openSettings: handleSettings,
    notify: (message, isError) => showStatus(message, isError),
  });
  renderLeftTabs();
  onSidebarChange(() => {
    renderLeftTabs();
    void refreshChanges();
    void refreshBookRoot();
  });
  onTabsChange(() => void refreshBookRoot());
  onBookChange(() => { if (menuBarEl) refreshMenuBar(menuBarEl); });
  void refreshBookRoot();

  // Record the book's state when Flaire closes
  if (isTauri()) {
    void getCurrentWindow().onCloseRequested(async () => {
      await recordOnClose([getCurrentDir(), ...getTabs().map(t => t.filePath)]);
    });
  }

  renderRightTabs();
  onAiSidebarChange(renderRightTabs);
  if (getSettings().ltEnabled) setLtState({ status: "idle", service: resolveLtEndpoint(ltContext().config).label });
  renderLtPanel(ltPanelEl, {
    getText: () => (editorView ? getEditorContent(editorView) : ""),
    reveal: (from, to) => {
      if (!editorView) return;
      editorView.dispatch({ selection: { anchor: from, head: to }, effects: EditorView.scrollIntoView(from, { y: "center" }) });
      editorView.focus();
    },
    replace: (from, to, insert) => {
      editorView?.dispatch({ changes: { from, to, insert } });
      editorView?.focus();
    },
    turnOn: () => setLanguageToolEnabled(true),
    openSettings: handleSettings,
    recheck: () => { if (editorView) recheckSpelling(editorView); },
  });

  renderAiSidebar(aiSidebarEl, {
    getDocument: () => {
      const tab = getActiveTab();
      if (!tab || !editorView) return null;
      return { tabId: tab.id, content: getEditorContent(editorView), filePath: tab.filePath, title: tab.title };
    },
    showMarks: (marks: AiMark[]) => editorView?.dispatch({ effects: setAiMarks.of(marks) }),
    setActiveMark: id => editorView?.dispatch({ effects: setActiveAiMark.of(id) }),
    revealMark: id => {
      if (!editorView) return false;
      const range = getAiMarkRange(editorView.state, id);
      if (!range) return false;
      editorView.dispatch({
        selection: { anchor: range.from, head: range.to },
        effects: EditorView.scrollIntoView(range.from, { y: "center" }),
      });
      editorView.focus();
      return true;
    },
    openSettings: handleSettings,
  });

  // HTML menu bar with File dropdown
  renderMenuBar(menuEl, (action, payload) => {
    switch (action) {
      case "new": handleNew(); break;
      case "start-pomodoro": handleStartPomodoro(); break;
      case "stop-pomodoro": stopPomodoro(); break;
      case "open-stats": void openStatsModal(); break;
      case "open-forest": showForest(); break;
      case "open-tasks": void showTasks(); break;
      case "pomodoro-settings": handleSettings(); break;
      case "open-sounds": openSounds(); break;
      case "pause-sounds": getMixer().pause(); break;
      case "open": handleOpen(); break;
      case "open-folder": handleOpenFolder(); break;
      case "new-project": handleNewProject(); break;
      case "save": handleSave(); break;
      case "save-as": handleSaveAs(); break;
      case "export": void handleExport(); break;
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
        handleSettings();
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
        syncAiSidebarVisibility();
        break;
      case "toggle-full-screen":
        void toggleFullScreen();
        break;
      case "toggle-statusbar":
        if (appRoot) {
          const statusBar = appRoot.querySelector(".status-bar") as HTMLElement;
          if (statusBar) statusBar.classList.toggle("hidden");
        }
        break;
      case "toggle-spellcheck":
        setSpellcheckEnabled(!getSettings().spellcheck);
        break;
      case "toggle-languagetool":
        setLanguageToolEnabled(!getSettings().ltEnabled);
        break;
      case "open-changes":
        showSidebar();
        setLeftPane("changes");
        break;
      case "open-languagetool":
        showAiSidebar();
        setRightPane("lt");
        break;
      case "open-problems":
        if (editorView) {
          if (!getSettings().spellcheck) setSpellcheckEnabled(true);
          openLintPanel(editorView);
        }
        break;
      case "format":
        if (editorView && isFormat(payload)) applyFormat(editorView, payload);
        break;
      case "toggle-format-bar":
        setFormatBar(!getSettings().formatBar);
        if (menuBarEl) refreshMenuBar(menuBarEl);
        break;
      case "toggle-advanced-format":
        setAdvancedFormat(!getSettings().advancedFormat);
        if (getSettings().advancedFormat) setFormatBar(true); // the advanced buttons live on the bar
        if (menuBarEl) refreshMenuBar(menuBarEl);
        break;
      case "toggle-markdown-source":
        setMarkdownSource(!getSettings().markdownSource);
        if (editorView) {
          setLivePreview(editorView, !getSettings().markdownSource);
          editorView.focus();
        }
        if (menuBarEl) refreshMenuBar(menuBarEl);
        break;
      case "open-themes":
        openThemesModal(() => { if (menuBarEl) refreshMenuBar(menuBarEl); });
        break;
      case "open-appearance":
        openAppearanceModal(() => { if (menuBarEl) refreshMenuBar(menuBarEl); });
        break;
      case "toggle-line-numbers":
        if (editorView) toggleLineNumbers(editorView);
        if (menuBarEl) refreshMenuBar(menuBarEl);
        break;
      default:
        handleAppearanceAction(action, payload);
    }
  });

  document.addEventListener("keydown", handleKeyboard);

  installFullScreen();
  onFullScreenChange(() => {
    if (menuBarEl) refreshMenuBar(menuBarEl);
    editorView?.focus();
  });

  setupPomodoro(root);
  setupSounds(root);

  // A new interface language: re-render the parts that don't follow it on their own
  onLocaleChange(() => {
    if (menuBarEl) refreshMenuBar(menuBarEl);
    refreshTabBar();
    renderLeftTabs();
    renderRightTabs();
    if (editorView) updateWordCount(getEditorContent(editorView));
    const timer = root.querySelector("#pomodoro-timer") as HTMLElement;
    timer.title = t("status.pomodoroStop");
    timer.setAttribute("aria-label", t("status.pomodoroStop"));
    const sounds = root.querySelector("#sounds-status") as HTMLElement;
    sounds.title = t("status.soundsPlaying");
    sounds.setAttribute("aria-label", t("status.soundsPlaying"));
    if (editorView) {
      refreshEditorPhrases(editorView);
      recheckSpelling(editorView); // the messages are translated too
    }
  });
  // The forest greets you on the first start of the day, once there is something in it
  const firstStartToday = takeDailyGreeting();
  if (firstStartToday && getSettings().forestOnStart && hasActivity()) showForest();

  if (options.initialFile) {
    const welcome = getActiveTab();
    void openFileInTab(options.initialFile).then(opened => {
      if (opened && welcome && !isTabDirty(welcome.id) && getActiveTab()?.id !== welcome.id) {
        closeTab(welcome.id);
        refreshTabBar();
      }
    });
  }

  // Auto-load last opened folder on startup
  loadLastFolder().then(async loaded => {
    if (options.initialFile) await revealPath(options.initialFile);
    if (loaded && appRoot) {
      toggleSidebar();
      const sidebarEl = appRoot.querySelector("#sidebar") as HTMLElement;
      if (sidebarEl) sidebarEl.classList.remove("collapsed");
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
          void showFileInTree(result.path);
        }
      });
    } else {
      // Open as folder
      void openFolder(path);
    }
  });
}

const OPENABLE_EXTENSIONS = ["txt", "md"];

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

  await showFileInTree(result.path);
}

/** Show a file in the explorer: open its folders, or show its book (or folder) first. */
async function showFileInTree(path: string): Promise<void> {
  if (!isInTree(path)) await navigateTo((await findHistoryRoot(path)) ?? parentDir(path) ?? "/");
  await revealPath(path);
  showSidebar();
}

async function handleOpenFolder(): Promise<void> {
  const path = await openFolderDialog();
  if (!path) return;
  await openFolder(path);
}

/** Show a folder in the explorer. A folder that isn't (in) a book gets the offer to become one. */
async function openFolder(path: string): Promise<void> {
  const dir = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (!isPlainFolder(dir) && (await findHistoryRoot(dir)) === null) {
    const listing = await listDirectory(dir);
    if (listing.ok) {
      const choice = await openConvertModal(dir, listing.entries);
      if (choice.kind === "converted") {
        forgetProjectRoots();
        for (const { from, to } of choice.moved) notifyMoved(from, to);
        showStatus(t("status.bookConverted", { folder: dir.split("/").pop() || dir }));
        void commitProject(dir, "Started the book");
      }
    }
  }
  await navigateTo(dir);
  reloadProjectInfo();
  showSidebar();
}

function showSidebar(): void {
  if (!isSidebarOpen() && appRoot) {
    toggleSidebar();
    const sidebarEl = appRoot.querySelector("#sidebar") as HTMLElement;
    if (sidebarEl) sidebarEl.classList.remove("collapsed");
  }
}

function handleNewProject(): void {
  openNewProjectModal({
    defaultLocation: getCurrentDir(),
    onCreated: async ({ projectDir, firstFile }) => {
      await navigateTo(projectDir);
      await revealPath(firstFile);
      showSidebar();
      const result = await loadFile(firstFile);
      if (result.ok && editorView) {
        syncTabContent();
        const id = createTab(result.path, result.content);
        setTabFilePath(id, result.path);
        loadTabIntoEditor(getActiveTab()!);
        refreshTabBar();
        addRecentFile(result.path);
        if (menuBarEl) refreshMenuBar(menuBarEl);
      }
      showStatus(t("status.projectCreated", { path: projectDir }));
      void commitProject(projectDir, "Started the book");
    },
  });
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
  onFileSaved(getActiveTab()?.filePath ?? null);
  refreshTabBar();
  showStatus(t("status.saved"));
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
  onFileSaved(getActiveTab()?.filePath ?? null);
  refreshTabBar();
  showStatus(t("status.saved"));
}

/** After any save: reload a hand-edited project dictionary, and record the book's history. */
function onFileSaved(path: string | null): void {
  if (isProjectDictionary(path)) reloadDictionaries();
  if (path) void recordChange(path, "Saved");
}

function parentDir(path: string | null): string | null {
  return path ? path.replace(/[\\/][^\\/]*$/, "") || "/" : null;
}

/** Show a file in the editor: switch to its tab, or open it in a new one. */
async function openFileInTab(path: string): Promise<boolean> {
  if (!editorView) return false;
  const existing = getTabs().find(t => t.filePath === path);
  if (existing) {
    if (existing.id !== getActiveTab()?.id) {
      syncTabContent();
      switchTab(existing.id);
      loadTabIntoEditor(existing);
      refreshTabBar();
    }
    return true;
  }
  const result = await loadFile(path);
  if (!result.ok) {
    showStatus(result.error, true);
    return false;
  }
  syncTabContent();
  const newId = createTab(result.path, result.content);
  setTabFilePath(newId, result.path);
  loadTabIntoEditor(getActiveTab()!);
  refreshTabBar();
  clearStatus();
  addRecentFile(result.path);
  return true;
}

/** Open a file and replace its text in one undoable edit, leaving it unsaved. */
async function applyTextToFile(path: string, transform: (current: string) => string | null): Promise<boolean> {
  if (!(await openFileInTab(path)) || !editorView) return false;
  const current = getEditorContent(editorView);
  const next = transform(current);
  if (next === null) return false;
  if (next !== current) {
    editorView.dispatch({ changes: { from: 0, to: editorView.state.doc.length, insert: next } });
  }
  editorView.focus();
  return true;
}

/** Write a deleted file back, under a new name if its old one is taken, then open it. */
async function recoverFile(path: string, text: string): Promise<string | null> {
  let target = path;
  if (await exists(target).catch(() => false)) {
    target = path.replace(/(\.[^./\\]+)?$/, ext => ` (recovered)${ext}`);
  }
  try {
    const dir = parentDir(target);
    if (dir && !(await exists(dir).catch(() => false))) await mkdir(dir, { recursive: true });
    await writeTextFile(target, text);
  } catch (e) {
    showStatus(t("status.recoverError", { file: target, error: String(e) }), true);
    return null;
  }
  await recordChange(target, "Recovered");
  await refreshCurrentDir();
  if (/\.(md|txt)$/i.test(target)) await openFileInTab(target);
  return target;
}

function renderLeftTabs(): void {
  const el = appRoot?.querySelector("#left-tabs") as HTMLElement | null;
  if (!el || !appRoot) return;
  const pane = getLeftPane();
  el.innerHTML = `
    <button class="left-tab${pane === "explorer" ? " active" : ""}" data-pane="explorer">${t("explorer.title")}</button>
    <button class="left-tab${pane === "changes" ? " active" : ""}" data-pane="changes">${t("history.changes")}</button>`;
  el.querySelectorAll<HTMLButtonElement>(".left-tab").forEach(b =>
    b.addEventListener("click", () => setLeftPane(b.dataset.pane as LeftPane)));
  (appRoot.querySelector("#explorer-pane") as HTMLElement).hidden = pane !== "explorer";
  (appRoot.querySelector("#changes-pane") as HTMLElement).hidden = pane !== "changes";
  setChangesVisible(pane === "changes" && isSidebarOpen());
}

/** What the spell checker needs to know about the document in the editor. */
function spellcheckContext(): SpellcheckContext {
  const tab = getActiveTab();
  return { filePath: tab?.filePath ?? null, readOnly: !!tab?.readOnly, language: getSettings().spellLanguage };
}

function ltContext(): LanguageToolContext {
  const tab = getActiveTab();
  const s = getSettings();
  return {
    filePath: tab?.filePath ?? null,
    readOnly: !!tab?.readOnly,
    config: { url: s.ltUrl, username: s.ltUsername, apiKey: s.ltApiKey, language: s.ltLanguage, preferredVariant: s.spellLanguage },
  };
}

/** LanguageTool when it is on, else the built-in checker when that is on. Both share one slot. */
function checkingExtension() {
  const s = getSettings();
  if (s.ltEnabled) return languageTool(ltContext);
  return s.spellcheck ? spellcheck(spellcheckContext) : [];
}

function reconfigureChecking(): void {
  editorView?.dispatch({ effects: spellcheckCompartment.reconfigure(checkingExtension()) });
}

export function setSpellcheckEnabled(enabled: boolean): void {
  setSpellcheck(enabled);
  reconfigureChecking();
  if (menuBarEl) refreshMenuBar(menuBarEl);
}

export function setLanguageToolEnabled(enabled: boolean): void {
  setLanguageTool(enabled);
  setLtState(enabled
    ? { status: "idle", service: resolveLtEndpoint(ltContext().config).label, issues: [], error: null }
    : { status: "off", issues: [], error: null });
  reconfigureChecking();
  if (enabled) {
    showAiSidebar();
    setRightPane("lt");
  }
  if (menuBarEl) refreshMenuBar(menuBarEl);
}

function renderRightTabs(): void {
  const el = appRoot?.querySelector("#right-tabs") as HTMLElement | null;
  if (!el || !appRoot) return;
  const pane = getRightPane();
  el.innerHTML = `
    <button class="right-tab${pane === "ai" ? " active" : ""}" data-pane="ai">${t("ai.title")}</button>
    <button class="right-tab${pane === "lt" ? " active" : ""}" data-pane="lt">LanguageTool</button>`;
  el.querySelectorAll<HTMLButtonElement>(".right-tab").forEach(b =>
    b.addEventListener("click", () => setRightPane(b.dataset.pane as RightPane)));
  (appRoot.querySelector("#ai-panel") as HTMLElement).hidden = pane !== "ai";
  (appRoot.querySelector("#lt-panel") as HTMLElement).hidden = pane !== "lt";
}

/** View-menu appearance actions: theme, font and background. Returns true if handled. */
export function handleAppearanceAction(action: string, payload?: string): boolean {
  switch (action) {
    case "toggle-dark-theme": toggleDarkTheme(); break;
    case "set-theme": if (payload) setTheme(payload); break;
    case "font-increase": changeFontSize(2); break;
    case "font-decrease": changeFontSize(-2); break;
    case "font-reset": setFontSize(null); break;
    case "set-font-family":
      setFontFamily(FONT_FAMILIES.find(f => f.id === payload)?.value ?? null);
      break;
    case "set-background":
      setEditorBackground(BACKGROUNDS.find(b => b.id === payload)?.value ?? null);
      break;
    case "set-page-width": setPageWidth(Number(payload)); break;
    case "pick-background": pickCustomBackground(); return true;
    default: return false;
  }
  if (menuBarEl) refreshMenuBar(menuBarEl);
  return true;
}

function pickCustomBackground(): void {
  const input = document.createElement("input");
  input.type = "color";
  input.id = "custom-background-picker";
  const current = getResolvedEditorBackground();
  if (/^#[0-9a-f]{6}$/i.test(current)) input.value = current;
  input.style.position = "fixed";
  input.style.opacity = "0";
  input.style.pointerEvents = "none";
  input.addEventListener("input", () => setEditorBackground(input.value));
  input.addEventListener("change", () => {
    setEditorBackground(input.value);
    if (menuBarEl) refreshMenuBar(menuBarEl);
    input.remove();
  });
  document.body.appendChild(input);
  input.click();
}

function handleKeyboard(e: KeyboardEvent): void {
  const mod = e.metaKey || e.ctrlKey;

  if (!mod) return;

  if (e.key === "\\") {
    e.preventDefault();
    toggleSidebar();
    appRoot?.querySelector("#sidebar")?.classList.toggle("collapsed", !isSidebarOpen());
    if (menuBarEl) refreshMenuBar(menuBarEl);
  } else if (e.key === "=" || e.key === "+") {
    e.preventDefault();
    handleAppearanceAction("font-increase");
  } else if (e.key === "-") {
    e.preventDefault();
    handleAppearanceAction("font-decrease");
  } else if (e.key === "0") {
    e.preventDefault();
    handleAppearanceAction("font-reset");
  } else if (e.key === "s") {
    e.preventDefault();
    if (e.shiftKey) handleSaveAs();
    else handleSave();
  } else if ((e.key === "e" || e.key === "E") && e.shiftKey) {
    e.preventDefault();
    void handleExport();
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

/** File → Export…: the book's chapters (with unsaved changes) in a format to share or print. */
async function handleExport(): Promise<void> {
  syncTabContent();
  const source = await collectBook();
  openExportModal(source, ({ path, missing }) => {
    const name = path.split(/[\\/]/).pop() || path;
    showStatus(missing ? tn("status.exportedMissing", missing, { name }) : t("status.exported", { name }));
  });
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

function handleStartPomodoro(): void {
  startPomodoro(getSettings().pomodoroMinutes);
  showStatus(t("status.pomodoroStarted", { minutes: getSettings().pomodoroMinutes }));
  editorView?.focus();
}

function setupPomodoro(root: HTMLElement): void {
  const timerEl = root.querySelector("#pomodoro-timer") as HTMLButtonElement;
  let wasRunning = false;
  timerEl.addEventListener("click", () => stopPomodoro());
  onPomodoroTick(p => {
    timerEl.hidden = !p.running;
    timerEl.innerHTML = p.running ? `${TOMATO_ICON}<span class="pomodoro-time">${formatRemaining(p.remaining)}</span>` : "";
    const left = menuBarEl?.querySelector('[data-action="stop-pomodoro"] .menu-shortcut');
    if (left && p.running) left.textContent = t("tools.left", { time: formatRemaining(p.remaining) });
    if (p.running !== wasRunning && menuBarEl) refreshMenuBar(menuBarEl);
    wasRunning = p.running;
  });
  onPomodoroFinished(minutes => {
    chime();
    showStatus(t("status.pomodoroDone", { minutes }));
  });
  const p = getPomodoro();
  timerEl.hidden = !p.running;
}

/** While background sounds play: a speaker in the status bar that opens the mixer */
function setupSounds(root: HTMLElement): void {
  const button = root.querySelector("#sounds-status") as HTMLButtonElement;
  button.addEventListener("click", () => openSounds());
  getMixer().onPlayingChange(playing => {
    button.hidden = !playing;
    if (menuBarEl) refreshMenuBar(menuBarEl);
  });
}

/** The book in the explorer, or the one the file being edited belongs to. */
function refreshBookRoot(): Promise<string | null> {
  const file = getActiveTab()?.filePath;
  return updateBookRoot(getCurrentDir() ?? (file ? file.replace(/[\\/][^\\/]*$/, "") : null));
}

/** Tools → Tasks…: the book's task board. */
async function showTasks(): Promise<void> {
  const root = getBookRoot() ?? (await refreshBookRoot());
  if (!root) {
    showStatus(t("tasks.needsBook"), true);
    return;
  }
  const info = await readProjectInfo(root);
  try {
    await openTasks({ root, bookTitle: info?.title ?? (root.split(/[\\/]/).pop() || root), onClose: () => editorView?.focus() });
  } catch (e) {
    showStatus(t("tasks.openError", { error: e instanceof Error ? e.message : String(e) }), true);
  }
}

function showForest(): void {
  const settings = getSettings();
  openForest({
    showOnStart: settings.forestOnStart,
    pomodoroMinutes: settings.pomodoroMinutes,
    onShowOnStartChange: setForestOnStart,
    onStartPomodoro: handleStartPomodoro,
    onClose: () => editorView?.focus(),
  });
}

function handleSettings(): void {
  openSettingsModal(() => {
    if (editorView) setLineNumbers(editorView, getSettings().showLineNumbers);
    // LanguageTool or built-in settings may have changed
    setLanguageToolEnabled(getSettings().ltEnabled);
    if (editorView) recheckSpelling(editorView);
    if (menuBarEl) refreshMenuBar(menuBarEl);
    refreshAiReview(getTabs().map(t => t.id)); // provider/model line
  });
}

function syncAiSidebarVisibility(): void {
  const aEl = appRoot?.querySelector("#ai-sidebar") as HTMLElement | null;
  if (aEl) aEl.classList.toggle("collapsed", !isAiSidebarOpen());
}

function showAiSidebar(): void {
  if (isAiSidebarOpen()) return;
  setAiSidebarOpen(true);
  syncAiSidebarVisibility();
}

function handleQuit(): void {
  const allTabs = getTabs();
  const dirtyTabs = allTabs.filter(t => isTabDirty(t.id));

  if (dirtyTabs.length > 0) {
    const names = dirtyTabs.map(t => t.title).join(", ");
    const ok = confirm(
      t("status.quitUnsaved", { names }),
    );
    if (!ok) return;
  }

  if (isTauri()) void getCurrentWindow().close(); // runs the close handler, which records history
  else window.close();
}

export function getEditorView(): EditorView | null {
  return editorView;
}
