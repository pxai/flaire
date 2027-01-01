import { t } from "../i18n";
import { refreshIcons } from "../utils/icons";

/**
 * Flaire's own small dialogs for the explorer. The desktop app's web view doesn't show the
 * browser's confirm(), alert() and prompt() (they return at once, as if cancelled), so
 * nothing may rely on them.
 */

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Open a modal; `close(value)` removes it and gives focus back to where it was. */
export function modal<T>(className: string, html: string, onCancel: T, setup: (el: HTMLElement, close: (v: T) => void) => void): Promise<T> {
  return new Promise(resolve => {
    const back = document.activeElement as HTMLElement | null;
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `<div class="modal ${className}" role="dialog" aria-modal="true">${html}</div>`;
    const el = overlay.firstElementChild as HTMLElement;
    let done = false;
    const close = (value: T) => {
      if (done) return;
      done = true;
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
      back?.focus?.();
      resolve(value);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(onCancel); }
    };
    document.addEventListener("keydown", onKey, true);
    overlay.addEventListener("mousedown", e => { if (e.target === overlay) close(onCancel); });
    document.body.appendChild(overlay);
    setup(el, close);
    refreshIcons();
  });
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirm: string;
  danger?: boolean;
}

/** Ask before doing something; resolves true only if the writer confirms. */
export function confirmDialog({ title, message, confirm, danger }: ConfirmOptions): Promise<boolean> {
  return modal("explorer-dialog explorer-confirm", `
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(message)}</p>
      <div class="modal-actions">
        <button data-action="cancel">${t("common.cancel")}</button>
        <button data-action="confirm" class="${danger ? "danger confirm" : "primary"}">${escapeHtml(confirm)}</button>
      </div>`, false, (el, close) => {
    el.querySelector('[data-action="cancel"]')!.addEventListener("click", () => close(false));
    const ok = el.querySelector<HTMLButtonElement>('[data-action="confirm"]')!;
    ok.addEventListener("click", () => close(true));
    // Enter confirms only from the confirm button: a delete needs a deliberate choice
    (danger ? el.querySelector<HTMLButtonElement>('[data-action="cancel"]')! : ok).focus();
  });
}

/** Tell the writer something went wrong. */
export function showMessage(message: string): Promise<void> {
  return modal<void>("explorer-dialog explorer-message", `
      <p>${escapeHtml(message)}</p>
      <div class="modal-actions"><button data-action="ok" class="primary">${t("explorer.ok")}</button></div>`, undefined, (el, close) => {
    const ok = el.querySelector<HTMLButtonElement>('[data-action="ok"]')!;
    ok.addEventListener("click", () => close());
    ok.focus();
  });
}

export interface FolderChoice {
  path: string;
  /** Shown name: the book's title for the top folder */
  name: string;
  depth: number;
  /** Already there, or the entry itself (a folder can't go into itself) */
  disabled: boolean;
}

/** Pick the folder to move `name` into; resolves its path, or null if cancelled. */
export function chooseFolder(name: string, folders: FolderChoice[]): Promise<string | null> {
  const first = folders.find(f => !f.disabled);
  return modal<string | null>("explorer-dialog explorer-move", `
      <h2>${t("explorer.moveTitle", { name: escapeHtml(name) })}</h2>
      <div class="explorer-move-list" role="listbox" aria-label="${t("explorer.moveTitle", { name: escapeHtml(name) })}">
        ${folders.map(f => `
          <button type="button" class="explorer-move-folder" role="option" aria-selected="false" style="--depth:${f.depth}"
                  data-path="${escapeHtml(f.path)}" ${f.disabled ? "disabled" : ""}>
            <i data-lucide="${f.depth === 0 ? "book-marked" : "folder"}" class="lucide-icon sidebar-icon-svg"></i>
            <span>${escapeHtml(f.name)}</span>
          </button>`).join("")}
      </div>
      <div class="modal-actions">
        <button data-action="cancel">${t("common.cancel")}</button>
        <button data-action="move" class="primary" disabled>${t("explorer.move")}</button>
      </div>`, null, (el, close) => {
    let chosen: string | null = null;
    const move = el.querySelector<HTMLButtonElement>('[data-action="move"]')!;
    const options = [...el.querySelectorAll<HTMLButtonElement>(".explorer-move-folder")];
    const pick = (btn: HTMLButtonElement) => {
      chosen = btn.dataset.path!;
      options.forEach(o => o.setAttribute("aria-selected", String(o === btn)));
      move.disabled = false;
    };
    for (const btn of options) {
      btn.addEventListener("click", () => pick(btn));
      btn.addEventListener("dblclick", () => { pick(btn); close(chosen); });
      btn.addEventListener("keydown", e => {
        const live = options.filter(o => !o.disabled);
        const i = live.indexOf(btn);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const next = live[i + (e.key === "ArrowDown" ? 1 : -1)];
          if (next) { next.focus(); pick(next); }
        } else if (e.key === "Enter") {
          e.preventDefault();
          pick(btn);
          close(chosen);
        }
      });
    }
    el.querySelector('[data-action="cancel"]')!.addEventListener("click", () => close(null));
    move.addEventListener("click", () => close(chosen));
    const start = options.find(o => o.dataset.path === first?.path);
    start?.focus();
  });
}
