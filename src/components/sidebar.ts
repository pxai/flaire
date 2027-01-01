import {
  getEntries,
  getCurrentDir,
  getChildren,
  isExpanded,
  toggleFolder,
  expandFolder,
  collapseFolder,
  getActiveFile,
  refreshCurrentDir,
  renameInTree,
  isInTree,
  onChange,
} from "../state/sidebar";
import { t, tn, formatNumber, onLocaleChange } from "../i18n";
import { createFile, createDirectory, renameEntry, deleteEntry, listDirectory, type DirEntry } from "../utils/directory-commands";
import { checkName, stemLength, parentOf, baseName, joinPath, isWithin } from "../utils/entry-names";
import { confirmDialog, showMessage, chooseFolder } from "./explorer-dialogs";
import { createTab, setTabFilePath, getTabs, isTabDirty } from "../state/tabs";
import { loadFile } from "../utils/file-commands";
import { addRecentFile } from "../state/recent-files";
import { refreshIcons } from "../utils/icons";
import { recordChange, findHistoryRoot, isHistoryEnabled, relativeTo } from "../history/service";
import { BOOK_SECTIONS, readProjectInfo, type ProjectInfo } from "../utils/book-project";
import { exists } from "@tauri-apps/plugin-fs";
import { loadChapterCounts, noteChapterText, wordsIn } from "../state/chapter-counts";

/**
 * The explorer: the opened folder as a tree. A book shows its title at the top and its
 * sections (Chapters, Characters…) first. Click a folder to open it in place, a file to edit
 * it; drag files and folders onto a folder to move them; double-click (or F2) to rename.
 * Right-click a row, or its ⋯ button, for New File, New Folder, Rename, Move to… and Delete.
 * Names are typed right in the tree; nothing uses the browser's prompt() or confirm(),
 * which the desktop app's web view doesn't show.
 */

const OPENABLE_EXTENSIONS = ["txt", "md"];
const DRAG_TYPE = "application/x-flaire-path";

function isOpenableFile(name: string): boolean {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return OPENABLE_EXTENSIONS.includes(ext);
}

const SECTION_ICONS: Record<string, string> = {
  chapters: "book-open",
  characters: "users",
  plot: "scroll-text",
  locations: "map-pin",
  archive: "archive",
};

function icon(name: string): string {
  return `<i data-lucide="${name}" class="lucide-icon sidebar-icon-svg"></i>`;
}

function entryIcon(entry: DirEntry, depth: number, open: boolean): string {
  if (entry.isDirectory) {
    const section = depth === 1 && project ? SECTION_ICONS[entry.name.toLowerCase()] : undefined;
    return icon(section ?? (open ? "folder-open" : "folder"));
  }
  // .md and .txt are both manuscripts (Markdown either way); anything else can't be opened
  return icon(isOpenableFile(entry.name) ? "file-text" : "file");
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Folders before files; in a book's top level, its sections first in their usual order. */
export function sortEntries(entries: DirEntry[], bookTop = false): DirEntry[] {
  const rank = (e: DirEntry) => {
    if (!e.isDirectory) return 1000;
    if (!bookTop) return 500;
    const i = BOOK_SECTIONS.findIndex(s => s.toLowerCase() === e.name.toLowerCase());
    return i === -1 ? 500 : i;
  };
  return [...entries].sort((a, b) => rank(a) - rank(b) || collator.compare(a.name, b.name));
}

/** Hidden files and folders (.flaire, .git, …) are not part of the manuscript. */
const visible = (entries: DirEntry[]) => entries.filter(e => !e.name.startsWith("."));

let project: ProjectInfo | null = null;
let projectFor: string | null = null;
/** The row clicked last: new files and folders go into it (or next to it) */
let selected: string | null = null;
let selectedIsDir = false;

/** A name being typed in the tree: a new file or folder in `dir`, or a rename of `path`. */
interface Editing {
  kind: "file" | "dir" | "rename";
  dir: string;
  path?: string;
  isDir?: boolean;
  value: string;
  error: string;
}
let editing: Editing | null = null;
let committing = false;
/** Set when the box is drawn anew, so the name part gets selected only the first time */
let editDrawn = false;

function nameInput(edit: Editing, label: string): string {
  return `<input class="sidebar-name-input" type="text" spellcheck="false" autocomplete="off"
            aria-label="${escapeAttr(label)}" aria-invalid="${!!edit.error}"
            ${edit.error ? 'aria-describedby="sidebar-name-error"' : ""}
            placeholder="${escapeAttr(edit.kind === "dir" ? t("explorer.folderNamePlaceholder") : edit.kind === "file" ? t("explorer.fileNamePlaceholder") : "")}">`;
}

function nameErrorRow(edit: Editing, depth: number): string {
  return edit.error
    ? `<div class="sidebar-name-error" id="sidebar-name-error" role="alert" style="--depth:${depth - 1}">${escapeHtml(edit.error)}</div>`
    : "";
}

/** The row where a new file or folder's name is typed. */
function newEntryRow(edit: Editing, depth: number): string {
  const label = edit.kind === "dir" ? t("explorer.newFolder") : t("explorer.newFile");
  return `
      <div class="sidebar-entry sidebar-new-entry" style="--depth:${depth - 1}" data-editing="true">
        <span class="sidebar-chevron"></span>
        <span class="sidebar-icon">${icon(edit.kind === "dir" ? "folder" : "file-text")}</span>
        ${nameInput(edit, label)}
      </div>${nameErrorRow(edit, depth)}`;
}

/** Words in a chapter, or in a folder of chapters, of a book. */
function wordCount(entry: DirEntry): string {
  const words = project && (entry.isDirectory || isOpenableFile(entry.name)) ? wordsIn(entry.path, entry.isDirectory) : null;
  if (words === null) return "";
  const label = escapeAttr(tn("explorer.words", words));
  return `<span class="sidebar-count" title="${label}" aria-label="${label}">${formatNumber(words)}</span>`;
}

function renderRows(entries: DirEntry[], depth: number, dir: string): string {
  const sorted = sortEntries(visible(entries), depth === 1 && !!project);
  let html = editing && editing.kind !== "rename" && editing.dir === dir ? newEntryRow(editing, depth) : "";
  for (const entry of sorted) {
    const open = entry.isDirectory && isExpanded(entry.path);
    const cls = entry.isDirectory ? "sidebar-dir" : (isOpenableFile(entry.name) ? "sidebar-file" : "sidebar-file-disabled");
    const renaming = editing?.kind === "rename" && editing.path === entry.path ? editing : null;
    html += `
      <div class="sidebar-entry ${cls}${renaming ? " renaming" : ""}" role="treeitem" tabindex="-1" draggable="${!renaming}"
           ${entry.isDirectory ? `aria-expanded="${open}"` : ""} aria-level="${depth}"
           style="--depth:${depth - 1}"
           data-path="${escapeAttr(entry.path)}"
           data-isdir="${entry.isDirectory}"
           data-name="${escapeAttr(entry.name)}">
        <span class="sidebar-chevron${open ? " open" : ""}">${entry.isDirectory ? icon("chevron-right") : ""}</span>
        <span class="sidebar-icon">${entryIcon(entry, depth, open)}</span>
        ${renaming
          ? nameInput(renaming, t("explorer.renameLabel", { name: entry.name }))
          : `<span class="sidebar-name">${escapeHtml(entry.name)}</span>${wordCount(entry)}
        <button class="sidebar-action sidebar-more" title="${t("explorer.actions")}" aria-label="${escapeAttr(t("explorer.actionsFor", { name: entry.name }))}" aria-haspopup="menu" tabindex="-1">${icon("ellipsis")}</button>
        <button class="sidebar-action sidebar-delete" title="${t("explorer.delete")}" aria-label="${escapeAttr(t("explorer.deleteNamed", { name: entry.name }))}" tabindex="-1">×</button>`}
      </div>${renaming ? nameErrorRow(renaming, depth) : ""}`;
    if (open) {
      const kids = getChildren(entry.path) ?? [];
      const typingHere = editing && editing.kind !== "rename" && editing.dir === entry.path;
      html += visible(kids).length || typingHere
        ? renderRows(kids, depth + 1, entry.path)
        : `<div class="sidebar-empty sidebar-empty-folder" style="--depth:${depth}">${t("explorer.empty")}</div>`;
    }
  }
  return html;
}

function renderTree(): string {
  const root = getCurrentDir();
  if (!root) return `<div class="sidebar-empty">${t("explorer.noFolder")}</div>`;
  const name = project?.title ?? (root === "/" ? "/" : root.split("/").pop() || root);
  const entries = getEntries();
  return `
    <div class="sidebar-root${project ? " is-book" : ""}" data-path="${escapeAttr(root)}" data-root="true" title="${escapeAttr(root)}">
      <span class="sidebar-icon">${icon(project ? "book-marked" : "folder-open")}</span>
      <span class="sidebar-path">${escapeHtml(name)}</span>
      ${project ? `<button class="sidebar-stats" title="${t("stats.open")}" aria-label="${t("stats.open")}">${icon("chart-column")}</button>` : ""}
    </div>
    <div class="sidebar-tree" role="tree" aria-label="${escapeAttr(name)}">
      ${visible(entries).length || (editing && editing.kind !== "rename" && editing.dir === root) ? renderRows(entries, 1, root) : `<div class="sidebar-empty">${t("explorer.empty")}</div>`}
    </div>`;
}

let onOpenFile: ((path: string) => void) | null = null;
let movedListeners: Array<(from: string, to: string) => void> = [];
let deletedListeners: Array<(path: string) => void> = [];

/** Called after a file or folder is deleted, so open tabs of it can close. */
export function onEntryDeleted(fn: (path: string) => void): () => void {
  deletedListeners.push(fn);
  return () => { deletedListeners = deletedListeners.filter(l => l !== fn); };
}

/** Called after a file or folder is renamed or moved, so open tabs can follow it. */
export function onEntryMoved(fn: (from: string, to: string) => void): () => void {
  movedListeners.push(fn);
  return () => { movedListeners = movedListeners.filter(l => l !== fn); };
}

export function notifyMoved(from: string, to: string): void {
  renameInTree(from, to);
  if (selected === from || selected?.startsWith(from + "/")) selected = to + selected.slice(from.length);
  for (const fn of movedListeners) fn(from, to);
}

export function renderSidebar(
  container: HTMLElement,
  openFileCb: (path: string) => void,
  showStatsCb: () => void = () => {},
): void {
  onOpenFile = openFileCb;

  function refresh(): void {
    const root = getCurrentDir();
    if (root !== projectFor) {
      // A new root: find out whether it is a book, then draw again
      projectFor = root;
      project = null;
      selected = null;
      editing = null;
      scheduleCounts();
      if (root) void readProjectInfo(root).then(info => {
        if (getCurrentDir() === root) { project = info; refresh(); scheduleCounts(); }
      });
    }
    const header = `
        <span class="sidebar-title">${t("explorer.title")}</span>
        <button class="sidebar-new-file" title="${t("explorer.newFile")}" aria-label="${t("explorer.newFile")}">${icon("file-plus")}</button>
        <button class="sidebar-new-dir" title="${t("explorer.newFolder")}" aria-label="${t("explorer.newFolder")}">${icon("folder-plus")}</button>`;
    const tree = renderTree();
    // Draw again only when the tree changed: a click that just selects or opens a file keeps
    // its row (so a double-click reaches the same element, and focus stays)
    if (header !== drawnHeader || tree !== drawnTree || !container.querySelector(".sidebar-entries")) {
      const scroll = container.querySelector(".sidebar-entries")?.scrollTop ?? 0;
      container.innerHTML = `<div class="sidebar-header">${header}</div><div class="sidebar-entries">${tree}</div>`;
      container.querySelector(".sidebar-entries")!.scrollTop = scroll;
      drawnHeader = header;
      drawnTree = tree;
      refreshIcons(); // the new HTML has placeholders again
      editDrawn = false;
    }
    markRows();
    showEditor();
  }

  /** Fill and focus the name box after a redraw; select the name (not its extension) once. */
  function showEditor(): void {
    const input = container.querySelector<HTMLInputElement>(".sidebar-name-input");
    if (!input || !editing) return;
    if (editDrawn) return;
    editDrawn = true;
    input.value = editing.value;
    input.focus();
    if (editing.kind === "rename" && !editing.error) input.setSelectionRange(0, stemLength(editing.value, !!editing.isDir));
    else input.setSelectionRange(input.value.length, input.value.length);
  }

  container.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;
    if (!editing || !input.classList.contains("sidebar-name-input")) return;
    editing.value = input.value;
    if (editing.error) {
      // The message no longer fits what's typed: hide it without redrawing the box
      editing.error = "";
      input.setAttribute("aria-invalid", "false");
      input.removeAttribute("aria-describedby");
      container.querySelector("#sidebar-name-error")?.remove();
      drawnTree = renderTree();
    }
  });
  container.addEventListener("focusout", (e) => {
    const input = e.target as HTMLInputElement;
    if (!input.classList?.contains("sidebar-name-input") || !editing) return;
    // Leaving the box keeps a good name and drops anything else, like other editors do.
    // Not when the whole window lost focus (another app): the box stays for when it's back
    setTimeout(() => {
      if (!document.hasFocus() || !input.isConnected || document.activeElement === input) return;
      void commitEdit(true);
    });
  });
  container.addEventListener("contextmenu", (e) => {
    const target = e.target as HTMLElement;
    if (target.closest(".sidebar-name-input")) return; // the usual text menu
    const row = target.closest<HTMLElement>(".sidebar-entry[data-path], .sidebar-root");
    const root = getCurrentDir();
    if (!root) return;
    e.preventDefault();
    if (row?.dataset.path && !row.dataset.root) {
      selected = row.dataset.path;
      selectedIsDir = row.dataset.isdir === "true";
      markRows();
      openEntryMenu({ path: row.dataset.path, isDir: selectedIsDir, isRoot: false }, e.clientX, e.clientY);
    } else {
      openEntryMenu({ path: root, isDir: true, isRoot: true }, e.clientX, e.clientY);
    }
  });

  /** Highlight the file in the active tab and the selected row. */
  function markRows(): void {
    const active = getActiveFile();
    container.querySelectorAll<HTMLElement>(".sidebar-entry[data-path], .sidebar-root").forEach(row => {
      const path = row.dataset.path;
      row.classList.toggle("active", !row.dataset.root && path === active);
      row.classList.toggle("selected", path === selected);
      if (!row.dataset.root && path === active) row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
    });
  }
  let drawnHeader = "";
  let drawnTree = "";
  refreshSidebar = refresh;

  // Listeners on the container survive the re-renders
  container.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    if (target.closest(".sidebar-name-input, .sidebar-name-error, .sidebar-new-entry")) return;
    if (target.closest(".sidebar-new-file")) return void startCreate("file");
    if (target.closest(".sidebar-new-dir")) return void startCreate("dir");
    if (target.closest(".sidebar-stats")) return showStatsCb();
    const row = target.closest<HTMLElement>(".sidebar-entry[data-path], .sidebar-root");
    if (!row) return;
    const { path, name } = row.dataset as { path: string; name: string };
    const isDir = row.dataset.isdir === "true";
    if (target.closest(".sidebar-delete")) {
      e.stopPropagation();
      return void deleteWithConfirm(path, isDir);
    }
    if (target.closest(".sidebar-more")) {
      e.stopPropagation();
      selected = path;
      selectedIsDir = isDir;
      markRows();
      const box = target.closest<HTMLElement>(".sidebar-more")!.getBoundingClientRect();
      return openEntryMenu({ path, isDir, isRoot: false }, box.left, box.bottom + 2);
    }
    if (row.classList.contains("renaming")) return;
    // Double-click renames. Counted on click, not dblclick: opening a folder redraws its row
    if (e.detail === 2 && !row.dataset.root && (isDir || isOpenableFile(name))) {
      if (isDir) void toggleFolder(path); // undo the first click's toggle
      return startRename(path, name, isDir);
    }
    if (e.detail > 2) return;
    selected = path;
    selectedIsDir = isDir;
    if (row.dataset.root || !isDir) refresh();
    if (isDir && !row.dataset.root) void toggleFolder(path);
    else if (!row.dataset.root && isOpenableFile(name)) void handleOpenEntry(path);
  });

  container.addEventListener("keydown", (e) => {
    const el = e.target as HTMLElement;
    if (el.classList.contains("sidebar-name-input")) {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); void commitEdit(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancelEdit(); }
      return;
    }
    const row = el.closest<HTMLElement>(".sidebar-entry[data-path]");
    if (!row) return;
    const isDir = row.dataset.isdir === "true";
    const path = row.dataset.path!;
    if (e.key === "F2") { e.preventDefault(); startRename(path, row.dataset.name!, isDir); }
    else if (e.key === "Delete" || (e.key === "Backspace" && (e.metaKey || e.ctrlKey))) {
      e.preventDefault();
      void deleteWithConfirm(path, isDir);
    } else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
      e.preventDefault();
      selected = path;
      selectedIsDir = isDir;
      markRows();
      const box = row.getBoundingClientRect();
      openEntryMenu({ path, isDir, isRoot: false }, box.left + 24, box.bottom);
    } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); row.click(); }
    else if (e.key === "ArrowRight" && isDir) { e.preventDefault(); void expandFolder(row.dataset.path!); }
    else if (e.key === "ArrowLeft" && isDir) { e.preventDefault(); collapseFolder(row.dataset.path!); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const rows = [...container.querySelectorAll<HTMLElement>(".sidebar-entry[data-path]")];
      rows[rows.indexOf(row) + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
    }
  });

  // Drag a file or folder onto a folder (or the top row) to move it there
  container.addEventListener("dragstart", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".sidebar-entry[data-path]");
    if (!row || !e.dataTransfer || row.classList.contains("renaming")) return;
    e.dataTransfer.setData(DRAG_TYPE, row.dataset.path!);
    e.dataTransfer.setData("text/plain", row.dataset.name!);
    e.dataTransfer.effectAllowed = "move";
    dragging = row.dataset.path!;
  });
  container.addEventListener("dragend", () => {
    dragging = null;
    container.querySelectorAll(".drop-target").forEach(el => el.classList.remove("drop-target"));
  });
  const dropFolder = (e: DragEvent): HTMLElement | null => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".sidebar-dir, .sidebar-root");
    return row && dragging && canMove(dragging, row.dataset.path!) ? row : null;
  };
  container.addEventListener("dragover", (e) => {
    const row = dropFolder(e);
    container.querySelectorAll(".drop-target").forEach(el => { if (el !== row) el.classList.remove("drop-target"); });
    if (!row) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    row.classList.add("drop-target");
  });
  container.addEventListener("drop", (e) => {
    const row = dropFolder(e);
    const from = e.dataTransfer?.getData(DRAG_TYPE) || dragging;
    dragging = null;
    if (!row || !from) return;
    e.preventDefault();
    void moveEntry(from, row.dataset.path!);
  });

  onChange(() => { refresh(); scheduleCounts(); });
  onLocaleChange(refresh);
  refresh();
}

let dragging: string | null = null;
let refreshSidebar: () => void = () => {};

/** The book's Chapters folder, the one whose words the explorer counts. */
function chaptersPath(): string | null {
  if (!project || getCurrentDir() !== projectFor) return null;
  return getEntries().find(e => e.isDirectory && e.name.toLowerCase() === "chapters")?.path ?? null;
}

let countTimer: ReturnType<typeof setTimeout> | undefined;
/** Count the chapters' words again, soon: files come and go, and tabs save. */
function scheduleCounts(): void {
  clearTimeout(countTimer);
  countTimer = setTimeout(() => {
    void loadChapterCounts(chaptersPath()).then(changed => { if (changed) refreshSidebar(); });
  }, 150);
}

let noteTimer: ReturnType<typeof setTimeout> | undefined;
/** The text of an open file changed: its count (and its folders') follow as you type. */
export function chapterTextChanged(path: string, text: string): void {
  if (!noteChapterText(path, text)) return;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => refreshSidebar(), 300);
}

/** Count again, e.g. after a save or a closed tab. */
export function recountChapters(): void {
  scheduleCounts();
}

/** Read the book's title again, e.g. after the folder became a book. */
export function reloadProjectInfo(): void {
  projectFor = null;
  refreshSidebar();
}


/** A move that changes something: not into itself, its own folder or a folder inside it. */
export function canMove(from: string, toDir: string): boolean {
  return from !== toDir && parentOf(from) !== toDir && !toDir.startsWith(from + "/");
}

/** Where new files and folders go: the selected folder, or the selected file's folder, or the top. */
function targetDir(): string | null {
  const root = getCurrentDir();
  if (!root) return null;
  if (!selected || selected === root || !selected.startsWith(root + "/")) return root;
  return selectedIsDir ? selected : parentOf(selected);
}

/** Move a file or folder into `toDir`, keeping open tabs and the history in step. */
export async function moveEntry(from: string, toDir: string): Promise<boolean> {
  if (!canMove(from, toDir)) return false;
  const name = baseName(from);
  const to = joinPath(toDir, name);
  if (await exists(to)) {
    void showMessage(t("explorer.exists", { name, folder: baseName(toDir) }));
    return false;
  }
  const result = await renameEntry(from, to);
  if (!result.ok) {
    void showMessage(result.error);
    return false;
  }
  notifyMoved(from, to);
  if (toDir !== getCurrentDir()) await expandFolder(toDir);
  await refreshCurrentDir();
  void findHistoryRoot(to).then(root => {
    if (!root) return;
    const folder = toDir.replace(/\/+$/, "") === root.replace(/\/+$/, "") ? baseName(root) : relativeTo(root, toDir);
    void recordChange(to, `Moved ${name} to ${folder}`, { describe: false });
  });
  return true;
}

async function handleOpenEntry(path: string): Promise<void> {
  if (onOpenFile) {
    onOpenFile(path);
    return;
  }
  const result = await loadFile(path);
  if (result.ok) {
    const id = createTab(result.path, result.content);
    setTabFilePath(id, result.path);
    addRecentFile(result.path);
  }
}

/** Names in a folder, hidden ones included: a new name must not clash with any of them. */
async function namesIn(dir: string): Promise<string[]> {
  // Read it again: the tree may not show something added on disk since
  const listed = await listDirectory(dir);
  if (listed.ok) return listed.entries.map(e => e.name);
  return (dir === getCurrentDir() ? getEntries() : getChildren(dir) ?? []).map(e => e.name);
}

function nameError(error: "empty" | "invalid" | "hidden" | "taken", name: string): string {
  return t(`explorer.name.${error}`, { name });
}

/** Start typing the name of a new file or folder, in the folder it will go into. */
async function startCreate(kind: "file" | "dir", dir = targetDir()): Promise<void> {
  if (!dir) return;
  if (dir !== getCurrentDir()) await expandFolder(dir);
  editing = { kind, dir, value: "", error: "" };
  refreshSidebar();
}

/** Start renaming a file or folder in place. */
function startRename(path: string, name: string, isDir: boolean): void {
  if (!isInTree(path) || path === getCurrentDir()) return;
  editing = { kind: "rename", dir: parentOf(path), path, isDir, value: name, error: "" };
  refreshSidebar();
}

function cancelEdit(): void {
  if (!editing) return;
  const path = editing.path;
  editing = null;
  refreshSidebar();
  if (path) focusRow(path);
}

/** Enter (or leaving the box): check the name, then create or rename. */
async function commitEdit(fromBlur = false): Promise<void> {
  const edit = editing;
  if (!edit || committing) return;
  const typed = edit.value;
  const isDir = edit.kind === "rename" ? !!edit.isDir : edit.kind === "dir";
  const current = edit.kind === "rename" ? baseName(edit.path!) : undefined;
  // Leaving an unchanged or empty box just closes it
  if (fromBlur && (!typed.trim() || typed.trim() === current)) return cancelEdit();
  if (typed.trim() === current) return cancelEdit();
  const check = checkName(typed, { siblings: await namesIn(edit.dir), isDir, current });
  if (editing !== edit) return;
  if (!check.ok) {
    if (fromBlur) return cancelEdit(); // clicked away from a name that can't be used
    edit.error = nameError(check.error, typed.trim());
    refreshSidebar();
    return;
  }
  committing = true;
  try {
    const path = joinPath(edit.dir, check.name);
    if (edit.kind === "rename") await renameTo(edit.path!, path);
    else await create(edit.kind, path);
  } finally {
    committing = false;
  }
}

async function create(kind: "file" | "dir", path: string): Promise<void> {
  const name = baseName(path);
  if (await exists(path)) {
    editing!.error = nameError("taken", name);
    return refreshSidebar();
  }
  const result = kind === "file" ? await createFile(path) : await createDirectory(path);
  editing = null;
  if (!result.ok) {
    refreshSidebar();
    return void showMessage(result.error);
  }
  selected = path;
  selectedIsDir = kind === "dir";
  await refreshCurrentDir();
  focusRow(path);
  if (kind === "file") {
    void recordChange(path, "Created");
    if (isOpenableFile(name)) void handleOpenEntry(path);
  }
}

async function renameTo(from: string, to: string): Promise<void> {
  const oldName = baseName(from);
  // A different case of the same name is the same entry on most disks: that's fine
  if (from.toLowerCase() !== to.toLowerCase() && await exists(to)) {
    editing!.error = nameError("taken", baseName(to));
    return refreshSidebar();
  }
  const result = await renameEntry(from, to);
  editing = null;
  if (!result.ok) {
    refreshSidebar();
    return void showMessage(result.error);
  }
  notifyMoved(from, to);
  await refreshCurrentDir();
  focusRow(to);
  void recordChange(to, `Renamed ${oldName} to`);
}

/** Ask, then delete a file or a folder with everything in it; open tabs of it close. */
export async function deleteWithConfirm(path: string, isDir: boolean): Promise<boolean> {
  const name = baseName(path);
  const recoverable = isHistoryEnabled() && (await findHistoryRoot(path)) !== null;
  const unsaved = getTabs().some(tab => tab.filePath && isWithin(tab.filePath, path) && isTabDirty(tab.id));
  const ok = await confirmDialog({
    title: t(isDir ? "explorer.deleteFolderTitle" : "explorer.deleteFileTitle"),
    message: (recoverable
      ? t("explorer.deleteRecoverable", { name })
      : t(isDir ? "explorer.deleteFolderForever" : "explorer.deleteForever", { name }))
      + (unsaved ? " " + t("explorer.deleteUnsaved") : ""),
    confirm: t("explorer.delete"),
    danger: true,
  });
  if (!ok) return false;

  const result = await deleteEntry(path);
  if (!result.ok) {
    void showMessage(result.error);
    return false;
  }
  if (selected && isWithin(selected, path)) selected = null;
  for (const fn of deletedListeners) fn(path);
  await refreshCurrentDir();
  void recordChange(path, "Deleted");
  return true;
}

/** Every folder of the tree, for "Move to…": the top first, then each folder under its parent. */
async function allFolders(root: string): Promise<{ path: string; depth: number }[]> {
  const out = [{ path: root, depth: 0 }];
  const walk = async (dir: string, depth: number) => {
    const listed = await listDirectory(dir);
    if (!listed.ok) return;
    for (const e of sortEntries(visible(listed.entries), depth === 1 && !!project)) {
      if (!e.isDirectory) continue;
      out.push({ path: e.path, depth });
      if (depth < 12) await walk(e.path, depth + 1);
    }
  };
  await walk(root, 1);
  return out;
}

/** "Move to…": pick a folder, then move the entry there. */
export async function moveWithPicker(path: string): Promise<boolean> {
  const root = getCurrentDir();
  if (!root || !isInTree(path) || path === root) return false;
  const folders = (await allFolders(root))
    .filter(f => !isWithin(f.path, path)) // not into itself
    .map(f => ({
      ...f,
      name: f.depth === 0 ? (project?.title ?? baseName(root)) : baseName(f.path),
      disabled: f.path === parentOf(path),
    }));
  const to = await chooseFolder(baseName(path), folders);
  if (!to) return false;
  const moved = await moveEntry(path, to);
  if (moved) focusRow(joinPath(to, baseName(path)));
  return moved;
}

/** Put the keyboard on a row once it's drawn. */
function focusRow(path: string): void {
  requestAnimationFrame(() => {
    const row = [...document.querySelectorAll<HTMLElement>(".sidebar-entry[data-path]")].find(r => r.dataset.path === path);
    row?.focus();
  });
}

// ── The actions menu (right-click, the ⋯ button, Shift+F10) ──

interface MenuTarget { path: string; isDir: boolean; isRoot: boolean }

function closeMenu(): void {
  document.querySelector(".explorer-menu")?.remove();
  document.removeEventListener("mousedown", onMenuOutside, true);
}

function onMenuOutside(e: MouseEvent): void {
  if (!(e.target as HTMLElement).closest(".explorer-menu")) closeMenu();
}

export function openEntryMenu(target: MenuTarget, x: number, y: number): void {
  closeMenu();
  const into = target.isDir ? target.path : parentOf(target.path);
  const items: Array<[string, string, string] | null> = [
    ["new-file", t("explorer.newFile"), ""],
    ["new-dir", t("explorer.newFolder"), ""],
  ];
  if (!target.isRoot) {
    items.push(null,
      ["rename", t("explorer.rename"), "F2"],
      ["move", t("explorer.moveTo"), ""],
      null,
      ["delete", t("explorer.delete"), isMac() ? "⌘⌫" : "Del"]);
  }
  const menu = document.createElement("div");
  menu.className = "explorer-menu";
  menu.setAttribute("role", "menu");
  menu.innerHTML = items.map(item => item
    ? `<button type="button" class="explorer-menu-item${item[0] === "delete" ? " danger" : ""}" role="menuitem" data-action="${item[0]}">
         <span>${item[1]}</span>${item[2] ? `<span class="menu-shortcut">${item[2]}</span>` : ""}</button>`
    : `<div class="menu-separator" role="separator"></div>`).join("");
  document.body.appendChild(menu);
  // Keep it on screen
  const box = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - box.width - 4))}px`;
  menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - box.height - 4))}px`;

  const buttons = [...menu.querySelectorAll<HTMLButtonElement>(".explorer-menu-item")];
  buttons[0]?.focus();
  menu.addEventListener("keydown", e => {
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      buttons[(i + (e.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length].focus();
    } else if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
      if (!target.isRoot) focusRow(target.path);
    }
  });
  menu.addEventListener("click", e => {
    const action = (e.target as HTMLElement).closest<HTMLElement>("[data-action]")?.dataset.action;
    if (!action) return;
    closeMenu();
    selected = target.path;
    selectedIsDir = target.isDir;
    if (action === "new-file") void startCreate("file", into);
    else if (action === "new-dir") void startCreate("dir", into);
    else if (action === "rename") startRename(target.path, baseName(target.path), target.isDir);
    else if (action === "move") void moveWithPicker(target.path);
    else if (action === "delete") void deleteWithConfirm(target.path, target.isDir);
  });
  setTimeout(() => document.addEventListener("mousedown", onMenuOutside, true));
}

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(str: string): string {
  return escapeHtml(str).replace(/"/g, "&quot;");
}
