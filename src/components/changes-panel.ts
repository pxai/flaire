import { t, tn, formatDate, onLocaleChange } from "../i18n";
import {
  findHistoryRoot, getRepoState, getHistory, getChanges, getVersions, onHistoryChange, turnOnHistory, isHistoryEnabled,
  getRemote, setRemote, pushProject,
} from "../history/service";
import { shortRemote } from "../history/remote-url";
import type { PushFailure } from "../history/remote";
import { getGitCredentials, setGitCredentials } from "../state/settings";
import { openRemoteDialog } from "./remote-dialog";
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
  /** The remote repository's address, or null */
  remote: string | null;
  pushing: boolean;
}

const state: PanelState = {
  folder: null, root: null, repo: null, entries: [], depth: PAGE, expanded: null, changes: new Map(), loading: false, error: null,
  remote: null, pushing: false,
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
  onLocaleChange(render);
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
    Object.assign(state, { entries: [], depth: PAGE, expanded: null, changes: new Map(), error: null, remote: null });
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
    state.remote = state.repo === "none" ? null : await getRemote(root);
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
    state.error = t("history.readError", { error: String(e) });
  }
  state.loading = false;
  render();
}

function render(): void {
  if (!container) return;
  const folderName = state.root ? nameOf(state.root) : "";
  let body: string;
  if (!isHistoryEnabled()) {
    body = `<p class="changes-empty">${t("history.off")}</p>
      <p class="changes-hint"><button class="link-button" data-changes-action="settings">${t("history.turnOnInSettings")}</button></p>`;
  } else if (!state.folder) {
    body = `<p class="changes-empty">${t("history.openProject")}</p>`;
  } else if (!state.root) {
    body = `<p class="changes-empty">${t("history.notProject")}</p>
      <button class="changes-turn-on" data-changes-action="turn-on">${t("history.keepFor", { folder: escapeHtml(nameOf(state.folder)) })}</button>`;
  } else if (state.loading) {
    body = `<p class="changes-empty">${t("history.loading")}</p>`;
  } else if (state.error) {
    body = `<p class="changes-error" role="alert">${escapeHtml(state.error)}</p>`;
  } else if (state.repo === "external") {
    body = `<p class="changes-empty">${t("history.external")}</p>
      <button class="changes-turn-on" data-changes-action="turn-on">${t("history.recordHere")}</button>
      ${renderEntries()}`;
  } else if (state.repo === "none" || state.entries.length === 0) {
    body = `<p class="changes-empty">${t("history.none")}</p>`;
  } else {
    body = renderEntries();
  }

  const count = state.entries.length;
  const versions = count ? ` · ${count >= state.depth ? t("history.versionsMore", { count }) : tn("history.versions", count)}` : "";
  container.innerHTML = `
    <div class="sidebar-path changes-project">
      <span class="changes-project-name" title="${escapeAttr(state.root ?? "")}">${state.root ? `${escapeHtml(folderName)}${versions}` : t("settings.history")}</span>
      <button class="changes-refresh" data-changes-action="refresh" title="${t("history.refresh")}">↻</button>
    </div>
    <div class="changes-body">${body}</div>
    ${renderRemote()}`;
}

/** The remote bar at the bottom: where the history is pushed, and the Push button. */
function renderRemote(): string {
  if (!isHistoryEnabled() || !state.root || state.loading || !state.repo || state.repo === "none") return "";
  const remote = state.remote;
  const where = remote
    ? `<span class="changes-remote-url" data-label="${t("remote.label")}" title="${escapeAttr(remote)}">${escapeHtml(shortRemote(remote))}</span>`
    : `<span class="changes-remote-url changes-remote-none" data-label="${t("remote.label")}">${t("remote.none")}</span>`;
  const push = remote
    ? t("remote.pushTitle", { remote: escapeAttr(shortRemote(remote)) })
    : t("remote.pushNeedsRemote");
  return `<div class="changes-remote" aria-label="${t("remote.label")}">
      ${where}
      <button class="changes-remote-edit" data-changes-action="remote" title="${t(remote ? "remote.editTitle" : "remote.title")}">${t(remote ? "remote.edit" : "remote.set")}</button>
      <button class="changes-push" data-changes-action="push" title="${push}" ${!remote || state.pushing ? "disabled" : ""}>${t(state.pushing ? "remote.pushing" : "remote.push")}</button>
    </div>`;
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
        <span class="change-summary">${escapeHtml(shortSummary(displaySummary(e.summary)))}</span>
      </button>
      ${open ? renderFiles(e.oid) : ""}
    </li>`;
  }
  html += `</ul>`;
  if (state.entries.length >= state.depth) {
    html += `<button class="changes-more" data-changes-action="more">${t("history.older")}</button>`;
  }
  return html;
}

const BADGE: Record<FileChange["kind"], string> = { added: "A", modified: "M", deleted: "D" };
const KIND_KEY = { added: "history.added", modified: "history.modified", deleted: "history.deleted" } as const;

function renderFiles(oid: string): string {
  const files = state.changes.get(oid);
  if (!files) return `<div class="change-files-loading">${t("common.loading")}</div>`;
  if (!files.length) return `<div class="change-files-loading">${t("history.noFiles")}</div>`;
  return `<ul class="change-files">${files.map(f => `
    <li class="change-file change-${f.kind}" data-path="${escapeAttr(f.path)}" data-kind="${f.kind}">
      <button class="change-file-open" data-changes-action="diff" title="${t(KIND_KEY[f.kind])}: ${escapeAttr(f.path)}">
        <span class="change-badge">${BADGE[f.kind]}</span>
        <span class="change-file-name">${escapeHtml(f.path)}</span>
      </button>
      ${f.kind === "deleted" ? `<button class="change-recover" data-changes-action="recover" title="${t("history.recoverTitle")}">${t("history.recover")}</button>` : ""}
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
        host.notify(t("history.keeping", { folder: nameOf(dir) }));
      } catch (e) {
        host.notify(t("history.startError", { error: String(e) }), true);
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
    case "remote":
      await editRemote();
      break;
    case "push":
      await push();
      break;
  }
}

async function editRemote(): Promise<void> {
  const root = state.root;
  if (!root) return;
  const old = state.remote;
  const choice = await openRemoteDialog(old ? { url: old, ...getGitCredentials(old) } : null);
  if (!choice) return;
  try {
    if (choice.action === "remove") {
      await setRemote(root, null);
      if (old) setGitCredentials(old, null);
      state.remote = null;
      host!.notify(t("remote.removed"));
    } else {
      const { url, username, token } = choice.details;
      await setRemote(root, url);
      if (old && old !== url) setGitCredentials(old, null);
      setGitCredentials(url, { username, token });
      state.remote = url;
      host!.notify(t("remote.saved", { remote: shortRemote(url) }));
    }
  } catch (e) {
    host!.notify(t("remote.errorOther", { remote: shortRemote(old ?? ""), error: String(e) }), true);
  }
  render();
}

const PUSH_ERROR: Record<PushFailure, Parameters<typeof t>[0]> = {
  auth: "remote.errorAuth",
  rejected: "remote.errorRejected",
  "not-found": "remote.errorNotFound",
  network: "remote.errorNetwork",
  "no-commits": "remote.errorNoCommits",
  other: "remote.errorOther",
};

async function push(): Promise<void> {
  const root = state.root;
  const remote = state.remote;
  if (!root || !remote || state.pushing) return;
  state.pushing = true;
  render();
  try {
    const outcome = await pushProject(root);
    const where = shortRemote(remote);
    if (outcome.ok) host!.notify(t("remote.pushed", { remote: where }));
    else host!.notify(t(PUSH_ERROR[outcome.reason], { remote: where, error: outcome.detail }), true);
  } catch (e) {
    host!.notify(t("remote.errorOther", { remote: shortRemote(remote), error: String(e) }), true);
  } finally {
    state.pushing = false;
    render();
  }
}

async function recover(oid: string, path: string): Promise<void> {
  const { before } = await getVersions(state.root!, oid, path);
  if (before === null) {
    host!.notify(t("history.notText", { file: path }), true);
    return;
  }
  const written = await host!.recoverFile(`${state.root}/${path}`, before);
  if (written) host!.notify(t("history.recovered", { file: nameOf(written) }));
}

async function showDiff(oid: string, path: string, kind: FileChange["kind"]): Promise<void> {
  const root = state.root!;
  const entry = state.entries.find(e => e.oid === oid);
  const { before, after } = await getVersions(root, oid, path);
  if (before === null && after === null) {
    host!.notify(t("history.cantShow", { file: path }), true);
    return;
  }
  const fullPath = `${root}/${path}`;
  const when = entry ? `${dayLabel(entry.time)}, ${timeLabel(entry.time)}` : "";
  const actions = [];
  if (kind === "deleted") {
    actions.push({ label: t("history.recoverFile"), primary: true, run: async () => { await recover(oid, path); return true; } });
  } else {
    if (before !== null) {
      actions.push({ label: t("history.restoreBefore"), run: () => restore(fullPath, before) });
    }
    if (after !== null) {
      actions.push({ label: t("history.restoreThis"), primary: true, run: () => restore(fullPath, after) });
    }
  }
  openDiffViewer({
    title: path,
    subtitle: [entry ? displaySummary(entry.summary) : "", when].filter(Boolean).join(" · "),
    before: before ?? "",
    after: after ?? "",
    actions,
    putBack: kind === "deleted" ? undefined : change => putBackChange(fullPath, change),
  });
}

async function restore(fullPath: string, text: string): Promise<boolean> {
  const ok = await host!.applyText(fullPath, () => text);
  if (ok) host!.notify(t("history.restored", { file: nameOf(fullPath) }));
  return ok;
}

async function putBackChange(fullPath: string, change: Extract<DiffBlock, { type: "change" }>): Promise<boolean> {
  const ok = await host!.applyText(fullPath, current => putBack(current, change));
  host!.notify(ok
    ? t("history.putBack", { file: nameOf(fullPath) })
    : t("history.putBackFailed", { file: nameOf(fullPath) }), !ok);
  return ok;
}

/** "Saved Chapters/chapter001.md" → "Saved chapter001.md"; the full text is in the tooltip. */
export function shortSummary(summary: string): string {
  return summary.replace(/(?:[^\s/]+\/)+([^\s/]+)/g, "$1");
}

/**
 * Commit messages are written in English ("Saved Chapters/one.md"), so the history reads the
 * same in every language; show the ones Flaire writes in the interface language.
 */
export function displaySummary(summary: string): string {
  const known: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
    [/^Started the book$/, () => t("history.msgStarted")],
    [/^Closed Flaire$/, () => t("history.msgClosed")],
    [/^Saved(?: (.+))?$/, m => t("history.msgSaved", { file: m[1] ?? "" }).trim()],
    [/^Created(?: (.+))?$/, m => t("history.msgCreated", { file: m[1] ?? "" }).trim()],
    [/^Deleted(?: (.+))?$/, m => t("history.msgDeleted", { file: m[1] ?? "" }).trim()],
    [/^Recovered(?: (.+))?$/, m => t("history.msgRecovered", { file: m[1] ?? "" }).trim()],
    [/^Moved (.+?) to (.+)$/, m => t("history.msgMoved", { file: m[1], folder: m[2] })],
    [/^Renamed (.+?) to (.+)$/, m => t("history.msgRenamed", { from: m[1], to: m[2] })],
  ];
  for (const [re, fmt] of known) {
    const m = summary.match(re);
    if (m) return fmt(m);
  }
  return summary;
}

function nameOf(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+$/, "").split("/").pop() || path;
}

function dayLabel(time: number): string {
  const d = new Date(time);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, today)) return t("date.today");
  if (same(d, yesterday)) return t("date.yesterday");
  return formatDate(d, {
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
  Object.assign(state, {
    folder: null, root: null, repo: null, entries: [], depth: PAGE, expanded: null, changes: new Map(), loading: false, error: null,
    remote: null, pushing: false,
  });
  visible = false;
  container = null;
  host = null;
  pending = null;
}
