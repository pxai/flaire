import { t, tn } from "../i18n";
import { diffText, hasChanges, type DiffBlock } from "../history/diff";

type Change = Extract<DiffBlock, { type: "change" }>;

export interface DiffViewerOptions {
  title: string;
  subtitle?: string;
  before: string;
  after: string;
  /** Buttons in the footer. `run` returns true to close the viewer. */
  actions?: { label: string; primary?: boolean; run: () => Promise<boolean> }[];
  /** Offered on each change that removed text. Returns true if the text was put back. */
  putBack?: (change: Change) => Promise<boolean>;
}

/** Lines of unchanged text shown around each change; the rest is folded. */
const CONTEXT_LINES = 2;

/** A full-window view of what changed in a file, with the removed text struck through. */
export function openDiffViewer(opts: DiffViewerOptions): HTMLElement {
  document.querySelector(".diff-overlay")?.remove();
  const blocks = diffText(opts.before, opts.after);
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay diff-overlay";
  overlay.innerHTML = `
    <div class="modal diff-modal" role="dialog" aria-labelledby="diff-title">
      <div class="diff-header">
        <div>
          <h2 id="diff-title">${escapeHtml(opts.title)}</h2>
          ${opts.subtitle ? `<p class="diff-subtitle">${escapeHtml(opts.subtitle)}</p>` : ""}
        </div>
        <button class="diff-close" data-diff-action="close" title="${t("common.closeEsc")}">×</button>
      </div>
      <div class="diff-legend"><span class="diff-legend-removed">${t("diff.removed")}</span><span class="diff-legend-added">${t("diff.added")}</span></div>
      <div class="diff-body">${hasChanges(blocks) ? blocks.map((b, i) => renderBlock(b, i, blocks.length, !!opts.putBack)).join("") : `<p class="diff-none">${t("diff.none")}</p>`}</div>
      <div class="modal-actions diff-actions">
        <span class="diff-message" role="status"></span>
        ${(opts.actions ?? []).map((a, i) => `<button data-diff-action="run" data-index="${i}" ${a.primary ? 'class="primary"' : ""}>${escapeHtml(a.label)}</button>`).join("")}
        <button data-diff-action="close">${t("common.close")}</button>
      </div>
    </div>`;

  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener("keydown", onKey, true);

  overlay.addEventListener("click", async e => {
    if (e.target === overlay) return close();
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-diff-action]");
    if (!el) return;
    switch (el.dataset.diffAction) {
      case "close":
        close();
        break;
      case "expand":
        el.closest(".diff-fold")?.classList.add("open");
        break;
      case "run": {
        const action = opts.actions![Number(el.dataset.index)];
        if (await action.run()) close();
        break;
      }
      case "copy": {
        const change = blocks[Number(el.dataset.block)] as Change;
        await navigator.clipboard?.writeText(change.oldText).catch(() => undefined);
        el.textContent = t("diff.copied");
        break;
      }
      case "put-back": {
        const change = blocks[Number(el.dataset.block)] as Change;
        (el as HTMLButtonElement).disabled = true;
        const ok = await opts.putBack!(change);
        el.textContent = ok ? t("diff.putBackDone") : t("diff.notFound");
        if (!ok) (el as HTMLButtonElement).disabled = false;
        break;
      }
    }
  });

  document.body.appendChild(overlay);
  return overlay;
}

function renderBlock(b: DiffBlock, index: number, count: number, canPutBack: boolean): string {
  if (b.type === "same") return renderSame(b.text, index === 0, index === count - 1);
  const removed = b.oldText.trim() !== "";
  const words = b.words.map(w =>
    w.kind === "same" ? escapeHtml(w.text) : `<${w.kind === "removed" ? "del" : "ins"}>${escapeHtml(w.text)}</${w.kind === "removed" ? "del" : "ins"}>`).join("");
  return `<div class="diff-change" data-block="${index}">
    <div class="diff-text">${words}</div>
    ${removed ? `<div class="diff-change-actions">
      ${canPutBack ? `<button data-diff-action="put-back" data-block="${index}" title="${t("diff.putBackTitle")}">${t("diff.putBack")}</button>` : ""}
      <button data-diff-action="copy" data-block="${index}" title="${t("diff.copyTitle")}">${t("diff.copy")}</button>
    </div>` : ""}
  </div>`;
}

/** Unchanged text: a little context next to the changes, the rest folded away. */
function renderSame(text: string, isFirst: boolean, isLast: boolean): string {
  const lines = text.replace(/\n$/, "").split("\n");
  const head = isFirst ? 0 : CONTEXT_LINES;
  const tail = isLast ? 0 : CONTEXT_LINES;
  if (lines.length <= head + tail + 1) return `<div class="diff-same">${escapeHtml(lines.join("\n"))}</div>`;
  const hidden = lines.slice(head, lines.length - tail);
  return `<div class="diff-same">${escapeHtml(lines.slice(0, head).join("\n"))}</div>
    <div class="diff-fold">
      <button class="diff-fold-button" data-diff-action="expand">⋯ ${tn("diff.unchanged", hidden.length)}</button>
      <div class="diff-same diff-folded">${escapeHtml(hidden.join("\n"))}</div>
    </div>
    <div class="diff-same">${escapeHtml(lines.slice(lines.length - tail).join("\n"))}</div>`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
