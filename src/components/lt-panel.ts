import { t, tn, onLocaleChange } from "../i18n";
import { getLtState, onLtChange, ignoreLtIssue } from "../languagetool/store";
import type { LtIssue, LtKind } from "../languagetool/checker";
import { addUserWord } from "../spellcheck/dictionaries";

/** What the LanguageTool panel needs from the app. */
export interface LtPanelHost {
  /** Current editor text (for context snippets and to verify a fix still applies) */
  getText(): string;
  /** Select and scroll to a range */
  reveal(from: number, to: number): void;
  replace(from: number, to: number, insert: string): void;
  /** Turn LanguageTool on (from the "off" message) */
  turnOn(): void;
  openSettings(): void;
  /** Check again now (after ignoring a problem) */
  recheck(): void;
}

const KIND_KEYS = { spelling: "spell.spelling", grammar: "review.grammar", style: "review.style" } as const;
const kindLabel = (kind: LtKind) => t(KIND_KEYS[kind]);

let host: LtPanelHost | null = null;
let root: HTMLElement | null = null;
let active: number | null = null;

export function renderLtPanel(container: HTMLElement, h: LtPanelHost): void {
  root = container;
  host = h;
  render();
  onLtChange(() => {
    active = null;
    render();
  });
  onLocaleChange(render);
}

/** Find a problem's text again if it moved slightly since the check. */
function currentRange(issue: LtIssue): { from: number; to: number } | null {
  const text = host?.getText() ?? "";
  if (text.slice(issue.from, issue.to) === issue.actual) return { from: issue.from, to: issue.to };
  const near = text.indexOf(issue.actual, Math.max(0, issue.from - 200));
  if (near !== -1 && Math.abs(near - issue.from) < 400) return { from: near, to: near + issue.actual.length };
  return null;
}

function render(): void {
  if (!root) return;
  const state = getLtState();

  if (state.status === "off") {
    root.innerHTML = `
      <div class="lt-panel-body">
        <p class="lt-off">${t("lt.off")}</p>
        <p class="lt-hint">${t("lt.offHint")}</p>
        <button class="ai-small-btn" data-lt-action="on">${t("lt.turnOn")}</button>
        <button class="ai-link" data-lt-action="settings">${t("lt.settings")}</button>
      </div>`;
    bind();
    return;
  }

  const counts = (["spelling", "grammar", "style"] as LtKind[])
    .map(k => [k, state.issues.filter(i => i.kind === k).length] as const)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `<span class="lt-count lt-${k}">${n} ${kindLabel(k).toLocaleLowerCase()}</span>`)
    .join("");
  const status =
    state.status === "checking" ? `<span class="ai-spinner"></span>${t("lt.checking")}` :
    state.status === "idle" ? t("lt.readOnly") :
    state.issues.length === 0 && state.status === "ready" ? t("lt.noProblems") :
    tn("lt.problems", state.issues.length);

  root.innerHTML = `
    <div class="ai-provider" title="${t("lt.changeInSettings")}">${escapeHtml(state.service)}</div>
    <div class="lt-panel-body">
      <div class="lt-status">${status}</div>
      ${counts ? `<div class="lt-counts">${counts}</div>` : ""}
      ${state.error ? `<div class="ai-error">${escapeHtml(state.error)} <button class="ai-link" data-lt-action="settings">${t("settings.title")}</button></div>` : ""}
      <div class="lt-issues">${state.issues.map((issue, i) => issueHtml(issue, i)).join("")}</div>
    </div>`;
  bind();
}

function issueHtml(issue: LtIssue, index: number): string {
  const text = host?.getText() ?? "";
  // Show ~30 characters each side, dropping a word cut in half
  const start = Math.max(0, issue.from - 30);
  const end = Math.min(text.length, issue.to + 30);
  let before = text.slice(start, issue.from);
  let after = text.slice(issue.to, end);
  if (start > 0) before = before.replace(/^\S*\s/, "");
  if (end < text.length) after = after.replace(/\s\S*$/, "");
  before = before.replace(/\s+/g, " ");
  after = after.replace(/\s+/g, " ");
  const open = start > 0 ? "…" : "";
  const close = end < text.length ? "…" : "";
  const fixes = issue.replacements.slice(0, 3).map((r, j) =>
    `<button class="lt-fix" data-lt-action="fix" data-fix="${j}">${escapeHtml(r || t("lt.remove"))}</button>`).join("");
  return `
    <div class="lt-issue lt-${issue.kind}${index === active ? " active" : ""}" data-index="${index}">
      <div class="ai-issue-top">
        <span class="lt-dot"></span>
        <span class="ai-cat">${kindLabel(issue.kind)}${
          issue.category && issue.category.toLowerCase() !== issue.kind ? ` · ${escapeHtml(issue.category)}` : ""}</span>
        <button class="ai-dismiss" data-lt-action="ignore" title="${t("lt.ignore")}">×</button>
      </div>
      <div class="lt-context">${open}${escapeHtml(before)}<mark>${escapeHtml(issue.actual)}</mark>${escapeHtml(after)}${close}</div>
      <div class="ai-issue-text">${escapeHtml(issue.message)}</div>
      ${fixes || issue.kind === "spelling" ? `<div class="lt-fixes">${fixes}${
        issue.kind === "spelling" ? `<button class="ai-link" data-lt-action="learn">${t("spell.addToDictionary")}</button>` : ""}</div>` : ""}
    </div>`;
}

function bind(): void {
  if (!root) return;
  root.querySelector('[data-lt-action="on"]')?.addEventListener("click", () => host?.turnOn());
  root.querySelectorAll('[data-lt-action="settings"]').forEach(el => el.addEventListener("click", () => host?.openSettings()));

  const issues = getLtState().issues;
  root.querySelectorAll<HTMLElement>(".lt-issue").forEach(card => {
    const index = Number(card.dataset.index);
    const issue = issues[index];
    card.addEventListener("click", e => {
      const target = e.target as HTMLElement;
      const action = target.closest<HTMLElement>("[data-lt-action]");
      const range = currentRange(issue);
      if (action?.dataset.ltAction === "ignore") {
        ignoreLtIssue(issue);
        host?.recheck();
        return;
      }
      if (action?.dataset.ltAction === "learn") {
        addUserWord(issue.actual); // the dictionary change triggers a new check
        return;
      }
      if (action?.dataset.ltAction === "fix") {
        if (range) host?.replace(range.from, range.to, issue.replacements[Number(action.dataset.fix)]);
        return;
      }
      active = index;
      if (range) host?.reveal(range.from, range.to);
      root?.querySelectorAll(".lt-issue.active").forEach(el => el.classList.remove("active"));
      card.classList.add("active");
    });
  });
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML.replace(/"/g, "&quot;");
}
