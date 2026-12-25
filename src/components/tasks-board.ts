import { t, tn } from "../i18n";
import {
  loadBoard, saveBoard, addColumn, renameColumn, removeColumn, moveColumn, addCard, updateCard, removeCard,
  moveCard, nudgeCard, findCard, progress, newId, type Board, type Card, type Column,
} from "../tasks/board";

/**
 * Tools → Tasks…: the book's task board, a page over the editor. Columns (Todo, Doing, Done
 * to start with) hold cards of one size; a card opens in an editor for its description and
 * checklist. Cards move by dragging, or with Alt+arrows. Every change is saved to the book.
 */

export interface TasksOptions {
  root: string;
  bookTitle: string;
  onClose?(): void;
}

const SAVE_DELAY = 400;
let openPage: HTMLElement | null = null;

export function isTasksOpen(): boolean {
  return openPage !== null;
}

export function closeTasks(): void {
  openPage?.dispatchEvent(new Event("tasks-close"));
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const defaultTitles = (): [string, string, string] => [t("tasks.todo"), t("tasks.doing"), t("tasks.done")];

export async function openTasks(opts: TasksOptions): Promise<void> {
  closeTasks();
  let board: Board = await loadBoard(opts.root, defaultTitles());

  const page = document.createElement("div");
  page.className = "tasks-page";
  page.id = "tasks-page";
  page.setAttribute("role", "dialog");
  page.setAttribute("aria-label", `${t("tasks.title")} — ${opts.bookTitle}`);
  page.innerHTML = `
    <header class="tasks-header">
      <div>
        <h1>${t("tasks.title")}</h1>
        <p class="tasks-book">${escapeHtml(opts.bookTitle)} · <span class="tasks-hint">${t("tasks.hint")}</span></p>
      </div>
      <div class="tasks-header-actions">
        <span class="tasks-status" role="status" aria-live="polite"></span>
        <button class="tasks-add-column">${t("tasks.addColumn")}</button>
        <button class="tasks-close" aria-label="${t("common.close")}" title="${t("common.closeEsc")}">×</button>
      </div>
    </header>
    <div class="tasks-columns"></div>`;
  const columnsEl = page.querySelector(".tasks-columns") as HTMLElement;
  const statusEl = page.querySelector(".tasks-status") as HTMLElement;

  // ── Saving: soon after each change, and at once on close ──
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let saving = Promise.resolve();
  const flush = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    const snapshot = board;
    saving = saving.then(() => saveBoard(opts.root, snapshot)).then(
      () => { statusEl.textContent = ""; statusEl.classList.remove("error"); },
      e => { statusEl.textContent = t("tasks.saveError", { error: e instanceof Error ? e.message : String(e) }); statusEl.classList.add("error"); },
    );
    return saving;
  };
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void flush(), SAVE_DELAY);
  };

  /** Apply a change: draw the board again and save. `focus` picks what has focus afterwards. */
  const commit = (next: Board, focus?: string) => {
    if (next === board) return;
    board = next;
    render(focus);
    scheduleSave();
  };

  // ── Drawing ──
  let renaming: string | null = null;
  let menuFor: string | null = null;
  let confirmDelete: string | null = null;

  function cardHtml(card: Card): string {
    const { done, total } = progress(card);
    const pct = total ? Math.round((done / total) * 100) : 0;
    const label = card.title || t("tasks.untitled");
    return `
      <li class="tasks-card${total && done === total ? " complete" : ""}" data-card-id="${card.id}" draggable="true" tabindex="0"
          role="button" aria-label="${escapeHtml(label)}${total ? `, ${escapeHtml(t("tasks.progress", { done, total }))}` : ""}">
        <h3 class="tasks-card-title${card.title ? "" : " untitled"}">${escapeHtml(label)}</h3>
        ${card.description ? `<p class="tasks-card-desc">${escapeHtml(card.description)}</p>` : ""}
        ${total ? `
          <div class="tasks-card-foot">
            <span class="tasks-card-check">${checkIcon()} ${done}/${total}</span>
            <span class="tasks-card-bar"><span style="width:${pct}%"></span></span>
          </div>` : ""}
      </li>`;
  }

  function columnHtml(col: Column, i: number): string {
    const title = renaming === col.id
      ? `<input class="tasks-column-rename" value="${escapeHtml(col.title)}" aria-label="${t("tasks.columnName")}" maxlength="60">`
      : `<h2 class="tasks-column-title" tabindex="0" title="${t("tasks.rename")}">${escapeHtml(col.title || t("tasks.untitled"))}</h2>`;
    const last = board.columns.length - 1;
    let menu = "";
    if (menuFor === col.id) {
      menu = confirmDelete === col.id
        ? `<div class="tasks-column-menu-panel tasks-confirm">
             <p>${escapeHtml(tn("tasks.confirmDeleteColumn", col.cards.length, { name: col.title }))}</p>
             <div><button data-col-action="delete-yes" class="danger">${t("tasks.delete")}</button><button data-col-action="delete-no">${t("tasks.cancel")}</button></div>
           </div>`
        : `<div class="tasks-column-menu-panel" role="menu">
             <button role="menuitem" data-col-action="rename">${t("tasks.rename")}</button>
             <button role="menuitem" data-col-action="left" ${i === 0 ? "disabled" : ""}>${t("tasks.moveLeft")}</button>
             <button role="menuitem" data-col-action="right" ${i === last ? "disabled" : ""}>${t("tasks.moveRight")}</button>
             <button role="menuitem" data-col-action="delete" class="danger" ${last === 0 ? "disabled" : ""}>${t("tasks.deleteColumn")}</button>
           </div>`;
    }
    return `
      <section class="tasks-column" data-column-id="${col.id}" aria-label="${escapeHtml(col.title)}">
        <header class="tasks-column-head">
          ${title}
          <span class="tasks-count">${col.cards.length}</span>
          <button class="tasks-column-menu" aria-label="${t("tasks.columnOptions")}" aria-expanded="${menuFor === col.id}">⋯</button>
        </header>
        ${menu}
        <ol class="tasks-cards">${col.cards.map(cardHtml).join("")}</ol>
        <form class="tasks-add-card">
          <input type="text" placeholder="${t("tasks.addCard")}" aria-label="${escapeHtml(t("tasks.addCardTo", { name: col.title }))}" maxlength="200">
        </form>
      </section>`;
  }

  function render(focus?: string): void {
    const scroll = columnsEl.scrollLeft;
    columnsEl.innerHTML = board.columns.map(columnHtml).join("");
    columnsEl.scrollLeft = scroll;
    if (focus) (columnsEl.querySelector(focus) as HTMLElement | null)?.focus();
    const rename = columnsEl.querySelector<HTMLInputElement>(".tasks-column-rename");
    if (rename) { rename.focus(); rename.select(); }
  }

  const columnOf = (el: Element) => (el.closest(".tasks-column") as HTMLElement | null)?.dataset.columnId ?? null;

  // ── Columns ──
  page.querySelector(".tasks-add-column")!.addEventListener("click", () => {
    const next = addColumn(board, t("tasks.newColumn"));
    renaming = next.columns[next.columns.length - 1].id;
    commit(next);
    columnsEl.scrollLeft = columnsEl.scrollWidth;
  });

  const finishRename = (input: HTMLInputElement, keep: boolean) => {
    const id = columnOf(input);
    renaming = null;
    const title = input.value.trim();
    if (id && keep && title) commit(renameColumn(board, id, title), `[data-column-id="${id}"] .tasks-column-title`);
    else render(id ? `[data-column-id="${id}"] .tasks-column-title` : undefined);
  };

  columnsEl.addEventListener("click", e => {
    const target = e.target as HTMLElement;
    const id = columnOf(target);
    if (!id) return;
    if (target.closest(".tasks-column-menu")) {
      menuFor = menuFor === id ? null : id;
      confirmDelete = null;
      render(`[data-column-id="${id}"] .tasks-column-menu-panel button:not([disabled])`);
      return;
    }
    const action = (target.closest("[data-col-action]") as HTMLElement | null)?.dataset.colAction;
    if (action) {
      const col = board.columns.find(c => c.id === id)!;
      if (action === "delete" && col.cards.length) { confirmDelete = id; render(`[data-column-id="${id}"] [data-col-action="delete-no"]`); return; }
      menuFor = null;
      confirmDelete = null;
      if (action === "rename") { renaming = id; render(); }
      else if (action === "left" || action === "right") commit(moveColumn(board, id, action === "left" ? -1 : 1), `[data-column-id="${id}"] .tasks-column-menu`);
      else if (action === "delete" || action === "delete-yes") commit(removeColumn(board, id), ".tasks-column .tasks-column-title");
      else render(`[data-column-id="${id}"] .tasks-column-menu`);
      return;
    }
    if (target.closest(".tasks-column-title")) { renaming = id; render(); return; }
    const card = target.closest(".tasks-card") as HTMLElement | null;
    if (card) openEditor(card.dataset.cardId!);
  });

  columnsEl.addEventListener("submit", e => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const input = form.querySelector("input")!;
    const id = columnOf(form);
    const title = input.value.trim();
    if (!id || !title) return;
    commit(addCard(board, id, title).board, `[data-column-id="${id}"] .tasks-add-card input`);
  });

  columnsEl.addEventListener("keydown", e => {
    const target = e.target as HTMLElement;
    if (target.classList.contains("tasks-column-rename")) {
      if (e.key === "Enter") { e.preventDefault(); finishRename(target as HTMLInputElement, true); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finishRename(target as HTMLInputElement, false); }
      return;
    }
    if (target.classList.contains("tasks-column-title") && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      renaming = columnOf(target);
      render();
      return;
    }
    const cardId = target.classList.contains("tasks-card") ? target.dataset.cardId : undefined;
    if (!cardId) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openEditor(cardId); return; }
    const dir = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as const)[e.key as "ArrowUp"];
    if (dir && e.altKey) {
      e.preventDefault();
      commit(nudgeCard(board, cardId, dir), `[data-card-id="${cardId}"]`);
    } else if (dir) {
      // Plain arrows move focus between cards
      e.preventDefault();
      const cards = [...columnsEl.querySelectorAll<HTMLElement>(".tasks-card")];
      const here = target.getBoundingClientRect();
      const inColumn = [...target.closest(".tasks-cards")!.querySelectorAll<HTMLElement>(".tasks-card")];
      if (dir === "up" || dir === "down") {
        inColumn[inColumn.indexOf(target) + (dir === "up" ? -1 : 1)]?.focus();
      } else {
        const columns = [...columnsEl.querySelectorAll<HTMLElement>(".tasks-column")];
        const next = columns[columns.indexOf(target.closest(".tasks-column") as HTMLElement) + (dir === "left" ? -1 : 1)];
        const options = next ? cards.filter(c => next.contains(c)) : [];
        options.sort((a, b) => Math.abs(a.getBoundingClientRect().top - here.top) - Math.abs(b.getBoundingClientRect().top - here.top));
        options[0]?.focus();
      }
    }
  });

  columnsEl.addEventListener("focusout", e => {
    const target = e.target as HTMLElement;
    if (target.classList.contains("tasks-column-rename") && target.isConnected) finishRename(target as HTMLInputElement, true);
  });

  // ── Dragging cards ──
  let dragId: string | null = null;
  const marker = document.createElement("li");
  marker.className = "tasks-drop";
  const dropIndex = (list: HTMLElement, y: number) => {
    const cards = [...list.querySelectorAll<HTMLElement>(".tasks-card:not(.dragging)")];
    const i = cards.findIndex(c => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return { cards, index: i < 0 ? cards.length : i };
  };
  columnsEl.addEventListener("dragstart", e => {
    const card = (e.target as HTMLElement).closest?.(".tasks-card") as HTMLElement | null;
    if (!card) return;
    dragId = card.dataset.cardId!;
    e.dataTransfer?.setData("text/plain", card.querySelector(".tasks-card-title")?.textContent ?? "");
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    requestAnimationFrame(() => card.classList.add("dragging"));
  });
  columnsEl.addEventListener("dragover", e => {
    const column = (e.target as HTMLElement).closest(".tasks-column");
    if (!dragId || !column) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    const list = column.querySelector(".tasks-cards") as HTMLElement;
    const { cards, index } = dropIndex(list, e.clientY);
    if (cards[index]) list.insertBefore(marker, cards[index]);
    else list.appendChild(marker);
  });
  columnsEl.addEventListener("drop", e => {
    const column = (e.target as HTMLElement).closest(".tasks-column") as HTMLElement | null;
    if (!dragId || !column) return;
    e.preventDefault();
    const { index } = dropIndex(column.querySelector(".tasks-cards") as HTMLElement, e.clientY);
    const id = dragId;
    dragId = null;
    marker.remove();
    commit(moveCard(board, id, column.dataset.columnId!, index), `[data-card-id="${id}"]`);
  });
  columnsEl.addEventListener("dragend", () => {
    dragId = null;
    marker.remove();
    columnsEl.querySelectorAll(".dragging").forEach(el => el.classList.remove("dragging"));
  });

  // ── The card editor ──
  let editor: HTMLElement | null = null;

  function openEditor(cardId: string): void {
    const found = findCard(board, cardId);
    if (!found) return;
    menuFor = null;
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay task-editor-overlay";
    overlay.innerHTML = `
      <div class="modal task-editor" role="dialog" aria-label="${t("tasks.editCard")}">
        <input class="task-editor-title" type="text" value="${escapeHtml(found.card.title)}" aria-label="${t("tasks.cardTitle")}" placeholder="${t("tasks.cardTitle")}" maxlength="200">
        <label class="task-editor-column">${t("tasks.column")}
          <select>${board.columns.map(c => `<option value="${c.id}" ${c.id === found.column.id ? "selected" : ""}>${escapeHtml(c.title)}</option>`).join("")}</select>
        </label>
        <label class="task-editor-label" for="task-editor-desc">${t("tasks.description")}</label>
        <textarea id="task-editor-desc" class="task-editor-desc" rows="5" placeholder="${t("tasks.descriptionPlaceholder")}">${escapeHtml(found.card.description)}</textarea>
        <div class="task-editor-label">${t("tasks.checklist")} <span class="task-editor-progress"></span></div>
        <ul class="task-editor-checklist"></ul>
        <form class="task-editor-add-item"><input type="text" placeholder="${t("tasks.addItem")}" aria-label="${t("tasks.addItem")}" maxlength="300"></form>
        <div class="modal-actions">
          <button class="danger task-editor-delete">${t("tasks.deleteCard")}</button>
          <button class="primary task-editor-done">${t("tasks.finish")}</button>
        </div>
      </div>`;
    const q = <T extends HTMLElement>(sel: string) => overlay.querySelector(sel) as T;
    const list = q<HTMLUListElement>(".task-editor-checklist");
    const current = () => findCard(board, cardId)?.card;

    const drawChecklist = (focusItem?: string) => {
      const card = current();
      if (!card) return;
      const { done, total } = progress(card);
      q(".task-editor-progress").textContent = total ? `${done}/${total}` : "";
      list.innerHTML = card.checklist.map(item => `
        <li class="task-item${item.done ? " done" : ""}" data-item-id="${item.id}">
          <input type="checkbox" ${item.done ? "checked" : ""} aria-label="${escapeHtml(t("tasks.itemDone", { item: item.text }))}">
          <input type="text" class="task-item-text" value="${escapeHtml(item.text)}" aria-label="${t("tasks.item")}" maxlength="300">
          <button class="task-item-remove" aria-label="${escapeHtml(t("tasks.removeItem", { item: item.text }))}" title="${t("tasks.removeItemShort")}">×</button>
        </li>`).join("");
      if (focusItem) (list.querySelector(focusItem) as HTMLElement | null)?.focus();
    };
    // Typing changes the board without drawing the editor again (focus and cursor stay)
    const change = (fn: (card: Card) => Partial<Omit<Card, "id">>, redrawChecklist = false, focusItem?: string) => {
      const card = current();
      if (!card) return;
      commit(updateCard(board, cardId, fn(card)));
      if (redrawChecklist) drawChecklist(focusItem);
    };

    q<HTMLInputElement>(".task-editor-title").addEventListener("input", e => change(() => ({ title: (e.target as HTMLInputElement).value })));
    q<HTMLTextAreaElement>(".task-editor-desc").addEventListener("input", e => change(() => ({ description: (e.target as HTMLTextAreaElement).value })));
    q<HTMLSelectElement>(".task-editor-column select").addEventListener("change", e => {
      const to = (e.target as HTMLSelectElement).value;
      commit(moveCard(board, cardId, to, Number.MAX_SAFE_INTEGER));
    });
    list.addEventListener("change", e => {
      const box = e.target as HTMLInputElement;
      if (box.type !== "checkbox") return;
      const id = (box.closest(".task-item") as HTMLElement).dataset.itemId;
      change(card => ({ checklist: card.checklist.map(i => (i.id === id ? { ...i, done: box.checked } : i)) }), true, `[data-item-id="${id}"] input[type="checkbox"]`);
    });
    list.addEventListener("input", e => {
      const input = e.target as HTMLInputElement;
      if (!input.classList.contains("task-item-text")) return;
      const id = (input.closest(".task-item") as HTMLElement).dataset.itemId;
      change(card => ({ checklist: card.checklist.map(i => (i.id === id ? { ...i, text: input.value } : i)) }));
    });
    list.addEventListener("click", e => {
      const btn = (e.target as HTMLElement).closest(".task-item-remove");
      if (!btn) return;
      const id = (btn.closest(".task-item") as HTMLElement).dataset.itemId;
      change(card => ({ checklist: card.checklist.filter(i => i.id !== id) }), true, ".task-editor-add-item input");
      q<HTMLInputElement>(".task-editor-add-item input").focus();
    });
    q<HTMLFormElement>(".task-editor-add-item").addEventListener("submit", e => {
      e.preventDefault();
      const input = q<HTMLInputElement>(".task-editor-add-item input");
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      change(card => ({ checklist: [...card.checklist, { id: newId("item"), text, done: false }] }), true);
      input.focus();
    });

    const deleteButton = q<HTMLButtonElement>(".task-editor-delete");
    deleteButton.addEventListener("click", () => {
      // Two clicks: the first asks
      if (!deleteButton.classList.contains("confirm")) {
        deleteButton.classList.add("confirm");
        deleteButton.textContent = t("tasks.confirmDeleteCard");
        return;
      }
      close(false);
      const column = findCard(board, cardId)?.column.id;
      commit(removeCard(board, cardId), column ? `[data-column-id="${column}"] .tasks-add-card input` : undefined);
    });

    const close = (refocus = true) => {
      overlay.remove();
      editor = null;
      // Items left empty are dropped
      const card = current();
      if (card?.checklist.some(i => !i.text.trim())) commit(updateCard(board, cardId, { checklist: card.checklist.filter(i => i.text.trim()) }));
      render(refocus ? `[data-card-id="${cardId}"]` : undefined);
      void flush();
    };
    q(".task-editor-done").addEventListener("click", () => close());
    overlay.addEventListener("mousedown", e => { if (e.target === overlay) close(); });
    overlay.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    });

    drawChecklist();
    editor = overlay;
    document.body.appendChild(overlay);
    const title = q<HTMLInputElement>(".task-editor-title");
    title.focus();
    if (!found.card.title) title.select();
  }

  // ── Closing ──
  const close = () => {
    if (!openPage) return;
    editor?.remove();
    editor = null;
    document.removeEventListener("keydown", onKey, true);
    page.remove();
    openPage = null;
    void flush();
    opts.onClose?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || editor) return;
    const target = e.target as HTMLElement;
    if (target.classList?.contains("tasks-column-rename")) return; // cancels the rename
    if (menuFor) { e.stopPropagation(); const id = menuFor; menuFor = null; confirmDelete = null; render(`[data-column-id="${id}"] .tasks-column-menu`); return; }
    if (target.matches?.(".tasks-add-card input") && (target as HTMLInputElement).value) { (target as HTMLInputElement).value = ""; return; }
    e.stopPropagation();
    e.preventDefault();
    close();
  };
  page.addEventListener("tasks-close", close);
  document.addEventListener("keydown", onKey, true);
  page.querySelector(".tasks-close")!.addEventListener("click", close);

  render();
  openPage = page;
  document.body.appendChild(page);
  (page.querySelector(".tasks-card, .tasks-add-card input") as HTMLElement | null)?.focus();
}

function checkIcon(): string {
  return `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/></svg>`;
}
