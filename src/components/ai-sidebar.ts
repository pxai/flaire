import { onChange, getInitState } from "../state/ai-sidebar";
import { queryAiTool, AiTool } from "../utils/ai-service";
import { storyIcon, characterIcon, immersionIcon, dialogueIcon, pacingIcon, styleIcon, grammarIcon, initIcon, refreshIcons } from "../utils/icons";

let getEditorContent: (() => string) | null = null;
let onInitClick: (() => Promise<{ ok: boolean; error?: string }>) | null = null;

const TOOLS: { id: AiTool; label: string; icon: () => string; desc: string }[] = [
  { id: "story", label: "Story", icon: storyIcon, desc: "Analyze stakes, tension, purpose, and story progression." },
  { id: "character", label: "Character", icon: characterIcon, desc: "Evaluate desire, conflict, change, and emotional depth." },
  { id: "immersion", label: "Immersion", icon: immersionIcon, desc: "Check show-vs-tell, sensory detail, and dramatization." },
  { id: "dialogue", label: "Dialogue", icon: dialogueIcon, desc: "Assess voice, subtext, and conflict in dialogue." },
  { id: "pacing", label: "Pacing", icon: pacingIcon, desc: "Review rhythm, hooks, and narrative momentum." },
  { id: "style", label: "Style", icon: styleIcon, desc: "Evaluate clarity, concision, voice, and readability." },
  { id: "grammar", label: "Grammar", icon: grammarIcon, desc: "Check polish, consistency, and grammatical correctness." },
];

export function renderAiSidebar(
  container: HTMLElement,
  contentFn: () => string,
  initFn: () => Promise<{ ok: boolean; error?: string }>,
): void {
  getEditorContent = contentFn;
  onInitClick = initFn;
  refresh(container);
  onChange(() => refresh(container));
}

function refresh(container: HTMLElement): void {
  const initState = getInitState();
  const isDisabled = initState === "disabled";
  const isInit = initState === "init";

  if (isDisabled) {
    container.innerHTML = `
      <div class="ai-sidebar-header">
        <span class="ai-sidebar-title">AI Tools</span>
      </div>
      <div class="ai-results">
        <div class="ai-placeholder">Open a folder to enable AI tools.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="ai-sidebar-header">
      <span class="ai-sidebar-title">AI Tools</span>
    </div>
    ${isInit ? `<button class="ai-init-btn" id="ai-init-btn"><span class="ai-tool-icon">${initIcon()}</span> Initialize AI Tools</button>` : ""}
    <div class="ai-tools">
      ${TOOLS.map(t => `
        <button class="ai-tool-btn ${isInit ? "disabled" : ""}" data-tool="${t.id}">
          <span class="ai-tool-icon">${t.icon()}</span> ${escapeHtml(t.label)}
        </button>
      `).join("")}
    </div>
    <div class="ai-results" id="ai-results">
      <div class="ai-placeholder">${isInit ? 'Click "Initialize AI Tools" to set up this project.' : "Select a tool to analyze your document."}</div>
    </div>
  `;

  if (isInit) {
    container.querySelector("#ai-init-btn")?.addEventListener("click", async () => {
      const btn = container.querySelector("#ai-init-btn") as HTMLElement;
      btn.textContent = "Initializing...";
      btn.setAttribute("disabled", "true");

      if (onInitClick) {
        const result = await onInitClick();
        if (!result.ok) {
          const resultsEl = container.querySelector("#ai-results") as HTMLElement;
          resultsEl.innerHTML = `<div class="ai-error">${escapeHtml(result.error || "Init failed")}</div>`;
          btn.innerHTML = `<span class="ai-tool-icon">${initIcon()}</span> Initialize AI Tools`;
          btn.removeAttribute("disabled");
          return;
        }
      }

      // Refresh will be triggered by setInitState("active") from the callback
    });
  }

  container.querySelectorAll(".ai-tool-btn:not(.disabled)").forEach(btn => {
    btn.addEventListener("click", async () => {
      const tool = btn.getAttribute("data-tool") as AiTool;
      if (!getEditorContent) return;

      const toolInfo = TOOLS.find(t => t.id === tool)!;
      const resultsEl = container.querySelector("#ai-results") as HTMLElement;

      // Show description + START button
      resultsEl.innerHTML = `
        <div class="ai-tool-desc"><strong>${escapeHtml(toolInfo.label)}</strong></div>
        <div class="ai-tool-desc">${escapeHtml(toolInfo.desc)}</div>
        <button class="ai-start-btn" id="ai-start-btn">START</button>
      `;

      container.querySelector("#ai-start-btn")?.addEventListener("click", async () => {
        resultsEl.innerHTML = `<div class="ai-loading">Analyzing with ${escapeHtml(toolInfo.label)}...</div>`;

        container.querySelectorAll(".ai-tool-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");

        const result = await queryAiTool(tool, getEditorContent!());
        if (result.ok) {
          resultsEl.innerHTML = `<div class="ai-feedback">${escapeHtml(result.feedback).replace(/\n/g, "<br>")}</div>`;
        } else {
          resultsEl.innerHTML = `<div class="ai-error">${escapeHtml(result.error)}</div>`;
        }
      });
    });
  });

  // Disabled tool buttons show init message on click
  container.querySelectorAll(".ai-tool-btn.disabled").forEach(btn => {
    btn.addEventListener("click", () => {
      const resultsEl = container.querySelector("#ai-results") as HTMLElement;
      resultsEl.innerHTML = `<div class="ai-placeholder">Click "Initialize AI Tools" first to set up AI tools.</div>`;
    });
  });

  refreshIcons();
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
