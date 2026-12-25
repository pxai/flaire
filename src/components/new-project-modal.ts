import { t } from "../i18n";
import { openFolderDialog } from "../utils/file-commands";
import { createBookProject, sanitizeFolderName, joinPath, BOOK_LAYOUT, type BookProjectResult } from "../utils/book-project";

export interface NewProjectOptions {
  /** Pre-filled location (e.g. the folder open in the sidebar) */
  defaultLocation?: string | null;
  onCreated: (result: Extract<BookProjectResult, { ok: true }>) => void;
}

/** Dialog asking for a book title and location, then creating the project layout. */
export function openNewProjectModal({ defaultLocation, onCreated }: NewProjectOptions): void {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";

  const layout = BOOK_LAYOUT.map(f =>
    `<li><strong>${escapeHtml(f.name)}/</strong> ${f.files.map(x => escapeHtml(x.name)).join(", ")}</li>`).join("");

  overlay.innerHTML = `
    <div class="modal new-project-modal" role="dialog" aria-labelledby="new-project-heading">
      <h2 id="new-project-heading">${t("project.title")}</h2>
      <div class="settings-section">
        <label>${t("project.bookTitle")}
          <input type="text" id="project-title" placeholder="${t("project.placeholder")}" autocomplete="off">
        </label>
        <label>${t("project.location")}
          <span class="project-location">
            <input type="text" id="project-location" value="${escapeAttr(defaultLocation ?? "")}" placeholder="${t("project.chooseFolder")}" readonly>
            <button type="button" data-action="browse">${t("project.browse")}</button>
          </span>
        </label>
        <p class="project-preview" id="project-preview"></p>
        <ul class="project-layout">${layout}</ul>
        <p class="project-error" id="project-error" role="alert"></p>
      </div>
      <div class="modal-actions">
        <button data-action="cancel">${t("common.cancel")}</button>
        <button class="primary" data-action="create" disabled>${t("project.create")}</button>
      </div>
    </div>
  `;

  const titleInput = overlay.querySelector("#project-title") as HTMLInputElement;
  const locationInput = overlay.querySelector("#project-location") as HTMLInputElement;
  const preview = overlay.querySelector("#project-preview") as HTMLElement;
  const errorEl = overlay.querySelector("#project-error") as HTMLElement;
  const createBtn = overlay.querySelector('[data-action="create"]') as HTMLButtonElement;

  const update = () => {
    const folder = sanitizeFolderName(titleInput.value);
    const location = locationInput.value;
    createBtn.disabled = !folder || !location;
    preview.textContent = folder && location ? t("project.creates", { path: joinPath(location, folder) }) : "";
    errorEl.textContent = "";
  };

  const close = () => overlay.remove();

  const create = async () => {
    if (createBtn.disabled) return;
    createBtn.disabled = true;
    const result = await createBookProject(locationInput.value, titleInput.value);
    if (!result.ok) {
      errorEl.textContent = result.error;
      createBtn.disabled = false;
      return;
    }
    close();
    onCreated(result);
  };

  titleInput.addEventListener("input", update);
  titleInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") create();
    if (e.key === "Escape") close();
  });

  overlay.querySelector('[data-action="browse"]')!.addEventListener("click", async () => {
    const dir = await openFolderDialog();
    if (dir) {
      locationInput.value = dir;
      update();
    }
  });
  overlay.querySelector('[data-action="cancel"]')!.addEventListener("click", close);
  createBtn.addEventListener("click", create);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });

  document.body.appendChild(overlay);
  update();
  titleInput.focus();
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
