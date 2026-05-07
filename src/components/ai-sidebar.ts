import { onChange } from "../state/ai-sidebar";
import { queryAiTool, AiTool } from "../utils/ai-service";
import { grammarIcon, showDontTellIcon, characterIcon, conflictIcon, engagementIcon, refreshIcons } from "../utils/icons";

let getEditorContent: (() => string) | null = null;

const TOOLS: { id: AiTool; label: string; icon: () => string }[] = [
  { id: "grammar", label: "Grammar Check", icon: grammarIcon },
  { id: "show-dont-tell", label: "Show Don't Tell", icon: showDontTellIcon },
  { id: "character", label: "Character Development", icon: characterIcon },
  { id: "conflict", label: "Conflict Development", icon: conflictIcon },
  { id: "engagement", label: "Engagement", icon: engagementIcon },
];

export function renderAiSidebar(
  container: HTMLElement,
  contentFn: () => string,
): void {
  getEditorContent = contentFn;
  refresh(container);
  onChange(() => refresh(container));
}

function refresh(container: HTMLElement): void {
  container.innerHTML = `
    <div class="ai-sidebar-header">
      <span class="ai-sidebar-title">AI Tools</span>
    </div>
    <div class="ai-tools">
      ${TOOLS.map(t => `
        <button class="ai-tool-btn" data-tool="${t.id}"><span class="ai-tool-icon">${t.icon()}</span> ${escapeHtml(t.label)}</button>
      `).join("")}
    </div>
    <div class="ai-results" id="ai-results">
      <div class="ai-placeholder">Select a tool to analyze your document.</div>
    </div>
  `;

  container.querySelectorAll(".ai-tool-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const tool = btn.getAttribute("data-tool") as AiTool;
      if (!getEditorContent) return;

      const content = getEditorContent();
      const resultsEl = container.querySelector("#ai-results") as HTMLElement;

      // Show loading
      const toolLabel = TOOLS.find(t => t.id === tool)?.label || tool;
      resultsEl.innerHTML = `<div class="ai-loading">Analyzing with ${escapeHtml(toolLabel)}...</div>`;

      // Highlight active tool
      container.querySelectorAll(".ai-tool-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");

      const result = await queryAiTool(tool, content);

      if (result.ok) {
        resultsEl.innerHTML = `<div class="ai-feedback">${escapeHtml(result.feedback).replace(/\n/g, "<br>")}</div>`;
      } else {
        resultsEl.innerHTML = `<div class="ai-error">${escapeHtml(result.error)}</div>`;
      }
    });
  });

  refreshIcons();
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
