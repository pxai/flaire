import { getEntries, getCurrentDir, navigateTo, refreshCurrentDir, onChange } from "../state/sidebar";
import { t, onLocaleChange } from "../i18n";
import { createFile, createDirectory, renameEntry, deleteEntry } from "../utils/directory-commands";
import { createTab, setTabFilePath } from "../state/tabs";
import { loadFile } from "../utils/file-commands";
import { addRecentFile } from "../state/recent-files";
import { refreshIcons } from "../utils/icons";
import { recordChange, findHistoryRoot, isHistoryEnabled } from "../history/service";

const OPENABLE_EXTENSIONS = ["txt", "md"];

function isOpenableFile(name: string): boolean {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return OPENABLE_EXTENSIONS.includes(ext);
}

function getIcon(name: string, isDir: boolean): string {
  if (isDir) return `<i data-lucide="folder" class="lucide-icon sidebar-icon-svg"></i>`;
  if (name.endsWith(".md")) return `<i data-lucide="file-text" class="lucide-icon sidebar-icon-svg"></i>`;
  return `<i data-lucide="file" class="lucide-icon sidebar-icon-svg"></i>`;
}

function renderEntries(): string {
  // Hidden files and folders (.flaire, .git, …) are not part of the manuscript
  const entries = getEntries().filter(e => !e.name.startsWith("."));
  const currentDir = getCurrentDir();
  if (!currentDir) return `<div class="sidebar-empty">${t("explorer.noFolder")}</div>`;

  let html = `<div class="sidebar-path" title="${escapeAttr(currentDir)}">${escapeHtml(displayPath(currentDir))}</div>`;

  if (currentDir !== "/") {
    html += `<div class="sidebar-entry" data-nav="up"><span class="sidebar-icon"><i data-lucide="folder-up" class="lucide-icon sidebar-icon-svg"></i></span> ..</div>`;
  }

  if (entries.length === 0) {
    html += `<div class="sidebar-empty">${t("explorer.empty")}</div>`;
  }

  for (const entry of entries) {
    const icon = getIcon(entry.name, entry.isDirectory);
    const cls = entry.isDirectory ? "sidebar-dir" : (isOpenableFile(entry.name) ? "sidebar-file" : "sidebar-file-disabled");
    html += `
      <div class="sidebar-entry ${cls}"
           data-path="${escapeAttr(entry.path)}"
           data-isdir="${entry.isDirectory}"
           data-name="${escapeAttr(entry.name)}">
        <span class="sidebar-icon">${icon}</span>
        <span class="sidebar-name">${escapeHtml(entry.name)}</span>
        ${!entry.isDirectory ? `<button class="sidebar-action sidebar-delete" title="${t("explorer.delete")}">×</button>` : ""}
      </div>`;
  }

  return html;
}

function displayPath(path: string): string {
  if (path === "/") return "/";
  const parts = path.replace(/\/$/, "").split("/");
  return parts[parts.length - 1] || path;
}

let onOpenFile: ((path: string) => void) | null = null;

export function renderSidebar(
  container: HTMLElement,
  openFileCb: (path: string) => void,
): void {
  onOpenFile = openFileCb;
  function refresh(): void {
    container.innerHTML = `
      <div class="sidebar-header">
        <span class="sidebar-title">${t("explorer.title")}</span>
        <button class="sidebar-new-file" title="${t("explorer.newFile")}"><i data-lucide="file-plus" class="lucide-icon sidebar-icon-svg"></i></button>
        <button class="sidebar-new-dir" title="${t("explorer.newFolder")}"><i data-lucide="folder-plus" class="lucide-icon sidebar-icon-svg"></i></button>
      </div>
      <div class="sidebar-entries">
        ${renderEntries()}
      </div>
    `;

    refreshIcons(); // the new HTML has placeholders again
    container.querySelector(".sidebar-new-file")?.addEventListener("click", handleNewFile);
    container.querySelector(".sidebar-new-dir")?.addEventListener("click", handleNewDir);

    container.querySelectorAll(".sidebar-entry[data-nav=\"up\"]").forEach(el => {
      el.addEventListener("click", () => {
        const dir = getCurrentDir();
        if (dir) {
          const parent = dir.replace(/\/[^/]+$/, "") || "/";
          navigateTo(parent);
        }
      });
    });

    container.querySelectorAll(".sidebar-entry[data-path]").forEach(el => {
      const path = el.getAttribute("data-path")!;
      const isDir = el.getAttribute("data-isdir") === "true";
      const name = el.getAttribute("data-name")!;

      el.addEventListener("click", (e) => {
        const target = e.target as HTMLElement;
        if (target.classList.contains("sidebar-delete")) {
          e.stopPropagation();
          handleDelete(path, name);
          return;
        }
        if (isDir) {
          navigateTo(path);
        } else if (isOpenableFile(name)) {
          handleOpenEntry(path);
        }
      });

      el.addEventListener("dblclick", () => {
        if (!isDir && !isOpenableFile(name)) return;
        handleRename(path, name);
      });
    });
  }

  onChange(refresh);
  onLocaleChange(refresh);
  refresh();
  refreshIcons();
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
  const dir = getCurrentDir();
  if (!dir) return;

  const name = prompt(t("explorer.fileNamePrompt"));
  if (!name) return;

  const filePath = `${dir.replace(/\/$/, "")}/${name}`;
  const result = await createFile(filePath);
  if (result.ok) {
    await refreshCurrentDir();
    void recordChange(filePath, "Created");
  } else {
    alert(result.error);
  }
}

async function handleNewDir(): Promise<void> {
  const dir = getCurrentDir();
  if (!dir) return;

  const name = prompt(t("explorer.folderNamePrompt"));
  if (!name) return;

  const dirPath = `${dir.replace(/\/$/, "")}/${name}`;
  const result = await createDirectory(dirPath);
  if (result.ok) {
    await refreshCurrentDir();
  } else {
    alert(result.error);
  }
}

async function handleRename(oldPath: string, oldName: string): Promise<void> {
  const newName = prompt(t("explorer.renamePrompt"), oldName);
  if (!newName || newName === oldName) return;

  const parent = oldPath.replace(/\/[^/]+$/, "");
  const newPath = `${parent}/${newName}`;

  const result = await renameEntry(oldPath, newPath);
  if (result.ok) {
    await refreshCurrentDir();
    void recordChange(newPath, `Renamed ${oldName} to`);
  } else {
    alert(result.error);
  }
}

async function handleDelete(path: string, name: string): Promise<void> {
  const recoverable = isHistoryEnabled() && (await findHistoryRoot(path)) !== null;
  const ok = confirm(recoverable
    ? t("explorer.deleteRecoverable", { name })
    : t("explorer.deleteForever", { name }));
  if (!ok) return;

  const result = await deleteEntry(path);
  if (result.ok) {
    await refreshCurrentDir();
    void recordChange(path, "Deleted");
  } else {
    alert(result.error);
  }
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str: string): string {
  return str.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
