import { t, tn, onLocaleChange } from "../i18n";
import { onChange } from "../state/ai-sidebar";
import { getSettings } from "../state/settings";
import { AI_TOOLS, type AiTool } from "../ai/prompt";
import { runReview, locateIssues, type AiIssue, type AiReview } from "../ai/review";
import { detectProvider, PROVIDERS, resolveEndpoint } from "../ai/providers";
import type { AiMark } from "../ai/extension";
import type { AiSeverity } from "../ai/feedback";
import { storyIcon, characterIcon, immersionIcon, dialogueIcon, pacingIcon, styleIcon, grammarIcon, refreshIcons } from "../utils/icons";

/** What the AI tools bar needs from the app: the open document and the editor underlines. */
export interface AiSidebarHost {
  getDocument(): { tabId: string; content: string; filePath: string | null; title: string } | null;
  /** Replace the AI underlines in the editor */
  showMarks(marks: AiMark[]): void;
  setActiveMark(id: string | null): void;
  /** Select and scroll to an issue's passage; false if the passage is gone */
  revealMark(id: string): boolean;
  openSettings(): void;
}

const ICONS: Record<AiTool, () => string> = {
  story: storyIcon,
  character: characterIcon,
  immersion: immersionIcon,
  dialogue: dialogueIcon,
  pacing: pacingIcon,
  style: styleIcon,
  grammar: grammarIcon,
};

const CATEGORY_KEYS = {
  structure: "aiCat.structure", character: "aiCat.character", conflict: "aiCat.conflict", show_vs_tell: "aiCat.showVsTell",
  dialogue: "aiCat.dialogue", pacing: "aiCat.pacing", prose: "aiCat.prose", grammar: "aiCat.grammar", immersion: "aiCat.immersion", other: "aiCat.other",
} as const;

function categoryLabel(category: string): string {
  const key = CATEGORY_KEYS[category as keyof typeof CATEGORY_KEYS];
  return key ? t(key) : category;
}

/** "Story", "Character"… in the interface language */
export function toolLabel(tool: AiTool): string {
  return t(`review.${tool}`);
}

interface TabReview {
  review: AiReview;
  /** Issues whose passage could not be found in the text */
  missing: Set<string>;
}

type Status =
  | { kind: "idle" }
  | { kind: "running"; tabId: string; tool: AiTool; label: string }
  | { kind: "error"; tabId: string; message: string; needsSetup: boolean };

let host: AiSidebarHost | null = null;
let root: HTMLElement | null = null;
const reviews = new Map<string, TabReview>();
let status: Status = { kind: "idle" };
let controller: AbortController | null = null;
let activeIssue: string | null = null;

export function renderAiSidebar(container: HTMLElement, h: AiSidebarHost): void {
  host = h;
  root = container;
  render();
  onChange(render);
  onLocaleChange(render);
}

/**
 * The active tab changed (or its text was replaced): show that tab's review.
 * `openTabIds` lets reviews of closed tabs be forgotten.
 */
export function refreshAiReview(openTabIds?: string[]): void {
  if (openTabIds) for (const id of [...reviews.keys()]) if (!openTabIds.includes(id)) reviews.delete(id);
  activeIssue = null;
  applyMarks();
  render();
}

/** The author clicked an underlined passage in the editor. */
export function selectAiIssue(id: string): void {
  activeIssue = id;
  host?.setActiveMark(id);
  render();
  const card = root?.querySelector(`.ai-issue[data-id="${id.replace(/["\\]/g, "\\$&")}"]`) as HTMLElement | null;
  card?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
}

/** For tests */
export function resetAiSidebar(): void {
  reviews.clear();
  status = { kind: "idle" };
  controller?.abort();
  controller = null;
  activeIssue = null;
}

function currentReview(): TabReview | null {
  const doc = host?.getDocument();
  return doc ? reviews.get(doc.tabId) ?? null : null;
}

/** Re-locate the active tab's issues in its current text and underline them. */
function applyMarks(): void {
  const doc = host?.getDocument();
  if (!host || !doc) return;
  const entry = reviews.get(doc.tabId);
  if (!entry) {
    host.showMarks([]);
    return;
  }
  const { marks, missing } = locateIssues(doc.content, entry.review.issues);
  entry.missing = missing;
  host.showMarks(marks);
}

async function run(tool: AiTool): Promise<void> {
  const doc = host?.getDocument();
  if (!host || !doc || status.kind === "running") return;

  controller = new AbortController();
  const settings = getSettings();
  const endpoint = resolveEndpoint(settings);
  const via = endpoint.ok ? ` · ${endpoint.endpoint.provider.label}` : "";
  status = { kind: "running", tabId: doc.tabId, tool, label: `${t("ai.reviewOf", { tool: toolLabel(tool), file: doc.title })}${via}` };
  render();

  const result = await runReview(
    { tool, content: doc.content, filePath: doc.filePath, settings },
    { signal: controller.signal },
  );
  controller = null;

  if (result.ok) {
    status = { kind: "idle" };
    reviews.set(doc.tabId, { review: { ...result.review, issues: [...result.review.issues] }, missing: new Set() });
    if (host.getDocument()?.tabId === doc.tabId) {
      activeIssue = null;
      applyMarks();
    }
  } else if (result.cancelled) {
    status = { kind: "idle" };
  } else {
    status = { kind: "error", tabId: doc.tabId, message: result.error, needsSetup: !!result.needsSetup };
  }
  render();
}

function dismiss(id: string): void {
  const entry = currentReview();
  if (!entry) return;
  entry.review.issues = entry.review.issues.filter(i => i.id !== id);
  if (activeIssue === id) activeIssue = null;
  applyMarks();
  render();
}

function clearReview(): void {
  const doc = host?.getDocument();
  if (!doc) return;
  reviews.delete(doc.tabId);
  activeIssue = null;
  host?.showMarks([]);
  render();
}

function render(): void {
  if (!root) return;
  const doc = host?.getDocument() ?? null;
  const running = status.kind === "running";
  const entry = currentReview();

  root.innerHTML = `
    <div class="ai-sidebar-header">
      <span class="ai-sidebar-title">${t("ai.title")}</span>
    </div>
    ${providerLine()}
    <div class="ai-tools">
      ${AI_TOOLS.map(tool => `
        <button class="ai-tool-btn${entry?.review.tool === tool.id ? " active" : ""}" data-tool="${tool.id}"${running ? " disabled" : ""}>
          <span class="ai-tool-icon">${ICONS[tool.id]()}</span> ${escapeHtml(toolLabel(tool.id))}
        </button>
      `).join("")}
    </div>
    <div class="ai-results" id="ai-results">${resultsHtml(doc?.tabId ?? null, entry)}</div>
  `;

  root.querySelectorAll<HTMLButtonElement>(".ai-tool-btn").forEach(btn => {
    btn.addEventListener("click", () => void run(btn.dataset.tool as AiTool));
  });
  root.querySelector('[data-ai-action="cancel"]')?.addEventListener("click", () => controller?.abort());
  root.querySelector('[data-ai-action="clear"]')?.addEventListener("click", clearReview);
  root.querySelectorAll('[data-ai-action="settings"]').forEach(el =>
    el.addEventListener("click", () => host?.openSettings()));
  root.querySelectorAll<HTMLElement>(".ai-issue").forEach(card => {
    const id = card.dataset.id!;
    card.addEventListener("click", e => {
      if ((e.target as HTMLElement).closest('[data-ai-action="dismiss"]')) {
        dismiss(id);
        return;
      }
      activeIssue = id;
      host?.setActiveMark(id);
      if (host && !host.revealMark(id)) currentReview()?.missing.add(id);
      render();
    });
  });

  refreshIcons();
}

function providerLine(): string {
  const s = getSettings();
  const id = detectProvider(s.aiUrl, s.aiKey);
  if (!id) {
    return `<div class="ai-provider ai-provider-missing">${t("ai.noProvider")} <button class="ai-link" data-ai-action="settings">${t("ai.setUp")}</button></div>`;
  }
  const model = s.aiModel.trim() || PROVIDERS[id].defaultModel || t("ai.noModel");
  return `<div class="ai-provider" title="${t("ai.changeInSettings")}">${escapeHtml(PROVIDERS[id].label)} · ${escapeHtml(model)}</div>`;
}

function resultsHtml(tabId: string | null, entry: TabReview | null): string {
  if (status.kind === "running") {
    const elsewhere = status.tabId !== tabId ? ` ${t("ai.inAnotherTab")}` : "";
    return `
      <div class="ai-loading"><span class="ai-spinner"></span>${escapeHtml(status.label)}${elsewhere}…</div>
      <button class="ai-small-btn" data-ai-action="cancel">${t("common.cancel")}</button>`;
  }
  let html = "";
  if (status.kind === "error" && status.tabId === tabId) {
    html += `<div class="ai-error">${escapeHtml(status.message)}${
      status.needsSetup ? ` <button class="ai-link" data-ai-action="settings">${t("ai.openSettings")}</button>` : ""}</div>`;
  }
  if (!entry) {
    return html || `<div class="ai-placeholder">${t("ai.placeholder")}</div>`;
  }

  const { review, missing } = entry;
  const count = review.issues.length;
  html += `
    <div class="ai-review-head">
      <span><strong>${escapeHtml(toolLabel(review.tool))}</strong> · ${count === 0 ? t("ai.noIssues") : tn("ai.issues", count)}</span>
      <button class="ai-small-btn" data-ai-action="clear" title="${t("ai.clearTitle")}">${t("ai.clear")}</button>
    </div>
    ${review.summary ? `<p class="ai-summary">${escapeHtml(review.summary)}</p>` : ""}
    <div class="ai-issues">${review.issues.map(i => issueHtml(i, missing.has(i.id))).join("")}</div>
    <div class="ai-model-note">${escapeHtml(review.providerLabel)} · ${escapeHtml(review.model)}</div>`;
  return html;
}

function issueHtml(issue: AiIssue, missing: boolean): string {
  const whole = /^(the )?(entire|whole) chapter$/i.test(issue.extract.trim());
  const where = whole
    ? `<div class="ai-issue-extract ai-whole">${t("ai.wholeChapter")}</div>`
    : `<div class="ai-issue-extract">“${escapeHtml(truncate(issue.extract, 90))}”</div>${
      missing ? `<div class="ai-issue-missing">${t("ai.passageMissing")}</div>` : ""}`;
  return `
    <div class="ai-issue sev-${issue.severity}${issue.id === activeIssue ? " active" : ""}" data-id="${escapeHtml(issue.id)}">
      <div class="ai-issue-top">
        <span class="ai-sev" title="${severityLabel(issue.severity)}"></span>
        <span class="ai-cat">${escapeHtml(categoryLabel(issue.category))}</span>
        <button class="ai-dismiss" data-ai-action="dismiss" title="${t("ai.dismiss")}">×</button>
      </div>
      ${where}
      <div class="ai-issue-text">${escapeHtml(issue.issue)}</div>
      ${issue.suggestion ? `<div class="ai-issue-suggestion"><span>${t("ai.suggestion")}</span> ${escapeHtml(issue.suggestion)}</div>` : ""}
    </div>`;
}

function severityLabel(s: AiSeverity): string {
  return s === "high" ? t("ai.priorityHigh") : s === "low" ? t("ai.priorityLow") : t("ai.priorityMedium");
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML.replace(/"/g, "&quot;");
}
