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
  onChange,
} from "../state/sidebar";
import { t, onLocaleChange } from "../i18n";
import { createFile, createDirectory, renameEntry, deleteEntry, type DirEntry } from "../utils/directory-commands";
import { createTab, setTabFilePath } from "../state/tabs";
import { loadFile } from "../utils/file-commands";
import { addRecentFile } from "../state/recent-files";
import { refreshIcons } from "../utils/icons";
import { recordChange, findHistoryRoot, isHistoryEnabled, relativeTo } from "../history/service";
import { BOOK_SECTIONS, readProjectInfo, type ProjectInfo } from "../utils/book-project";
import { exists } from "@tauri-apps/plugin-fs";

/**
 * The explorer: the opened folder as a tree. A book shows its title at the top and its
 * sections (Chapters, Characters…) first. Click a folder to open it in place, a file to edit
 * it; drag files and folders onto a folder to move them; double-click to rename.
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

function renderRows(entries: DirEntry[], depth: number): string {
  const sorted = sortEntries(visible(entries), depth === 1 && !!project);
  let html = "";
  for (const entry of sorted) {
    const open = entry.isDirectory && isExpanded(entry.path);
    const cls = entry.isDirectory ? "sidebar-dir" : (isOpenableFile(entry.name) ? "sidebar-file" : "sidebar-file-disabled");
    html += `
      <div class="sidebar-entry ${cls}" role="treeitem" tabindex="-1" draggable="true"
           ${entry.isDirectory ? `aria-expanded="${open}"` : ""} aria-level="${depth}"
           style="--depth:${depth - 1}"
           data-path="${escapeAttr(entry.path)}"
           data-isdir="${entry.isDirectory}"
           data-name="${escapeAttr(entry.name)}">
        <span class="sidebar-chevron${open ? " open" : ""}">${entry.isDirectory ? icon("chevron-right") : ""}</span>
        <span class="sidebar-icon">${entryIcon(entry, depth, open)}</span>
        <span class="sidebar-name">${escapeHtml(entry.name)}</span>
        <button class="sidebar-action sidebar-delete" title="${t("explorer.delete")}" aria-label="${t("explorer.delete")}" tabindex="-1">×</button>
      </div>`;
    if (open) {
      const kids = getChildren(entry.path) ?? [];
      html += visible(kids).length
        ? renderRows(kids, depth + 1)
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
    </div>
    <div class="sidebar-tree" role="tree" aria-label="${escapeAttr(name)}">
      ${visible(entries).length ? renderRows(entries, 1) : `<div class="sidebar-empty">${t("explorer.empty")}</div>`}
    </div>`;
}

let onOpenFile: ((path: string) => void) | null = null;
let movedListeners: Array<(from: string, to: string) => void> = [];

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
): void {
  onOpenFile = openFileCb;

  function refresh(): void {
    const root = getCurrentDir();
    if (root !== projectFor) {
      // A new root: find out whether it is a book, then draw again
      projectFor = root;
      project = null;
      selected = null;
      if (root) void readProjectInfo(root).then(info => {
        if (getCurrentDir() === root) { project = info; refresh(); }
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
    }
    markRows();
  }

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
    if (target.closest(".sidebar-new-file")) return void handleNewFile();
    if (target.closest(".sidebar-new-dir")) return void handleNewDir();
    const row = target.closest<HTMLElement>(".sidebar-entry[data-path], .sidebar-root");
    if (!row) return;
    const { path, name } = row.dataset as { path: string; name: string };
    if (target.closest(".sidebar-delete")) {
      e.stopPropagation();
      return void handleDelete(path, name, row.dataset.isdir === "true");
    }
    const isDir = row.dataset.isdir === "true";
    // Double-click renames. Counted on click, not dblclick: opening a folder redraws its row
    if (e.detail === 2 && !row.dataset.root && (isDir || isOpenableFile(name))) {
      if (isDir) void toggleFolder(path); // undo the first click's toggle
      return void handleRename(path, name);
    }
    if (e.detail > 2) return;
    selected = path;
    selectedIsDir = isDir;
    if (row.dataset.root || !isDir) refresh();
    if (isDir && !row.dataset.root) void toggleFolder(path);
    else if (!row.dataset.root && isOpenableFile(name)) void handleOpenEntry(path);
  });

  container.addEventListener("keydown", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".sidebar-entry[data-path]");
    if (!row) return;
    const isDir = row.dataset.isdir === "true";
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); row.click(); }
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
    if (!row || !e.dataTransfer) return;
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

  onChange(refresh);
  onLocaleChange(refresh);
  refresh();
}

let dragging: string | null = null;
let refreshSidebar: () => void = () => {};

/** Read the book's title again, e.g. after the folder became a book. */
export function reloadProjectInfo(): void {
  projectFor = null;
  refreshSidebar();
}

const parentOf = (path: string) => path.replace(/\/[^/]+\/?$/, "") || "/";
const baseName = (path: string) => path.replace(/\/+$/, "").split("/").pop() || path;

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
  const to = `${toDir.replace(/\/+$/, "")}/${name}`;
  if (await exists(to)) {
    alert(t("explorer.exists", { name, folder: baseName(toDir) }));
    return false;
  }
  const result = await renameEntry(from, to);
  if (!result.ok) {
    alert(result.error);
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

async function handleNewFile(): Promise<void> {
  const dir = targetDir();
  if (!dir) return;

  const name = prompt(t("explorer.fileNamePrompt"));
  if (!name) return;

  const filePath = `${dir.replace(/\/$/, "")}/${name}`;
  const result = await createFile(filePath);
  if (result.ok) {
    if (dir !== getCurrentDir()) await expandFolder(dir);
    await refreshCurrentDir();
    void recordChange(filePath, "Created");
  } else {
    alert(result.error);
  }
}

async function handleNewDir(): Promise<void> {
  const dir = targetDir();
  if (!dir) return;

  const name = prompt(t("explorer.folderNamePrompt"));
  if (!name) return;

  const dirPath = `${dir.replace(/\/$/, "")}/${name}`;
  const result = await createDirectory(dirPath);
  if (result.ok) {
    if (dir !== getCurrentDir()) await expandFolder(dir);
    await refreshCurrentDir();
  } else {
    alert(result.error);
  }
}

async function handleRename(oldPath: string, oldName: string): Promise<void> {
  const newName = prompt(t("explorer.renamePrompt"), oldName);
  if (!newName || newName === oldName) return;

  const newPath = `${parentOf(oldPath)}/${newName}`;
  const result = await renameEntry(oldPath, newPath);
  if (result.ok) {
    notifyMoved(oldPath, newPath);
    await refreshCurrentDir();
    void recordChange(newPath, `Renamed ${oldName} to`);
  } else {
    alert(result.error);
  }
}

async function handleDelete(path: string, name: string, isDir: boolean): Promise<void> {
  const recoverable = isHistoryEnabled() && (await findHistoryRoot(path)) !== null;
  const ok = confirm(recoverable
    ? t("explorer.deleteRecoverable", { name })
    : t(isDir ? "explorer.deleteFolderForever" : "explorer.deleteForever", { name }));
  if (!ok) return;

  const result = await deleteEntry(path);
  if (result.ok) {
    if (selected === path) selected = null;
    await refreshCurrentDir();
    void recordChange(path, "Deleted");
  } else {
    alert(result.error);
  }
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(str: string): string {
  return escapeHtml(str).replace(/"/g, "&quot;");
}
