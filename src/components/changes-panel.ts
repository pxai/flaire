import {
  findHistoryRoot, getRepoState, getHistory, getChanges, getVersions, onHistoryChange, turnOnHistory, isHistoryEnabled,
} from "../history/service";
import type { FileChange, HistoryEntry, RepoState } from "../history/git";
import { openDiffViewer } from "./diff-viewer";
import { putBack, type DiffBlock } from "../history/diff";

export interface ChangesHost {
  /** The folder whose project history to show (the explorer's folder, or the open file's). */
  getFolder(): string | null;
  /**
   * Open `path` in the editor and replace its text with `transform(current)`. The change is
   * undoable and marked unsaved. Returns false if the transform found nothing to do.
   */
  applyText(path: string, transform: (current: string) => string | null): Promise<boolean>;
  /** Write a deleted file back (next to it, if the name is taken) and open it. Returns its path. */
  recoverFile(path: string, text: string): Promise<string | null>;
  openSettings(): void;
  /** Called when the panel shows a message for the status bar. */
  notify(message: string, isError?: boolean): void;
}

const PAGE = 100;
const NEWEST = 25;

interface PanelState {
  folder: string | null;
  root: string | null;
  repo: RepoState | null;
  entries: HistoryEntry[];
  depth: number;
  expanded: string | null;
  changes: Map<string, FileChange[]>;
  loading: boolean;
  error: string | null;
}

const state: PanelState = {
  folder: null, root: null, repo: null, entries: [], depth: PAGE, expanded: null, changes: new Map(), loading: false, error: null,
};

let container: HTMLElement | null = null;
let host: ChangesHost | null = null;
let visible = false;
let pending: Promise<void> | null = null;

export function renderChangesPanel(el: HTMLElement, h: ChangesHost): void {
  container = el;
  host = h;
  el.addEventListener("click", onClick);
  onHistoryChange(root => { if (root === state.root) void refreshChanges(); });
  render();
}

/** The panel loads its history only while it is visible. */
export function setChangesVisible(v: boolean): void {
  visible = v;
  if (v) void refreshChanges();
}

/** Re-read the history (after a save, when the folder changes, …). */
export function refreshChanges(): Promise<void> {
  if (!visible || !host) return Promise.resolve();
  if (pending) return pending.then(() => refreshChanges());
  pending = load().finally(() => { pending = null; });
  return pending;
}

async function load(): Promise<void> {
  const folder = host!.getFolder();
  const root = folder ? await findHistoryRoot(folder) : null;
  if (root !== state.root) {
    Object.assign(state, { entries: [], depth: PAGE, expanded: null, changes: new Map(), error: null });
  }
  state.folder = folder;
  state.root = root;
  if (!root || !isHistoryEnabled()) {
    state.repo = null;
    render();
    return;
  }
  state.loading = state.entries.length === 0;
  render();
  try {
    state.repo = await getRepoState(root);
    if (state.repo === "none") {
      state.entries = [];
    } else if (state.entries.length) {
      // Usually only a few new commits: fetch the newest and join them to what we have
      const newest = await getHistory(root, NEWEST);
      const known = newest.findIndex(e => e.oid === state.entries[0].oid);
      state.entries = known >= 0 ? [...newest.slice(0, known), ...state.entries] : await getHistory(root, state.depth);
    } else {
      state.entries = await getHistory(root, state.depth);
    }
    state.error = null;
  } catch (e) {
    state.error = `Could not read the history: ${String(e)}`;
  }
  state.loading = false;
  render();
}

function render(): void {
  if (!container) return;
  const folderName = state.root ? nameOf(state.root) : "";
  let body: string;
  if (!isHistoryEnabled()) {
    body = `<p class="changes-empty">History is turned off.</p>
      <p class="changes-hint"><button class="link-button" data-changes-action="settings">Turn it on in Settings</button></p>`;
  } else if (!state.folder) {
    body = `<p class="changes-empty">Open a book project to see its history.</p>`;
  } else if (!state.root) {
    body = `<p class="changes-empty">This folder isn't a book project, so no history is kept.</p>
      <button class="changes-turn-on" data-changes-action="turn-on">Keep history for “${escapeHtml(nameOf(state.folder))}”</button>`;
  } else if (state.loading) {
    body = `<p class="changes-empty">Loading history…</p>`;
  } else if (state.error) {
    body = `<p class="changes-error" role="alert">${escapeHtml(state.error)}</p>`;
  } else if (state.repo === "external") {
    body = `<p class="changes-empty">This book already has a git repository that Flaire doesn't manage, so changes aren't recorded automatically.</p>
      <button class="changes-turn-on" data-changes-action="turn-on">Record changes in this repository</button>
      ${renderEntries()}`;
  } else if (state.repo === "none" || state.entries.length === 0) {
    body = `<p class="changes-empty">No history yet. It starts with the next save.</p>`;
  } else {
    body = renderEntries();
  }

  const count = state.entries.length;
  const versions = count ? ` · ${count}${count >= state.depth ? "+" : ""} version${count === 1 ? "" : "s"}` : "";
  container.innerHTML = `
    <div class="sidebar-path changes-project">
      <span class="changes-project-name" title="${escapeAttr(state.root ?? "")}">${state.root ? `${escapeHtml(folderName)}${versions}` : "History"}</span>
      <button class="changes-refresh" data-changes-action="refresh" title="Refresh">↻</button>
    </div>
    <div class="changes-body">${body}</div>`;
}

function renderEntries(): string {
  let html = `<ul class="changes-list">`;
  let day = "";
  for (const e of state.entries) {
    const d = dayLabel(e.time);
    if (d !== day) {
      day = d;
      html += `<li class="changes-day">${escapeHtml(d)}</li>`;
    }
    const open = state.expanded === e.oid;
    html += `<li class="change-entry${open ? " expanded" : ""}" data-oid="${e.oid}">
      <button class="change-head" data-changes-action="toggle" title="${escapeAttr(e.message)}">
        <span class="change-time">${timeLabel(e.time)}</span>
        <span class="change-summary">${escapeHtml(shortSummary(e.summary))}</span>
      </button>
      ${open ? renderFiles(e.oid) : ""}
    </li>`;
  }
  html += `</ul>`;
  if (state.entries.length >= state.depth) {
    html += `<button class="changes-more" data-changes-action="more">Show older changes</button>`;
  }
  return html;
}

const BADGE: Record<FileChange["kind"], string> = { added: "A", modified: "M", deleted: "D" };
const KIND_TITLE: Record<FileChange["kind"], string> = { added: "Added", modified: "Changed", deleted: "Deleted" };

function renderFiles(oid: string): string {
  const files = state.changes.get(oid);
  if (!files) return `<div class="change-files-loading">Loading…</div>`;
  if (!files.length) return `<div class="change-files-loading">No file changes</div>`;
  return `<ul class="change-files">${files.map(f => `
    <li class="change-file change-${f.kind}" data-path="${escapeAttr(f.path)}" data-kind="${f.kind}">
      <button class="change-file-open" data-changes-action="diff" title="${KIND_TITLE[f.kind]}: ${escapeAttr(f.path)}">
        <span class="change-badge">${BADGE[f.kind]}</span>
        <span class="change-file-name">${escapeHtml(f.path)}</span>
      </button>
      ${f.kind === "deleted" ? `<button class="change-recover" data-changes-action="recover" title="Get this file back">Recover</button>` : ""}
    </li>`).join("")}</ul>`;
}

async function onClick(ev: Event): Promise<void> {
  const target = (ev.target as HTMLElement).closest<HTMLElement>("[data-changes-action]");
  if (!target || !host) return;
  const action = target.dataset.changesAction;
  const oid = target.closest<HTMLElement>(".change-entry")?.dataset.oid;
  const fileEl = target.closest<HTMLElement>(".change-file");
  const path = fileEl?.dataset.path;

  switch (action) {
    case "refresh":
      state.entries = [];
      await refreshChanges();
      break;
    case "settings":
      host.openSettings();
      break;
    case "turn-on": {
      const dir = state.root ?? state.folder;
      if (!dir) return;
      try {
        await turnOnHistory(dir);
        host.notify(`Keeping history for ${nameOf(dir)}`);
      } catch (e) {
        host.notify(`Could not start the history: ${String(e)}`, true);
      }
      state.entries = [];
      await refreshChanges();
      break;
    }
    case "more":
      state.depth += PAGE;
      state.entries = await getHistory(state.root!, state.depth);
      render();
      break;
    case "toggle":
      if (!oid) return;
      state.expanded = state.expanded === oid ? null : oid;
      render();
      if (state.expanded && !state.changes.has(oid)) {
        state.changes.set(oid, await getChanges(state.root!, oid));
        render();
      }
      break;
    case "diff":
      if (oid && path) await showDiff(oid, path, fileEl!.dataset.kind as FileChange["kind"]);
      break;
    case "recover":
      if (oid && path) await recover(oid, path);
      break;
  }
}

async function recover(oid: string, path: string): Promise<void> {
  const { before } = await getVersions(state.root!, oid, path);
  if (before === null) {
    host!.notify(`${path} can't be recovered (it isn't a text file)`, true);
    return;
  }
  const written = await host!.recoverFile(`${state.root}/${path}`, before);
  if (written) host!.notify(`Recovered ${nameOf(written)}`);
}

async function showDiff(oid: string, path: string, kind: FileChange["kind"]): Promise<void> {
  const root = state.root!;
  const entry = state.entries.find(e => e.oid === oid);
  const { before, after } = await getVersions(root, oid, path);
  if (before === null && after === null) {
    host!.notify(`${path} isn't a text file, so its changes can't be shown`, true);
    return;
  }
  const fullPath = `${root}/${path}`;
  const when = entry ? `${dayLabel(entry.time)}, ${timeLabel(entry.time)}` : "";
  const actions = [];
  if (kind === "deleted") {
    actions.push({ label: "Recover file", primary: true, run: async () => { await recover(oid, path); return true; } });
  } else {
    if (before !== null) {
      actions.push({ label: "Restore the version before", run: () => restore(fullPath, before) });
    }
    if (after !== null) {
      actions.push({ label: "Restore this version", primary: true, run: () => restore(fullPath, after) });
    }
  }
  openDiffViewer({
    title: path,
    subtitle: [entry?.summary, when].filter(Boolean).join(" · "),
    before: before ?? "",
    after: after ?? "",
    actions,
    putBack: kind === "deleted" ? undefined : change => putBackChange(fullPath, change),
  });
}

async function restore(fullPath: string, text: string): Promise<boolean> {
  const ok = await host!.applyText(fullPath, () => text);
  if (ok) host!.notify(`Restored ${nameOf(fullPath)}. Save to keep it, or undo.`);
  return ok;
}

async function putBackChange(fullPath: string, change: Extract<DiffBlock, { type: "change" }>): Promise<boolean> {
  const ok = await host!.applyText(fullPath, current => putBack(current, change));
  host!.notify(ok
    ? `Put the text back into ${nameOf(fullPath)}. Save to keep it, or undo.`
    : `Couldn't find where that text was in ${nameOf(fullPath)}. Copy it instead.`, !ok);
  return ok;
}

/** "Saved Chapters/chapter001.md" → "Saved chapter001.md"; the full text is in the tooltip. */
export function shortSummary(summary: string): string {
  return summary.replace(/(?:[^\s/]+\/)+([^\s/]+)/g, "$1");
}

function nameOf(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+$/, "").split("/").pop() || path;
}

function dayLabel(time: number): string {
  const d = new Date(time);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, today)) return "Today";
  if (same(d, yesterday)) return "Yesterday";
  return d.toLocaleDateString(undefined, {
    weekday: "short", day: "numeric", month: "short", ...(d.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}),
  });
}

function timeLabel(time: number): string {
  const d = new Date(time);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, "&quot;");
}

/** For tests */
export function resetChangesPanel(): void {
  Object.assign(state, { folder: null, root: null, repo: null, entries: [], depth: PAGE, expanded: null, changes: new Map(), loading: false, error: null });
  visible = false;
  container = null;
  host = null;
  pending = null;
}
